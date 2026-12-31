"""MCP stdio server exposing search_docs, get_section, and analyze_docs."""

from __future__ import annotations

import argparse
import base64
import json
import logging
import os
from pathlib import Path

from markdown_analysis_mcp.analyzer import analyze_documents
from markdown_analysis_mcp.config import AppConfig, load_config
from markdown_analysis_mcp.indexer import DocumentIndex
from markdown_analysis_mcp.models import SectionRecord
from markdown_analysis_mcp.search import search_sections
from markdown_analysis_mcp.token_budget import clamp_budget, estimate_json_tokens, slice_text_by_blocks


def _encode_section_cursor(offset: int) -> str:
    payload = json.dumps({"o": offset}, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(payload).decode("ascii")


def _decode_section_cursor(cursor: str | None) -> int:
    if cursor is None or cursor == "":
        return 0
    try:
        decoded = json.loads(base64.urlsafe_b64decode(cursor.encode("ascii")).decode("utf-8"))
        if not isinstance(decoded, dict) or "o" not in decoded:
            raise ValueError("Invalid cursor")
        offset = int(decoded["o"])
    except (ValueError, KeyError, TypeError, UnicodeError) as exc:
        raise ValueError("Invalid cursor") from exc
    if offset < 0:
        raise ValueError("Invalid cursor")
    return offset


class MarkdownAnalysisService:
    """Pure service layer backing the 3 MCP tools (directly testable without MCPServer)."""

    def __init__(self, config: AppConfig) -> None:
        self.config = config
        self.index = DocumentIndex(config)

    def search_docs(
        self,
        query: str,
        paths: list[str] | None = None,
        mode: str | None = None,
        max_results: int = 10,
        max_tokens: int | None = None,
        include_content: bool = False,
        output_mode: str | None = None,
        cursor: str | None = None,
    ) -> dict[str, object]:
        if isinstance(max_results, bool):
            return {"status": "error", "error": "max_results must be an integer"}
        try:
            limit = max(1, min(int(max_results), self.config.search.max_results))
        except (ValueError, TypeError):
            return {"status": "error", "error": "max_results must be an integer"}
        try:
            budget = clamp_budget(
                max_tokens,
                self.config.tokens.search_docs,
                self.config.tokens.search_hard_limit,
            )
        except (ValueError, TypeError):
            return {"status": "error", "error": "max_tokens must be an integer"}
        effective_mode = mode or self.config.search.default_mode
        effective_output = output_mode or self.config.tokens.default_mode
        try:
            docs, errors = self.index.get_documents(paths)
        except ValueError as exc:
            return {"status": "error", "error": str(exc)}
        result = search_sections(
            docs,
            query,
            mode=effective_mode,
            max_results=limit,
            max_tokens=budget,
            include_content=include_content,
            output_mode=effective_output,
            cursor=cursor,
        )
        if errors and result.get("status") == "ok":
            result["skipped_files"] = errors[:10]
        return result

    def _collect_section_span(
        self,
        sections: tuple[SectionRecord, ...],
        target_idx: int,
        include_children: bool,
        lines: tuple[str, ...],
    ) -> tuple[str, int, int]:
        target = sections[target_idx]
        if include_children:
            return target.content, target.start_line, target.end_line
        # Exclude nested child headings when include_children=False.
        stop_line = target.end_line
        for nxt in sections[target_idx + 1 :]:
            if nxt.start_line > target.end_line:
                break
            if nxt.level > target.level:
                stop_line = nxt.start_line - 1
                break
        stop_line = max(target.start_line, stop_line)
        return "\n".join(lines[target.start_line - 1 : stop_line]), target.start_line, stop_line

    def get_section(
        self,
        file: str,
        section_id: str,
        max_tokens: int | None = None,
        include_children: bool = True,
        diagram_detail: str | None = None,
        cursor: str | None = None,
    ) -> dict[str, object]:
        detail = diagram_detail or self.config.diagrams.default_detail
        if detail not in {"compact", "structure", "source"}:
            return {"status": "error", "error": "diagram_detail must be compact, structure, or source"}
        try:
            offset = _decode_section_cursor(cursor)
        except ValueError:
            return {"status": "error", "error": "Invalid cursor"}

        try:
            budget = clamp_budget(
                max_tokens,
                self.config.tokens.get_section,
                self.config.tokens.hard_limit,
            )
        except (ValueError, TypeError):
            return {"status": "error", "error": "max_tokens must be an integer"}
        try:
            doc = self.index.get_document(file)
        except (FileNotFoundError, OSError, ValueError) as exc:
            return {"status": "error", "error": str(exc)}

        target_idx: int | None = None
        for idx, sec in enumerate(doc.sections):
            if sec.section_id == section_id:
                target_idx = idx
                break
        if target_idx is None:
            return {
                "status": "stale_section_id",
                "file": doc.file_path,
                "section_id": section_id,
                "error": "Section ID not found for the current document version. Re-run search_docs.",
            }

        target = doc.sections[target_idx]
        full_text, start_line, end_line = self._collect_section_span(
            doc.sections, target_idx, include_children, doc.lines
        )
        # Include diagrams only on the initial page so follow-up cursor pages keep full text budget.
        all_diagrams = (
            [
                diag.to_output(detail=detail)
                for diag in doc.diagrams
                if start_line <= diag.start_line <= end_line
            ]
            if offset == 0
            else []
        )

        # Enforce token budget across both diagrams metadata and section content.
        base_envelope: dict[str, object] = {
            "status": "ok",
            "file": doc.file_path,
            "section": {
                "id": target.section_id,
                "heading": target.heading,
                "start_line": start_line,
                "end_line": end_line,
                "content": "",
            },
            "diagrams": [],
            "truncated": True,
            "next_cursor": _encode_section_cursor(999999),
        }
        diagrams: list[dict[str, object]] = []
        diagrams_truncated = False
        min_content_reserve = min(80, max(20, budget // 3))
        for diag_item in all_diagrams:
            probe_diagrams = [*diagrams, diag_item]
            probe = {**base_envelope, "diagrams": probe_diagrams}
            if estimate_json_tokens(probe) + min_content_reserve > budget:
                diagrams_truncated = True
                break
            diagrams.append(diag_item)

        envelope_probe = {**base_envelope, "diagrams": diagrams}
        if diagrams_truncated:
            envelope_probe["diagrams_truncated"] = True
        content_budget = max(1, budget - estimate_json_tokens(envelope_probe))
        chunk, next_offset = slice_text_by_blocks(full_text, content_budget, offset)

        response: dict[str, object] = {
            "status": "ok",
            "file": doc.file_path,
            "section": {
                "id": target.section_id,
                "heading": target.heading,
                "start_line": start_line,
                "end_line": end_line,
                "content": chunk,
            },
            "diagrams": diagrams,
            "truncated": next_offset is not None or diagrams_truncated,
            "next_cursor": _encode_section_cursor(next_offset) if next_offset is not None else None,
        }
        if diagrams_truncated:
            response["diagrams_truncated"] = True
        return response

    def analyze_docs(
        self,
        query: str,
        paths: list[str] | None = None,
        analysis: list[str] | None = None,
        max_depth: int = 1,
        diagram_detail: str | None = None,
        max_tokens: int | None = None,
        cursor: str | None = None,
    ) -> dict[str, object]:
        if isinstance(max_depth, bool):
            return {"status": "error", "error": "max_depth must be an integer"}
        try:
            depth = int(max_depth)
        except (ValueError, TypeError):
            return {"status": "error", "error": "max_depth must be an integer"}
        try:
            budget = clamp_budget(
                max_tokens,
                self.config.tokens.analyze_docs,
                self.config.tokens.hard_limit,
            )
        except (ValueError, TypeError):
            return {"status": "error", "error": "max_tokens must be an integer"}
        detail = diagram_detail or self.config.diagrams.default_detail
        try:
            return analyze_documents(
                self.index,
                query,
                paths=paths,
                analysis=analysis,
                max_depth=depth,
                diagram_detail=detail,
                max_tokens=budget,
                cursor=cursor,
            )
        except ValueError as exc:
            return {"status": "error", "error": str(exc)}


def create_mcp_server(service: MarkdownAnalysisService):
    """Build an MCPServer instance bound to the given MarkdownAnalysisService."""
    from mcp.server import MCPServer

    mcp = MCPServer("markdown-analysis")

    @mcp.tool()
    def search_docs(
        query: str,
        paths: list[str] | None = None,
        mode: str | None = None,
        max_results: int = 10,
        max_tokens: int | None = None,
        include_content: bool = False,
        output_mode: str | None = None,
        cursor: str | None = None,
    ) -> dict[str, object]:
        """Search Markdown headings, sections, filenames, requirement IDs, and diagram elements."""
        return service.search_docs(
            query=query,
            paths=paths,
            mode=mode,
            max_results=max_results,
            max_tokens=max_tokens,
            include_content=include_content,
            output_mode=output_mode,
            cursor=cursor,
        )

    @mcp.tool()
    def get_section(
        file: str,
        section_id: str,
        max_tokens: int | None = None,
        include_children: bool = True,
        diagram_detail: str | None = None,
        cursor: str | None = None,
    ) -> dict[str, object]:
        """Fetch raw Markdown content for a section_id returned by search_docs."""
        return service.get_section(
            file=file,
            section_id=section_id,
            max_tokens=max_tokens,
            include_children=include_children,
            diagram_detail=diagram_detail,
            cursor=cursor,
        )

    @mcp.tool()
    def analyze_docs(
        query: str,
        paths: list[str] | None = None,
        analysis: list[str] | None = None,
        max_depth: int = 1,
        diagram_detail: str | None = None,
        max_tokens: int | None = None,
        cursor: str | None = None,
    ) -> dict[str, object]:
        """Run structural analysis: related_sections, references, constraints, and diagrams."""
        return service.analyze_docs(
            query=query,
            paths=paths,
            analysis=analysis,
            max_depth=max_depth,
            diagram_detail=diagram_detail,
            max_tokens=max_tokens,
            cursor=cursor,
        )

    return mcp


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.WARNING)
    parser = argparse.ArgumentParser(description="Markdown Analysis MCP stdio server")
    parser.add_argument(
        "--root",
        default=os.environ.get("MD_ANALYSIS_ROOT"),
        help="Project root directory (fixed at startup).",
    )
    parser.add_argument(
        "--config",
        default=os.environ.get("MD_ANALYSIS_CONFIG"),
        help="Optional path to config.yaml.",
    )
    args = parser.parse_args(argv)
    config_path = Path(args.config).resolve() if args.config else None
    root_override = Path(args.root).resolve() if args.root else None
    config = load_config(config_path=config_path, root_override=root_override)
    service = MarkdownAnalysisService(config)
    mcp = create_mcp_server(service)
    mcp.run()


if __name__ == "__main__":
    main()
