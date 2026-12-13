---
name: mk-qa
description: >-
  Design and maintain software QA test plans, test scenarios, test cases, test data, requirement coverage, and regression impact analysis from specifications and designs. Use for new features, specification changes, bug fixes, test design reviews, updates to docs/qa/, or Japanese requests such as テスト設計をして, QAシナリオを作成して, テストケースを洗い出して. Never execute tests or generate test code.
---
# mk-qa

Design **tests, not test execution**. Produce and maintain reviewable Markdown QA artifacts under the project root `docs/qa/`. Follow project conventions and explicit user scope. Default to the user's language for generated QA documents.

## Hard boundaries

- Do not run applications, tests, builds, APIs, or test runners. Do not create executable test code or automation scripts.
- Do not modify source code, specifications, designs, or mk-master task files. Read them as needed.
- Never claim that a test passed, was run, or achieved code coverage. Coverage here means *requirements-to-test design coverage* only.
- Treat specifications as the primary source of intended behavior. Use designs to understand structure and source code only as optional supporting evidence. Flag contradictions; never silently adopt implementation behavior as the requirement.
- Never invent acceptance thresholds, security policies, expected behavior, or test results. Mark dependent cases `Needs clarification`.
- Do not insert filesystem-path links between QA artifacts and specifications/design documents. Use stable requirement IDs or QA-local reference IDs and short requirement descriptions instead.

## Select a mode

1. **New**: No existing `docs/qa/` design. Create an initial plan, coverage matrix, scenarios, and history files.
2. **Update**: Existing design plus identifiable feature/specification/design/bug-fix changes. Analyze impact, then update only affected items.
3. **Review**: Existing design but no reliable change baseline. Review completeness and improve only substantiated gaps. Do not guess changes.

Honor an explicitly requested mode. Inspect existing artifacts before writing; preserve case IDs, wording, and unrelated content.

## Inputs and evidence

1. User scope and project guidance (`AGENTS.md` if present).
2. Specifications, then designs; inspect relevant change logs.
3. Existing `docs/qa/` artifacts for update/review.
4. Available Git diffs/history to identify changes, without treating code changes as new specifications.
5. `docs/issues/<id>/verification.md` (`mk-fix` regression handoffs), `docs/qa/executions/RUN-NNNN/report.md` (`mk-tester` feedback on ambiguous or defective cases, read-only), and `docs/reverse/handoff/mk-qa.md` (observed-code draft input) when present.
6. Source code and existing test assets when useful to uncover risks or inconsistencies.

If materials are incomplete, proceed with supported cases and record missing decisions. Ask only for blocking decisions; otherwise write explicit open questions in the plan. Do not modify upstream documents.

## Workflow

1. Inventory relevant requirements, interfaces, states, input/output data, quality attributes, and existing QA IDs.
2. Identify quality risks, using impact, likelihood, exposure, and change scope; prioritize `High`, `Medium`, or `Low` with rationale.
3. Select test levels as applicable: unit, component, integration, system, E2E, nonfunctional. Avoid unnecessary duplication.
4. Choose techniques according to risk and behavior: equivalence classes, boundaries, decision tables, state transitions, pairwise, use cases, error guessing, risk-based testing. Document why.
5. Cover relevant positive, negative, boundary, concurrency, failure/recovery, data-integrity, authorization, and nonfunctional cases. Do not mechanically generate every category for every feature.
6. Create scenarios and human-executable cases with explicit preconditions, safe test data, steps, objectively observable expected results, and source requirement IDs. Never include real credentials or secrets.
7. Map requirements and important risks to cases. Record uncovered and blocked items; do not equate planned coverage with execution.
8. For changes, classify **Direct**, **Indirect**, **Regression**, and **Uncertain** impact. Add, modify, retire, or reuse cases accordingly. Keep unaffected cases untouched.
9. Self-review for coverage gaps, ambiguous outcomes, missing data, duplicates, inconsistent IDs, and stale mappings. Fix supported defects and document unresolved risks.
10. Save the Markdown deliverables and summarize added/changed/retired cases, open questions, and files updated.

For detailed document schemas and example case format, read [references/output-format.md](references/output-format.md). For update/impact rules and review checklist, read [references/change-and-review.md](references/change-and-review.md). When referencing outputs from other `mk-*` skills, consult [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides defaults).

## Output contract

All QA **design** artifacts belong under `docs/qa/` (unless the user explicitly requests another root). `docs/qa/executions/` is owned by `mk-tester` for execution reports and evidence—treat it as read-only and never conflate execution results with QA design states or planned coverage:

```text
docs/qa/
  README.md
  test-plan.md
  coverage.md
  scenarios/<feature-name>.md
  history/changes.md
  history/impact-analysis.md
```

- Keep feature filenames lowercase kebab-case; preserve existing filenames.
- Use `SC-<AREA>-NNN` for scenario IDs and `TC-<AREA>-NNN` for case IDs (when `<project-root>/.developer` sets `prefix=<PREFIX>`, prepend `<PREFIX>` directly before the numeric portion, e.g., `SC-<AREA>-<PREFIX>001`, `TC-<AREA>-<PREFIX>001`, `QA-REF-<PREFIX>001`, `QA-Q<PREFIX>001`; if multi-developer mode is enabled without `.developer`, ask for the prefix first—see `references/artifact-dictionary.md`). Never reuse retired IDs; retain IDs when the verification intent is unchanged.
- Prefer upstream requirement IDs. If absent, assign `QA-REF-NNN`, documenting the requirement heading/short description in `coverage.md`; never rewrite the upstream spec to add IDs.
- Use design states `Confirmed`, `Needs clarification`, `Retired` (or localized equivalents), never execution statuses.
- In `test-plan.md`, maintain `Questions / Confirmations` with `QA-QNNN` IDs, recommended options, and unresolved status. Do not silently resolve open decisions.
- `history/impact-analysis.md` records change evidence, impact classifications, and recommended work. `history/changes.md` records only changes actually made to QA artifacts.
- If a file has no substantive entries yet, create a minimal header and state that none are recorded; do not fabricate history.

## Handoffs

- Report specification/testability issues for mk-spec, design issues for mk-design, and candidate tasks for mk-master within `docs/qa/test-plan.md`. Never directly edit those other skills' files.
- Provide QA cases as input for live Web/API execution by `mk-tester` (`docs/qa/executions/RUN-NNNN/`) or persistent test automation by `mk-implement`, without performing execution or automation here.
- Consider available security review findings when designing security tests, without replacing a security audit.

## Completion checks

Before finishing, confirm all applicable deliverables exist, case IDs and references are unique and consistent, planned coverage is clearly qualified, changed cases match impact records, and no executable test or upstream source was modified. Explicitly report any limitation that prevents complete design.
