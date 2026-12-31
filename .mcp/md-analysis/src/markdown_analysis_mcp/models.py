"""Data models for indexed Markdown documents, sections, references, and diagrams."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class DiagramRecord:
    diagram_id: str
    file_path: str
    section_id: str
    language: str
    diagram_type: str
    start_line: int
    end_line: int
    source_hash: str
    parse_status: str
    elements: tuple[str, ...] = ()
    relations: tuple[dict[str, str], ...] = ()
    details: dict[str, object] = field(default_factory=dict)
    source: str = ""
    warnings: tuple[str, ...] = ()

    def to_output(self, detail: str = "compact", query: str = "") -> dict[str, object]:
        base: dict[str, object] = {
            "diagram_id": self.diagram_id,
            "file": self.file_path,
            "section_id": self.section_id,
            "language": self.language,
            "diagram_type": self.diagram_type,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "parse_status": self.parse_status,
        }
        if self.warnings:
            base["warnings"] = list(self.warnings)
        if detail == "source":
            base["source"] = self.source
            return base
        if detail == "structure":
            base["elements"] = list(self.elements)
            base["relations"] = [dict(rel) for rel in self.relations]
            if self.details:
                base["details"] = self.details
            return base
        # compact
        q_lower = query.strip().casefold()
        matched = [el for el in self.elements if q_lower and q_lower in el.casefold()]
        base["elements_count"] = len(self.elements)
        base["relations_count"] = len(self.relations)
        base["elements"] = list(self.elements[:12])
        if matched:
            base["matched_elements"] = matched[:10]
        return base


@dataclass(frozen=True)
class ReferenceRecord:
    source_file: str
    source_section: str
    target: str
    ref_type: str
    line: int
    resolved_file: str | None = None

    def to_output(self) -> dict[str, object]:
        out: dict[str, object] = {
            "source": self.source_file,
            "source_section": self.source_section,
            "target": self.target,
            "type": self.ref_type,
            "line": self.line,
        }
        if self.resolved_file is not None:
            out["resolved_file"] = self.resolved_file
        return out


@dataclass(frozen=True)
class SectionRecord:
    section_id: str
    file_path: str
    heading: str
    level: int
    start_line: int
    end_line: int
    content_hash: str
    parent_id: str | None
    content: str
    search_text: str
    requirement_ids: tuple[str, ...] = ()


@dataclass(frozen=True)
class DocumentRecord:
    file_path: str
    file_hash: str
    modified_at: str
    mtime_ns: int
    file_size: int
    title: str
    sections: tuple[SectionRecord, ...]
    references: tuple[ReferenceRecord, ...]
    diagrams: tuple[DiagramRecord, ...]
    lines: tuple[str, ...]
    fence_ranges: tuple[tuple[int, int], ...] = ()

    @property
    def section_count(self) -> int:
        return len(self.sections)
