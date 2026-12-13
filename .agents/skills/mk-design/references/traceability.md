# Traceability
- Use existing specification IDs where available. Otherwise use human-readable requirement names or heading labels, qualified by parent heading names where needed. Do not include specification file paths, URLs, or Markdown links in generated design artifacts, including traceability tables and history. The skill may read specification files internally, but their locations must not become output dependencies. Links among design documents are permitted.
- Maintain a table with `Requirement ID or label | Design ID | Design file | Notes` in README or traceability.md.
- Allow many-to-many mappings. On design removal, inspect related requirements and change history.
- Report uncovered requirements, duplicate design IDs, orphaned design sections, and broken references. Static checks cannot guarantee semantic consistency.
