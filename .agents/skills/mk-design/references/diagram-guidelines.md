# Diagram guidelines
- Prefer Mermaid: flowchart, sequenceDiagram, stateDiagram-v2, classDiagram, erDiagram, and similar formats.
- Use SVG only when precise positioning or complex relationships cannot be represented adequately with Mermaid. Save editable SVG under `docs/design/diagrams/`.
- Never embed scripts, foreignObject, event-handler attributes, external URL references, or executable content in SVG. Describe the diagram's meaning, constraints, and legend in Markdown as well.
- Validate Mermaid rendering when tools are available. Check SVG XML syntax and unsafe constructs. Report unverified diagrams honestly.
