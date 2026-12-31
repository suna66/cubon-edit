"""Supported-subset parser for embedded Mermaid and PlantUML diagrams."""

from __future__ import annotations

import hashlib
import re

from markdown_analysis_mcp.models import DiagramRecord

# Mermaid flowchart node token pattern: ID followed by optional shape brackets/label.
_MERMAID_NODE_RE = re.compile(
    r"^\s*([A-Za-z0-9_.-]+)"
    r"(?:"
    r"\[\[(.*?)\]\]|"
    r"\[\((.*?)\)\]|"
    r"\(\[(.*?)\]\)|"
    r"\(\((.*?)\)\)|"
    r"\[(.*?)\]|"
    r"\{(.*?)\}|"
    r"\((.*?)\)"
    r")?\s*$"
)
_MERMAID_EDGE_SPLIT_RE = re.compile(
    r"\s*(?:--\s+([^->]+?)\s+-->|(?:--+>|==+>|-\.+->|-->|---|-\.-|==>)(?:\s*\|([^|]+)\|)?)\s*"
)
_MERMAID_CLASS_STMT_RE = re.compile(r"^class\s+[A-Za-z0-9_,.-]+\s+[A-Za-z0-9_.-]+\s*$")
_MERMAID_SEQ_PARTICIPANT_RE = re.compile(
    r"^\s*(?:participant|actor)\s+([A-Za-z0-9_.-]+)(?:\s+as\s+(.+))?\s*$",
    re.IGNORECASE,
)
_MERMAID_SEQ_MSG_RE = re.compile(
    r"^\s*([A-Za-z0-9_.-]+?)\s*(-->>|->>|-->|->|-\)|--x|-x)[+-]?\s*([A-Za-z0-9_.-]+)\s*:\s*(.+?)\s*$"
)
_MERMAID_CLASS_DECL_RE = re.compile(r"^\s*class\s+([A-Za-z0-9_.-]+)(?:\s*\{)?\s*$")
_MERMAID_CLASS_REL_RE = re.compile(
    r"^\s*([A-Za-z0-9_.-]+?)\s*(<\|--|--\|>|\*--|o--|--\*|--o|<--|-->|--|\.\.>|\.\.\|>|<\|\.\.)\s*"
    r"([A-Za-z0-9_.-]+)(?:\s*:\s*(.+))?\s*$"
)
_PUML_CLASS_REL_RE = re.compile(
    r'^\s*"?([A-Za-z0-9_.-]+?)"?\s*'
    r'(?:"[^"]*"\s+)?'
    r"(<\|--|--\|>|<\|-|-\|>|\*--|o--|--\*|--o|<--|-->|<-|->|--|\.\.>|\.\.\|>|<\|\.\.|\.\.)\s*"
    r'(?:"[^"]*"\s+)?'
    r'"?([A-Za-z0-9_.-]+)"?(?:\s*:\s*(.+))?\s*$'
)

_PUML_PARTICIPANT_RE = re.compile(
    r"^\s*(?:participant|actor|boundary|control|entity|database|collections|queue)\s+"
    r"(?:\"([^\"]+)\"\s+as\s+([A-Za-z0-9_.-]+)|([A-Za-z0-9_.-]+)(?:\s+as\s+\"?([^\"\n]+)\"?)?)\s*$",
    re.IGNORECASE,
)
_PUML_SEQ_MSG_RE = re.compile(
    r"^\s*([A-Za-z0-9_.-]+?|\"[^\"]+\")\s*(-->>|->>|-->|->|<--|<\-)\s*"
    r"([A-Za-z0-9_.-]+|\"[^\"]+\")\s*:\s*(.+?)\s*$"
)
_PUML_CLASS_DECL_RE = re.compile(
    r"^\s*(?:abstract\s+)?(?:class|interface|enum)\s+\"?([A-Za-z0-9_.-]+)\"?"
    r"(?:\s*<<[^>]+>>)?(?:\s+(?:extends|implements)\s+[A-Za-z0-9_.,\s-]+)?(?:\s*\{)?\s*$"
)
_PUML_UNSUPPORTED_RE = re.compile(
    r"(?:^\s*\[\*\]\s*[-.]*>|[-.]*>\s*\[\*\]\s*$|"
    r"^\s*(?:state|component|usecase|node|cloud|artifact|rectangle|storage|card|folder|frame)\s+|"
    r"^\s*\[[^\]]+\]\s*[-.]*>)",
    re.IGNORECASE,
)
_PUML_INCLUDE_RE = re.compile(r"^\s*!(?:include|include_once|include_many|includesub)\b", re.IGNORECASE)


