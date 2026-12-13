---
name: mk-verify
description: >-
  Verify traceability, completeness, and consistency across software requirements, designs, implementation, QA scenarios, decisions, and project tasks. Use for specification-implementation alignment, requirement coverage verification, release readiness evidence checks, change consistency checks, and requests such as "mk-verify", 整合性を検証して, トレーサビリティを確認して. Generate evidence-backed gap reports without modifying source artifacts or running tests.
---

# mk-verify

Verify cross-artifact consistency and traceability using repository evidence. This is not code review, test design, or execution.

## Safety and authority

- Treat source artifacts as read-only. Only write a requested report in `docs/verify/`. Never silently edit specs, design, code, QA, ADRs, tasks, or git state.
- Do not run tests, builds, installations, deployments, or network operations by default. Do not interpret static inspection as proof of runtime behavior.
- Determine authoritative requirements from explicit user direction and repository conventions. When artifacts disagree and precedence is unclear, report a conflict rather than choosing a winner.
- Respect loose coupling: never insert new hardcoded paths or reciprocal links between specification and design documents. Resolve relationships by stable requirement IDs, feature names, headings, and semantic evidence; include evidence locations only in the verification report.
- Report unknown, unavailable, and not applicable separately from missing or failed. Do not fabricate evidence or infer a requirement is implemented from a matching filename alone.

## Input and scope

1. Prefer user-selected feature, requirement IDs, changed files, or artifact set. Otherwise inspect repository conventions (`AGENTS.md`, `docs/spec/`, `docs/design/`, `docs/qa/`, relevant source/tests, `tasks/` or established `issues/`).
2. If no feature is specified, use a bounded, clearly declared scope: relevant changed artifacts first; otherwise ask which feature or set to verify if a full-project scan is impractical.
3. Capture a baseline (commit or working tree), applicable requirements, approved design decisions, implementation evidence, QA scenarios, and task state. Include available artifacts only; never assume absent directories are errors without context.
4. Read [references/verification-rules.md](references/verification-rules.md), [references/report-template.md](references/report-template.md), and [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides default paths).

## Workflow

1. **Inventory:** list available evidence and mark unavailable artifact types; record scope and authoritative sources.
2. **Trace:** map each in-scope requirement or acceptance criterion to design rationale, code implementation, QA scenario, and task status where applicable. Use explicit IDs when present, otherwise a stable locally assigned verification row ID. Do not modify source artifacts to add IDs.
3. **Check completeness:** detect requirements with missing design/implementation/QA evidence; identify orphan implementation or test scenarios only when relevant to the chosen scope. A missing artifact is a gap, not automatically a functional failure.
4. **Check consistency:** identify contradictions in behavior, interfaces, validation rules, data models, acceptance criteria, ADR decisions, and task completion claims. Distinguish confirmed mismatch from ambiguity or insufficient evidence.
5. **Evaluate change impact:** for changed requirements/design/code, determine whether dependent artifacts need updates. Compare before/after only when reliable baseline evidence exists.
6. **Classify:** `Aligned (static)`, `Mismatch`, `Missing evidence`, `Ambiguous`, `Stale`, or `Not applicable`; assign Critical/High/Medium/Low based on impact and confidence, not document count. `Aligned (static)` means static evidence alignment only, not test-passed.
7. **Report:** include a traceability matrix, prioritized gaps with precise evidence locations, unanswered questions, limitations, and recommended owners. Use [references/report-template.md](references/report-template.md).
8. **Handoff:** recommend `mk-spec` for requirement corrections, `mk-design` for design/ADR corrections, `mk-qa` for test scenarios, `mk-tester` for live Web/API execution of existing `mk-qa` cases, `mk-implement` for code/test changes, `mk-master` for task tracking, `mk-review` for detailed change review, and `mk-fix` for investigated defects. Do not automatically invoke mutations; obtain explicit approval before downstream edits.

## Output

- Default path: `docs/verify/VER-<next-available-three-digit-number>.md` (or `VER-<PREFIX>NNN.md`, `VER-F<PREFIX>NNN`, `V-R<PREFIX>NNN` when `<project-root>/.developer` sets `prefix=<PREFIX>`; see `references/artifact-dictionary.md`). If multi-developer mode is enabled without `.developer`, ask for the prefix first. Never overwrite. If numbering cannot be established, use `VER-YYYYMMDD-HHMMSS.md`.
- Respect user-selected report path. If filesystem access is unavailable, deliver the complete report inline and disclose that it was not saved.
- Use the user's language for report prose, preserving identifiers and code names.
- Never use the report as a replacement for the authoritative source documents.

## Boundaries

- `mk-review`: localized code/design quality and defects; `mk-verify`: relationships and consistency among project artifacts; `mk-integrate`: project-wide structural drift, duplicate logic, and overlapping library audits.
- `mk-qa`: designs scenarios; `mk-tester`: executes existing `mk-qa` Web/API cases with evidence (`docs/qa/executions/RUN-NNNN/`); `mk-verify`: checks cross-artifact mapping and static consistency.
- `mk-implement`: changes and tests code; `mk-verify`: observes static evidence only.
- `mk-project-audit`, `mk-dependency-audit`, `mk-security-review`: specialized audits, not substituted by verification.

## Done criteria

- Scope, evidence inventory, and baseline are stated.
- Every in-scope requirement has a trace row or a documented reason why mapping is unavailable.
- Findings distinguish mismatch, missing evidence, and uncertainty.
- No authoritative artifact was altered.
- Report includes actionable follow-ups, limitations, and explicit verification status.
