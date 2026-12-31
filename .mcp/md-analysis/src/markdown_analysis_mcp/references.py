"""Reference resolution and depth-limited traversal for Markdown links and requirement IDs."""

from __future__ import annotations

from collections import deque
from pathlib import Path
from urllib.parse import unquote

from markdown_analysis_mcp.indexer import DocumentIndex
from markdown_analysis_mcp.models import DocumentRecord, ReferenceRecord


def resolve_markdown_link(index: DocumentIndex, source_file: str, raw_target: str) -> str | None:
    """Resolve a relative Markdown link target against source_file within project root."""
    target_no_frag = unquote(raw_target.split("#", 1)[0].split("?", 1)[0].strip())
    if not target_no_frag:
        return None
    if target_no_frag.startswith("/"):
        return None
    source_parent = Path(source_file).parent
    joined = (source_parent / target_no_frag).as_posix()
    # Normalize internal relative segments before delegating to root confinement check.
    parts: list[str] = []
    for part in joined.split("/"):
        if part in {"", "."}:
            continue
        if part == "..":
            if not parts:
                return None
            parts.pop()
            continue
        parts.append(part)
    normalized = "/".join(parts)
    if not normalized:
        return None
    try:
        resolved = index.resolve_safe_path(normalized)
        if not resolved.is_file():
            return None
        rel = index.to_relative_posix(resolved)
        return rel if index.is_allowed_file(rel) else None
    except (OSError, ValueError):
        return None


def collect_references(
    index: DocumentIndex,
    seed_docs: list[DocumentRecord],
    *,
    max_depth: int = 1,
) -> tuple[list[dict[str, object]], dict[str, DocumentRecord]]:
    """Collect deduplicated references starting from seed_docs up to max_depth."""
    depth_limit = max(0, min(max_depth, index.config.analysis.max_reference_depth))
    visited_docs: dict[str, DocumentRecord] = {doc.file_path: doc for doc in seed_docs}
    queue: deque[tuple[DocumentRecord, int]] = deque((doc, 0) for doc in seed_docs)
    seen_edges: set[tuple[str, str, str, int]] = set()
    references: list[dict[str, object]] = []

    while queue:
        doc, depth = queue.popleft()
        for ref in doc.references:
            resolved_file: str | None = None
            if ref.ref_type == "markdown_link":
                resolved_file = resolve_markdown_link(index, doc.file_path, ref.target)
            edge_key = (ref.source_file, ref.target, ref.ref_type, ref.line)
            if edge_key not in seen_edges:
                seen_edges.add(edge_key)
                enriched = ReferenceRecord(
                    source_file=ref.source_file,
                    source_section=ref.source_section,
                    target=ref.target,
                    ref_type=ref.ref_type,
                    line=ref.line,
                    resolved_file=resolved_file,
                )
                references.append(enriched.to_output())

            if resolved_file and depth < depth_limit and resolved_file not in visited_docs:
                try:
                    next_doc = index.get_document(resolved_file)
                except (OSError, ValueError):
                    continue
                visited_docs[resolved_file] = next_doc
                queue.append((next_doc, depth + 1))

    return references, visited_docs