def _strip_quotes(text: str) -> str:
    return text.strip().strip('"').strip("'")


def _add_unique(items: list[str], seen: set[str], value: str) -> None:
    cleaned = value.strip()
    if cleaned and cleaned not in seen:
        seen.add(cleaned)
        items.append(cleaned)


def _parse_mermaid_node_token(raw: str, labels: dict[str, str]) -> str:
    token = raw.strip()
    match = _MERMAID_NODE_RE.match(token)
    if not match:
        return token
    node_id = match.group(1)
    label_candidates = [g for g in match.groups()[1:] if g is not None]
    if label_candidates:
        label = _strip_quotes(label_candidates[0])
        labels[node_id] = label
        return label
    return labels.get(node_id, node_id)


def _outside_label_mask(line: str) -> list[bool]:
    """Return True at each index that lies outside quoted strings and node-label brackets."""
    mask: list[bool] = []
    in_quote = False
    escape = False
    bracket_depth = 0
    for ch in line:
        if in_quote:
            mask.append(False)
            if escape:
                escape = False
            elif ch == "\\":
                escape = True
            elif ch == '"':
                in_quote = False
            continue
        if ch == '"':
            in_quote = True
            mask.append(False)
            continue
        if ch in "[({":
            bracket_depth += 1
            mask.append(False)
            continue
        if ch in "])}":
            if bracket_depth > 0:
                bracket_depth -= 1
            mask.append(False)
            continue
        mask.append(bracket_depth == 0)
    return mask


def _split_mermaid_chain(line: str) -> list[tuple[str, str, str]]:
    """Split a Mermaid flowchart line (including chained A --> B --> C) into (src, label, dst) triples."""
    outside = _outside_label_mask(line)
    matches = [
        m
        for m in _MERMAID_EDGE_SPLIT_RE.finditer(line)
        if m.start() < len(outside) and all(outside[i] for i in range(m.start(), m.end()) if not line[i].isspace())
    ]
    if not matches:
        return []
    triples: list[tuple[str, str, str]] = []
    pos = 0
    segments: list[str] = []
    labels: list[str] = []
    for m in matches:
        segments.append(line[pos : m.start()].strip())
        lbl = (m.group(1) or m.group(2) or "").strip()
        labels.append(lbl)
        pos = m.end()
    segments.append(line[pos:].strip())
    for idx, lbl in enumerate(labels):
        src = segments[idx]
        dst = segments[idx + 1]
        if src and dst:
            triples.append((src, lbl, dst))
    return triples


