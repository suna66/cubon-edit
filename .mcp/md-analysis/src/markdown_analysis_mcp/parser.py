"""Markdown parser for headings, sections, links, requirement IDs, and diagram fences."""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import re

from markdown_analysis_mcp.config import AppConfig
from markdown_analysis_mcp.diagram_parser import parse_diagram
from markdown_analysis_mcp.models import (
    DiagramRecord,
    DocumentRecord,
    ReferenceRecord,
    SectionRecord,
)

_FENCE_OPEN_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})([^\n]*)$")
_HEADING_RE = re.compile(r"^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$")
_MD_LINK_RE = re.compile(r"(?<!!)\[[^\]]+\]\(([^)\s]+)(?:\s+[\"'][^\"']*[\"'])?\)")
_ASCII_ID_ADJACENT = frozenset(
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-"
)


def _make_section_id(
    file_path: str,
    file_hash: str,
    heading: str,
    occurrence: int,
    start_line: int,
) -> str:
    raw = f"{file_path}:{file_hash[:12]}:{heading}:{occurrence}:{start_line}"
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:8]
    return f"sec-{digest}"


def _compile_req_patterns(patterns: tuple[str, ...]) -> list[re.Pattern[str]]:
    compiled: list[re.Pattern[str]] = []
    for pat in patterns:
        try:
            compiled.append(re.compile(pat))
        except re.error:
            continue
    return compiled


def _extract_requirement_ids(text: str, patterns: list[re.Pattern[str]]) -> tuple[str, ...]:
    found: list[str] = []
    seen: set[str] = set()
    text_len = len(text)
    for pat in patterns:
        for match in pat.finditer(text):
            start, end = match.span()
            if start > 0 and text[start - 1] in _ASCII_ID_ADJACENT:
                continue
            if end < text_len and text[end] in _ASCII_ID_ADJACENT:
                continue
            token = match.group(0)
            if token and token not in seen:
                seen.add(token)
                found.append(token)
    return tuple(found)


def _fence_lang(info_string: str) -> str:
    parts = info_string.strip().split()
    return parts[0].lower() if parts else ""


def _is_fence_close(line: str, fence_char: str, fence_len: int) -> bool:
    stripped = line.lstrip(" ")
    if len(line) - len(stripped) > 3:
        return False
    marker = stripped.rstrip()
    return len(marker) >= fence_len and set(marker) == {fence_char}


