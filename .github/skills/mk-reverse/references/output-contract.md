# Output contract

All outputs live under `docs/reverse/` and are written in Japanese by default. The following are **candidate** pages; create only those relevant to the repository:

- `README.md`: purpose, contents, date, revision, coverage, exclusions, unverified items, and warning that reverse analysis is not an approved specification.
- `inventory.md`: language, framework, entry points, structure, build and run commands observed in configuration (do not execute by default).
- `features.md`: user-facing behavior and important workflows with `REV-FR-*` evidence.
- `architecture.md`: current-state components, dependency direction, data flows, Mermaid diagrams.
- `api.md`, `data-model.md`, `infrastructure.md`, `integrations.md`: when applicable, include auth boundaries, persistence, IaC, external API, LLM, MCP, tools and agent flows.
- `testing.md`: existing tests and plausible untested cases, clearly separating observed tests from coverage inference.
- `evidence.md`: index of stable IDs, statements, source locations, and baseline.
- `questions.md`: unresolved questions with IDs and impact.
- `conflicts.md`: contradictions with both sides and no unapproved resolution.
- `changes.md`: baseline and comparison, new/updated/deprecated candidate IDs, affected pages, unresolved conflicts.
- `handoff/mk-spec.md`: feature and requirement **candidates**, acceptance-criteria hypotheses, evidence, questions.
- `handoff/mk-design.md`: current architecture and design issues, not an approved target design.
- `handoff/mk-qa.md`: observed tests, gaps and regression-test candidates, not executed test results.
- `handoff/mk-master.md`: task **candidates**, rationale, risk, dependencies and evidence; do not register tasks automatically.

Update rules:
1. Read existing pages and baseline before any modification.
2. Preserve confirmed human annotations and stable IDs.
3. If a section may be human-edited and boundaries are unclear, write a proposed diff for review rather than overwrite.
4. Compare Git revisions if available; otherwise compare prior inventory and current files. Record what cannot be compared.
5. Mark apparently removed findings as `deprecated-candidate`, with evidence, pending review.
6. Keep `docs/wiki/` unchanged; reference it only. Use relative links inside reverse pages, but avoid file-path links between formal spec and formal design.
7. Verify references and report incomplete analysis honestly.