def _parse_mermaid_flowchart(source: str) -> tuple[list[str], list[dict[str, str]], dict[str, object]]:
    labels: dict[str, str] = {}
    nodes: list[str] = []
    seen_nodes: set[str] = set()
    edges: list[dict[str, str]] = []

    for raw_line in source.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("%%"):
            continue
        if re.match(r"^(?:flowchart|graph)\s+\S+", line, re.IGNORECASE):
            continue
        if (
            line == "end"
            or line.startswith(("subgraph ", "classDef ", "style ", "linkStyle ", "direction "))
            or _MERMAID_CLASS_STMT_RE.match(line)
        ):
            continue

        triples = _split_mermaid_chain(line)
        if triples:
            for raw_src, label, raw_dst in triples:
                src = _parse_mermaid_node_token(raw_src, labels)
                dst = _parse_mermaid_node_token(raw_dst, labels)
                _add_unique(nodes, seen_nodes, src)
                _add_unique(nodes, seen_nodes, dst)
                edge: dict[str, str] = {"from": src, "to": dst}
                if label:
                    edge["label"] = label
                edges.append(edge)
        else:
            node_label = _parse_mermaid_node_token(line, labels)
            if node_label != line or re.match(r"^[A-Za-z0-9_.-]+$", line):
                _add_unique(nodes, seen_nodes, node_label)

    details: dict[str, object] = {"nodes": nodes, "edges": edges}
    return nodes, edges, details


def _parse_sequence(
    source: str,
    *,
    is_plantuml: bool,
) -> tuple[list[str], list[dict[str, str]], dict[str, object]]:
    aliases: dict[str, str] = {}
    participants: list[str] = []
    seen: set[str] = set()
    messages: list[dict[str, str]] = []

    p_re = _PUML_PARTICIPANT_RE if is_plantuml else _MERMAID_SEQ_PARTICIPANT_RE
    m_re = _PUML_SEQ_MSG_RE if is_plantuml else _MERMAID_SEQ_MSG_RE

    order = 0
    for raw_line in source.splitlines():
        line = raw_line.strip()
        if not line or line.startswith(("%%", "'", "@startuml", "@enduml")):
            continue
        p_match = p_re.match(line)
        if p_match:
            if is_plantuml:
                if p_match.group(2):
                    label, ident = _strip_quotes(p_match.group(1)), p_match.group(2)
                else:
                    ident = p_match.group(3)
                    label = _strip_quotes(p_match.group(4)) if p_match.group(4) else ident
            else:
                ident = p_match.group(1)
                label = _strip_quotes(p_match.group(2)) if p_match.group(2) else ident
            aliases[ident] = label
            _add_unique(participants, seen, label)
            continue

        m_match = m_re.match(line)
        if m_match:
            raw_src = _strip_quotes(m_match.group(1))
            arrow = m_match.group(2)
            raw_dst = _strip_quotes(m_match.group(3))
            text = m_match.group(4).strip()
            src = aliases.get(raw_src, raw_src)
            dst = aliases.get(raw_dst, raw_dst)
            _add_unique(participants, seen, src)
            _add_unique(participants, seen, dst)
            order += 1
            messages.append(
                {
                    "order": str(order),
                    "from": src,
                    "to": dst,
                    "arrow": arrow,
                    "text": text,
                }
            )

    details: dict[str, object] = {"participants": participants, "messages": messages}
    return participants, messages, details


def _parse_class(
    source: str,
    *,
    is_plantuml: bool,
) -> tuple[list[str], list[dict[str, str]], dict[str, object]]:
    decl_re = _PUML_CLASS_DECL_RE if is_plantuml else _MERMAID_CLASS_DECL_RE
    rel_re = _PUML_CLASS_REL_RE if is_plantuml else _MERMAID_CLASS_REL_RE
    classes: list[str] = []
    seen_classes: set[str] = set()
    members: dict[str, list[str]] = {}
    relations: list[dict[str, str]] = []
    current_class: str | None = None

    for raw_line in source.splitlines():
        line = raw_line.strip()
        if not line or line.startswith(("%%", "'", "@startuml", "@enduml")):
            continue
        if current_class is not None:
            if line == "}":
                current_class = None
            else:
                members.setdefault(current_class, []).append(line)
            continue

        d_match = decl_re.match(line)
        if d_match:
            cls_name = d_match.group(1)
            _add_unique(classes, seen_classes, cls_name)
            members.setdefault(cls_name, [])
            if line.endswith("{"):
                current_class = cls_name
            continue

        r_match = rel_re.match(line)
        if r_match:
            src, op, dst, label = r_match.group(1), r_match.group(2), r_match.group(3), r_match.group(4)
            _add_unique(classes, seen_classes, src)
            _add_unique(classes, seen_classes, dst)
            rel: dict[str, str] = {"from": src, "to": dst, "relation": op}
            if label:
                rel["label"] = label.strip()
            relations.append(rel)

    details: dict[str, object] = {"classes": classes, "members": members, "relations": relations}
    return classes, relations, details