def parse_document(
    *,
    file_path: str,
    raw_text: str,
    mtime_ns: int,
    file_size: int,
    config: AppConfig,
) -> DocumentRecord:
    """Parse a Markdown document into sections, references, and embedded diagrams."""
    file_hash = hashlib.sha256(raw_text.encode("utf-8")).hexdigest()
    modified_at = datetime.fromtimestamp(mtime_ns / 1_000_000_000, tz=timezone.utc).isoformat()
    lines = raw_text.splitlines()
    total_lines = len(lines)

    # First pass: locate headings and fenced code blocks (ignore '#' inside fences).
    headings: list[tuple[int, int, str]] = []  # (line_no_1based, level, text)
    fences: list[tuple[int, int, str, str]] = []  # (start_line, end_line, lang, content)

    in_fence = False
    fence_char = ""
    fence_len = 0
    fence_start = 0
    fence_lang = ""
    fence_body: list[str] = []

    for idx, line in enumerate(lines, start=1):
        if in_fence:
            if _is_fence_close(line, fence_char, fence_len):
                fences.append((fence_start, idx, fence_lang, "\n".join(fence_body)))
                in_fence = False
                fence_char = ""
                fence_len = 0
                fence_body = []
            else:
                fence_body.append(line)
            continue

        open_match = _FENCE_OPEN_RE.match(line)
        if open_match:
            marker = open_match.group(1)
            info = open_match.group(2)
            # Backtick fences cannot contain backticks in the info string per CommonMark.
            if marker[0] == "`" and "`" in info:
                pass
            else:
                in_fence = True
                fence_char = marker[0]
                fence_len = len(marker)
                fence_start = idx
                fence_lang = _fence_lang(info)
                fence_body = []
                continue

        h_match = _HEADING_RE.match(line)
        if h_match:
            headings.append((idx, len(h_match.group(1)), h_match.group(2).strip()))

    if in_fence:
        fences.append((fence_start, total_lines, fence_lang, "\n".join(fence_body)))

    # Build section boundaries: heading to just before next heading of same or higher level.
    req_patterns = _compile_req_patterns(config.analysis.requirement_patterns)
    sections: list[SectionRecord] = []
    heading_counts: dict[str, int] = {}

    if not headings:
        content = "\n".join(lines)
        title = file_path.rsplit("/", 1)[-1]
        sec_id = _make_section_id(file_path, file_hash, title, 0, 1)
        req_ids = _extract_requirement_ids(content, req_patterns)
        sections.append(
            SectionRecord(
                section_id=sec_id,
                file_path=file_path,
                heading=title,
                level=0,
                start_line=1,
                end_line=max(1, total_lines),
                content_hash=hashlib.sha256(content.encode("utf-8")).hexdigest()[:12],
                parent_id=None,
                content=content,
                search_text=f"{file_path}\n{content}",
                requirement_ids=req_ids,
            )
        )
    else:
        title = headings[0][2]
        # Preserve non-empty preamble content (e.g., YAML frontmatter or intro) before first heading.
        first_heading_line = headings[0][0]
        if first_heading_line > 1:
            preamble_lines = lines[: first_heading_line - 1]
            if any(line.strip() for line in preamble_lines):
                preamble_heading = f"{file_path.rsplit('/', 1)[-1]} (preamble)"
                preamble_content = "\n".join(preamble_lines)
                preamble_id = _make_section_id(file_path, file_hash, preamble_heading, 0, 1)
                sections.append(
                    SectionRecord(
                        section_id=preamble_id,
                        file_path=file_path,
                        heading=preamble_heading,
                        level=0,
                        start_line=1,
                        end_line=first_heading_line - 1,
                        content_hash=hashlib.sha256(preamble_content.encode("utf-8")).hexdigest()[:12],
                        parent_id=None,
                        content=preamble_content,
                        search_text=f"{file_path}\n{preamble_content}",
                        requirement_ids=_extract_requirement_ids(preamble_content, req_patterns),
                    )
                )

        # Track parent section IDs via a level stack.
        stack: list[tuple[int, str]] = []
        for i, (start_line, level, heading_text) in enumerate(headings):
            end_line = total_lines
            for next_line, next_level, _ in headings[i + 1 :]:
                if next_level <= level:
                    end_line = next_line - 1
                    break
            end_line = max(start_line, end_line)
            # Use direct body (before any child heading) for search_text to avoid
            # duplicate hits and BM25 document-frequency skew across nested headings.
            direct_end = headings[i + 1][0] - 1 if i + 1 < len(headings) else total_lines
            direct_end = max(start_line, min(end_line, direct_end))

            occ = heading_counts.get(heading_text, 0)
            heading_counts[heading_text] = occ + 1
            sec_id = _make_section_id(file_path, file_hash, heading_text, occ, start_line)

            while stack and stack[-1][0] >= level:
                stack.pop()
            parent_id = stack[-1][1] if stack else None
            stack.append((level, sec_id))

            content = "\n".join(lines[start_line - 1 : end_line])
            own_content = "\n".join(lines[start_line - 1 : direct_end])
            req_ids = _extract_requirement_ids(own_content, req_patterns)
            sections.append(
                SectionRecord(
                    section_id=sec_id,
                    file_path=file_path,
                    heading=heading_text,
                    level=level,
                    start_line=start_line,
                    end_line=end_line,
                    content_hash=hashlib.sha256(content.encode("utf-8")).hexdigest()[:12],
                    parent_id=parent_id,
                    content=content,
                    search_text=f"{file_path}\n{heading_text}\n{own_content}",
                    requirement_ids=req_ids,
                )
            )

    def _find_owner_section(line_no: int) -> SectionRecord:
        owner = sections[0]
        for sec in sections:
            if sec.start_line <= line_no <= sec.end_line:
                owner = sec
        return owner

    # Parse supported diagram fences and augment owner section search_text.
    diagrams: list[DiagramRecord] = []
    diagram_terms_by_section: dict[str, list[str]] = {}
    if config.diagrams.enabled:
        allowed_langs = set(config.diagrams.languages)
        if "plantuml" in allowed_langs:
            allowed_langs.add("puml")
        for f_start, f_end, f_lang, f_body in fences:
            if f_lang in allowed_langs:
                owner = _find_owner_section(f_start)
                diag = parse_diagram(
                    file_path=file_path,
                    file_hash=file_hash,
                    section_id=owner.section_id,
                    language=f_lang,
                    source=f_body,
                    start_line=f_start,
                    end_line=f_end,
                )
                diagrams.append(diag)
                if diag.elements:
                    diagram_terms_by_section.setdefault(owner.section_id, []).extend(diag.elements)

    if diagram_terms_by_section:
        updated_sections: list[SectionRecord] = []
        for sec in sections:
            extra = diagram_terms_by_section.get(sec.section_id)
            if extra:
                updated_sections.append(
                    SectionRecord(
                        section_id=sec.section_id,
                        file_path=sec.file_path,
                        heading=sec.heading,
                        level=sec.level,
                        start_line=sec.start_line,
                        end_line=sec.end_line,
                        content_hash=sec.content_hash,
                        parent_id=sec.parent_id,
                        content=sec.content,
                        search_text=f"{sec.search_text}\n{' '.join(extra)}",
                        requirement_ids=sec.requirement_ids,
                    )
                )
            else:
                updated_sections.append(sec)
        sections = updated_sections

    # Extract Markdown links and requirement ID references outside code fences.
    fence_ranges = tuple((s, e) for s, e, _, _ in fences)

    def _in_fence(line_no: int) -> bool:
        return any(s <= line_no <= e for s, e in fence_ranges)

    references: list[ReferenceRecord] = []
    for line_no, line in enumerate(lines, start=1):
        if _in_fence(line_no):
            continue
        owner = _find_owner_section(line_no)
        for match in _MD_LINK_RE.finditer(line):
            target = match.group(1).strip()
            if not target or target.startswith("#"):
                continue
            ref_type = "external_link" if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", target) else "markdown_link"
            references.append(
                ReferenceRecord(
                    source_file=file_path,
                    source_section=owner.section_id,
                    target=target,
                    ref_type=ref_type,
                    line=line_no,
                )
            )
        for req_id in _extract_requirement_ids(line, req_patterns):
            references.append(
                ReferenceRecord(
                    source_file=file_path,
                    source_section=owner.section_id,
                    target=req_id,
                    ref_type="requirement_id",
                    line=line_no,
                )
            )

    return DocumentRecord(
        file_path=file_path,
        file_hash=file_hash,
        modified_at=modified_at,
        mtime_ns=mtime_ns,
        file_size=file_size,
        title=title,
        sections=tuple(sections),
        references=tuple(references),
        diagrams=tuple(diagrams),
        lines=tuple(lines),
        fence_ranges=fence_ranges,
    )
