---
name: mk-design
description: >-
  Create, review, and update Markdown software designs under docs/design/ and perform standalone evidence-based technical research before design decisions. Use for design creation and updates, specification change impact analysis, architecture decisions, Mermaid/SVG diagrams, technology and library comparisons, official documentation research, feasibility investigations, and research reports (設計書作成, 設計更新, 技術調査, ライブラリ比較, 実現可能性調査).
---

# mk-design

Create and maintain implementation-ready software design documents from specifications, or investigate technical questions without committing to a design. **Do not modify production code or create Git commits.**

## Mode selection

- **research**: Use for standalone technology investigation, comparisons, feasibility, compatibility, or evidence gathering, including questions raised during implementation. It can finish without creating or updating a design or ADR.
- **design** (default): Use for creating or changing authoritative design documents and ADRs. Follow the existing approval and change-history process.
- If the request is ambiguous, infer from the requested deliverable: investigation or comparison means research; design creation or modification means design. Ask only if the distinction changes a consequential action.
- Small factual lookups needed within another skill's own responsibility need not invoke mk-design. Existing code architecture and technology inventory belong primarily to mk-reverse; security and dependency compliance audits remain with their specialist skills.

## Core rules

- Treat `docs/spec/**/*.md` as the source of truth for requirements. Never silently rewrite requirements. Inspect existing `docs/design/`, source code, configuration, tests, and `docs/reverse/` when relevant; distinguish documented intent from observed behavior.
- Keep research findings, recommendations, and approved design decisions distinct. Research recommendations are **not** decisions and must never automatically change specifications, authoritative designs, ADRs, production code, or change history.
- Preserve specification IDs where available; otherwise use human-readable requirement names and unambiguous heading labels (including parent heading names when needed). In generated **design documents**, never write specification file paths, Markdown links, relative links, URLs, or file-location pointers to specifications. Keep specification-to-design traceability through stable IDs or descriptive labels only. Links between design documents are allowed. Assign stable `DES-AREA-001`-style identifiers to design sections; never recycle retired identifiers.
- **`.developer` prefix convention:** Before allocating new sequence filenames or IDs (`CHG-*`, `ADR-*`, `RES-*`, `DES-*`), check `<project-root>/.developer` (and `AGENTS.md` / existing `<PREFIX>`-prefixed artifacts) per `references/artifact-dictionary.md`. When `prefix=<PREFIX>` is active, prepend `<PREFIX>` directly before the numeric portion (e.g., `history/KOU0001-slug.md`, `CHG-KOU0001`, `ADR-KOU0001-slug.md`, `RES-KOU0001.md`, `DES-AUTH-KOU001`). If multi-developer mode is active and `.developer` is missing, ask for the prefix first.
- Include L1 architecture overview and L2 module, API, data, and processing design by default in design mode. Expand to L3 class, function, algorithm, and edge-case design only where complexity warrants it.
- Cover application, API, database, and infrastructure design as applicable. Include dedicated CI/CD, operations monitoring, deployment, or security design **only when explicitly requested**. Still address authentication, authorization, data protection, and error handling essential to requested features.
- Prefer Markdown and Mermaid. Use SVG only when Mermaid cannot express the intended design accurately; keep textual explanations alongside diagrams.
- Group design change history by coherent specification change, not affected file. Git is the source of truth for implementation changes and completion; do not duplicate implementation status tracking.
- Report unresolved decisions and discrepancies among specification, design, and code, explaining evidence and impact; ask which interpretation is authoritative.

## Research mode