def _detect_mermaid_type(source: str) -> str:
    for raw_line in source.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("%%"):
            continue
        lower = line.lower()
        if lower.startswith(("flowchart", "graph")):
            return "flowchart"
        if lower.startswith("sequencediagram"):
            return "sequence"
        if lower.startswith("classdiagram"):
            return "class"
        if lower.startswith("statediagram"):
            return "state"
        if lower.startswith("erdiagram"):
            return "er"
        if lower.startswith("gantt"):
            return "gantt"
        return "unknown"
    return "unknown"


def _detect_plantuml_type(source: str) -> str:
    has_class = False
    has_seq = False
    for raw_line in source.splitlines():
        line = raw_line.strip()
        if not line or line.startswith(("'", "@startuml", "@enduml")):
            continue
        if _PUML_UNSUPPORTED_RE.search(line):
            return "unknown"
        if _PUML_CLASS_DECL_RE.match(line):
            has_class = True
        elif _PUML_PARTICIPANT_RE.match(line) or _PUML_SEQ_MSG_RE.match(line):
            has_seq = True
    if has_class:
        return "class"
    if has_seq:
        return "sequence"
    return "unknown"


def parse_diagram(
    *,
    file_path: str,
    file_hash: str,
    section_id: str,
    language: str,
    source: str,
    start_line: int,
    end_line: int,
) -> DiagramRecord:
    """Parse a Mermaid or PlantUML fenced block without executing preprocessors."""
    lang = language.lower().strip()
    if lang == "puml":
        lang = "plantuml"
    source_hash = hashlib.sha256(source.encode("utf-8")).hexdigest()[:12]
    diagram_id = f"diag-{hashlib.sha256(f'{file_path}:{file_hash}:{start_line}:{source_hash}'.encode('utf-8')).hexdigest()[:8]}"
    warnings: list[str] = []

    if lang == "plantuml":
        if any(_PUML_INCLUDE_RE.match(line) for line in source.splitlines()):
            warnings.append("PlantUML !include directive detected and intentionally not expanded.")
        diagram_type = _detect_plantuml_type(source)
        if diagram_type == "sequence":
            elements, relations, details = _parse_sequence(source, is_plantuml=True)
            status = "parsed"
        elif diagram_type == "class":
            elements, relations, details = _parse_class(source, is_plantuml=True)
            status = "parsed"
        else:
            elements, relations, details = [], [], {}
            status = "unsupported"
    elif lang == "mermaid":
        diagram_type = _detect_mermaid_type(source)
        if diagram_type == "flowchart":
            elements, relations, details = _parse_mermaid_flowchart(source)
            status = "parsed"
        elif diagram_type == "sequence":
            elements, relations, details = _parse_sequence(source, is_plantuml=False)
            status = "parsed"
        elif diagram_type == "class":
            elements, relations, details = _parse_class(source, is_plantuml=False)
            status = "parsed"
        else:
            elements, relations, details = [], [], {}
            status = "unsupported"
    else:
        diagram_type = "unknown"
        elements, relations, details = [], [], {}
        status = "unsupported"

    return DiagramRecord(
        diagram_id=diagram_id,
        file_path=file_path,
        section_id=section_id,
        language=lang,
        diagram_type=diagram_type,
        start_line=start_line,
        end_line=end_line,
        source_hash=source_hash,
        parse_status=status,
        elements=tuple(elements),
        relations=tuple(relations),
        details=details,
        source=source,
        warnings=tuple(warnings),
    )
