"""High-level document analysis combining search, references, constraints, and diagrams."""

from __future__ import annotations

import base64
import json
import re

from markdown_analysis_mcp.indexer import DocumentIndex
from markdown_analysis_mcp.models import DocumentRecord
from markdown_analysis_mcp.references import collect_references
from markdown_analysis_mcp.search import search_sections
from markdown_analysis_mcp.token_budget import estimate_json_tokens, slice_text_by_blocks

_VALID_ANALYSIS = {"related_sections", "references", "constraints", "diagrams"}
_CONSTRAINT_RE = re.compile(
    r"(?:必須|禁止|してはならない|ならない|不可|厳守|以内|以上|以下|上限|下限|"
    r"\bmust(?:\s+not)?\b|\bshall(?:\s+not)?\b|\brequired\b|\bforbidden\b|\bprohibited\b)",
    re.IGNORECASE,
)


def _encode_analysis_cursor(offset: int) -> str:
    payload = json.dumps({"o": offset}, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(payload).decode("ascii")


def _decode_analysis_cursor(cursor: str | None) -> int:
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


def _line_in_fences(line_no: int, fence_ranges: tuple[tuple[int, int], ...]) -> bool:
    return any(start <= line_no <= end for start, end in fence_ranges)


def extract_constraints(docs: list[DocumentRecord], query: str) -> list[dict[str, object]]:
    """Extract rule-based constraint candidate lines outside code fences."""
    q_lower = query.strip().casefold()
    results: list[dict[str, object]] = []
    seen: set[tuple[str, int, str]] = set()
    for doc in docs:
        for line_no, raw_line in enumerate(doc.lines, start=1):
            if _line_in_fences(line_no, doc.fence_ranges):
                continue
            text = raw_line.strip()
            if not text or not _CONSTRAINT_RE.search(text):
                continue
            key = (doc.file_path, line_no, text)
            if key in seen:
                continue
            seen.add(key)
            results.append(
                {
                    "file": doc.file_path,
                    "line": line_no,
                    "text": text,
                    "detection": "rule_based",
                    "_match": 1 if q_lower and q_lower in text.casefold() else 0,
                }
            )
    # Prioritize lines containing the query term.
    results.sort(key=lambda item: (-int(item["_match"]), str(item["file"]), int(item["line"])))
    for item in results:
        item.pop("_match", None)
    return results


def _fit_oversized_item(
    payload: dict[str, object],
    target_list: list[dict[str, object]],
    item: dict[str, object],
    max_tokens: int,
) -> dict[str, object]:
    """Shrink an oversized first-page diagram item so output stays within max_tokens."""
    if estimate_json_tokens(payload) <= max_tokens:
        return item
    fitted = dict(item)
    if isinstance(fitted.get("source"), str):
        raw_source = fitted["source"]
        fitted["source"] = ""
        fitted["source_truncated"] = True
        target_list[-1] = fitted
        overhead = estimate_json_tokens(payload)
        remaining = max(1, max_tokens - overhead)
        chunk, _ = slice_text_by_blocks(raw_source, remaining, 0)
        fitted["source"] = chunk
        return fitted
    if "details" in fitted or "relations" in fitted:
        fitted.pop("details", None)
        if isinstance(fitted.get("relations"), list):
            fitted["relations"] = fitted["relations"][:10]
        if isinstance(fitted.get("elements"), list):
            fitted["elements"] = fitted["elements"][:12]
        fitted["truncated"] = True
        return fitted
    return item


def analyze_documents(
    index: DocumentIndex,
    query: str,
    *,
    paths: list[str] | None = None,
    analysis: list[str] | None = None,
    max_depth: int = 1,
    diagram_detail: str = "compact",
    max_tokens: int = 3000,
    cursor: str | None = None,
) -> dict[str, object]:
    """Run structural analysis across Markdown files within the output token budget."""
    clean_query = query.strip()
    if not clean_query:
        return {"status": "error", "error": "query must not be empty"}
    if diagram_detail not in {"compact", "structure", "source"}:
        return {"status": "error", "error": "diagram_detail must be compact, structure, or source"}

    try:
        offset = _decode_analysis_cursor(cursor)
    except ValueError:
        return {"status": "error", "error": "Invalid cursor"}

    requested = set(analysis) if analysis else {"related_sections"}
    unknown = requested - _VALID_ANALYSIS
    if unknown:
        return {
            "status": "error",
            "error": f"Unknown analysis items: {', '.join(sorted(unknown))}",
        }

    docs, errors = index.get_documents(paths)
    search_res = search_sections(
        docs,
        clean_query,
        mode=index.config.search.default_mode,
        max_results=min(20, index.config.search.max_results),
        max_tokens=index.config.tokens.search_hard_limit,
        output_mode="compact",
    )
    matched_sections = search_res.get("results", []) if search_res.get("status") == "ok" else []

    doc_map = {doc.file_path: doc for doc in docs}
    seed_files = {str(item["file"]) for item in matched_sections if isinstance(item, dict)}
    seed_docs = [doc_map[f] for f in sorted(seed_files) if f in doc_map]

    references_out: list[dict[str, object]] = []
    expanded_docs = list(seed_docs)
    if "references" in requested and seed_docs:
        references_out, visited = collect_references(index, seed_docs, max_depth=max_depth)
        expanded_docs = list(visited.values())

    constraints_out: list[dict[str, object]] = []
    if "constraints" in requested and expanded_docs:
        constraints_out = extract_constraints(expanded_docs, clean_query)

    diagrams_out: list[dict[str, object]] = []
    if "diagrams" in requested and expanded_docs:
        for doc in expanded_docs:
            for diag in doc.diagrams:
                diagrams_out.append(diag.to_output(detail=diagram_detail, query=clean_query))

    sections_out: list[dict[str, object]] = []
    if "related_sections" in requested:
        for item in matched_sections:
            if not isinstance(item, dict):
                continue
            sections_out.append(
                {
                    "file": item["file"],
                    "section_id": item["section_id"],
                    "heading": item["heading"],
                    "start_line": item["start_line"],
                    "end_line": item["end_line"],
                    "relevance": item["score"],
                }
            )

    # Flatten prioritized items so cursor pagination works consistently across buckets.
    stream: list[tuple[str, dict[str, object]]] = []
    for bucket_name, items in (
        ("sections", sections_out),
        ("references", references_out),
        ("constraints", constraints_out),
        ("diagrams", diagrams_out),
    ):
        for item in items:
            stream.append((bucket_name, item))

    payload: dict[str, object] = {
        "status": "ok",
        "query": clean_query,
        "analysis_level": "structural",
        "summary": {
            "documents_scanned": len(docs),
            "related_sections": len(sections_out),
            "references_found": len(references_out),
            "constraints_found": len(constraints_out),
            "diagrams_found": len(diagrams_out),
            "returned_sections": 0,
            "returned_references": 0,
            "returned_constraints": 0,
            "returned_diagrams": 0,
        },
        "sections": [],
        "constraints": [],
        "references": [],
        "diagrams": [],
        "truncated": False,
        "next_cursor": None,
    }
    if errors:
        payload["skipped_files"] = errors[:10]

    consumed = 0
    for bucket_name, item in stream[offset:]:
        target_list: list[dict[str, object]] = payload[bucket_name]  # type: ignore[assignment]
        target_list.append(item)
        payload["truncated"] = True
        payload["next_cursor"] = _encode_analysis_cursor(offset + consumed + 1)
        if estimate_json_tokens(payload) > max_tokens:
            if consumed > 0:
                target_list.pop()
                break
            target_list[-1] = _fit_oversized_item(payload, target_list, item, max_tokens)
        consumed += 1

    next_offset = offset + consumed
    has_more = next_offset < len(stream)
    summary: dict[str, int] = payload["summary"]  # type: ignore[assignment]
    summary["returned_sections"] = len(payload["sections"])  # type: ignore[arg-type]
    summary["returned_references"] = len(payload["references"])  # type: ignore[arg-type]
    summary["returned_constraints"] = len(payload["constraints"])  # type: ignore[arg-type]
    summary["returned_diagrams"] = len(payload["diagrams"])  # type: ignore[arg-type]
    payload["truncated"] = has_more
    payload["next_cursor"] = _encode_analysis_cursor(next_offset) if has_more else None
    return payload