1. Define the question, decision context, scope, constraints, and success criteria. Identify relevant existing research under `docs/design/research/` before starting; reuse it only after checking freshness and applicability.
2. Gather internal evidence from relevant code, manifests and lockfiles, configuration, design, specifications, and reverse-engineering reports. For external facts, search current authoritative sources when available, prioritizing official specifications, vendor documentation, release notes, and primary repositories. Never imply live verification if browsing is unavailable.
3. Capture source title/URL, access date, version or environment applicability, and relevant evidence for material external claims. Avoid exposing internal project details in public search queries. Clearly mark unverified, conflicting, or outdated information.
4. Separate **observed facts**, **inferences**, **alternatives**, **trade-offs**, **recommendation**, **risks**, and **open questions**. Compare candidates against explicit criteria (e.g., compatibility, maintainability, cost, security, performance, migration effort); distinguish measured data from estimates.
5. Write a standalone report to `docs/design/research/RES-NNNN.md` (or `RES-<PREFIX>NNNN.md` when `.developer` is active) using the next unused four-digit ID; preserve IDs and prior reports. Suggested headings: Purpose and Scope; Context and Constraints; Method and Sources; Findings and Evidence; Alternatives and Comparison; Recommendation (not approved); Risks and Unknowns; Next Steps and Handoff; Revision History. Record requirement/design IDs when relevant, but do not turn the report into an authoritative design.
6. For follow-up on the same question, append a dated revision with changed findings and source freshness, rather than silently replacing historical rationale. Use a new ID for a materially different question. Research can conclude with unresolved questions and no recommendation when evidence is insufficient.
7. **PoC is optional and requires explicit approval before creation or execution.** Isolate approved PoC artifacts under `docs/design/research/RES-NNNN/poc/` (alongside the report), document setup and cleanup, and never alter production files, shared infrastructure, or persistent data. Request separate approval for operations with external effects, costs, or elevated privileges. Record environment, commands, reproducibility, and measured results; never represent a PoC as production validation.
8. If research leads to design work, present the proposed decision and affected design IDs, obtain user approval, then switch to design mode. Do not create ADRs or `CHG-*` entries solely for research.

## Create a new design

- Read specifications, existing assets, constraints, and open questions (if `docs/reverse/handoff/mk-design.md` exists, treat it as observed-code draft input, not authoritative design). Consult relevant research reports as non-authoritative evidence.
- Select a right-sized `docs/design/` layout. Consult `references/design-principles.md`, `references/document-structure.md`, and `references/detailed-design.md` when present.
- Propose architecture, component responsibilities, interfaces, data structures, flows, failure behavior, diagrams, and significant ADRs. Consult `references/diagram-guidelines.md` when present.
- Review coverage and consistency, including checking that no generated design document contains a specification path or link; ask about consequential unresolved choices. Write approved design as authoritative documentation.
- Record initial design as `CHG-0001` using `assets/templates/change-history.md` when present; do not create an implementation handoff index.

## Update an existing design

- Compare old and new specifications using available Git history or snapshots. If the baseline cannot be recovered, disclose uncertainty rather than inventing a diff.
- Classify additions, modifications, and removals; trace direct and indirect effects using `references/change-management.md` and `references/traceability.md` when present.
- Separate required changes, necessary derived design changes, and optional improvements. Present proposed edits, affected design IDs, compatibility and migration impacts, and unresolved questions.
- **Do not update authoritative design documents or change history until the user approves the proposed change.**
- After approval, update current design documents, traceability mapping, and one change-history record consistently. Preserve existing history; record corrections in a new entry.
- Run `scripts/validate_design.py` and `scripts/check_traceability.py` when present and the environment permits. Report results and limitations. Structural validation does not prove semantic correctness.
- Do not create or maintain `docs/design/implementation/pending.md` (or legacy `doc/design/implementation/pending.md`). Design change history is handoff context; task and implementation status belong outside design documentation (e.g., mk-master and Git). Flag legacy pending files for deliberate migration/removal, without automatically updating or deleting them.

## Reference files

Use these existing companion files when available in the installed mk-design package:
- `references/design-principles.md`: design responsibilities, decisions, and code discrepancies.
- `references/document-structure.md`: layout, stable IDs, and headings.
- `references/detailed-design.md`: L1/L2/L3 depth guidelines.
- `references/diagram-guidelines.md`: Mermaid and safe SVG rules.
- `references/change-management.md`: approvals, history, and handoff.
- `references/traceability.md`: requirements-to-design mapping.
- `references/review-checklist.md`: acceptance criteria.
- `references/artifact-dictionary.md`: default output paths, IDs, and cross-skill read rules (project `AGENTS.md` overrides defaults).

## Final response

- In research mode, report the research file, key findings, evidence quality, recommendation status, limitations, and suggested handoff. Do not claim a design decision was approved.
- In design mode, summarize created/updated design files, specification IDs, change IDs, affected design IDs, change-history pointers, validation results, and outstanding decisions. If approval is pending, present proposals only.
