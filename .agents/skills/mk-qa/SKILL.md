---
name: mk-qa
description: >-
  Design and maintain QA test plans, scenarios, cases, coverage, and regression impact in docs/qa/ without running tests or writing test code. Use for test design on new features, spec changes, or post-fix regression (テスト設計, QAシナリオ作成, テストケース洗い出し).
---
# mk-qa

Design reviewable Markdown QA artifacts under `docs/qa/` in the user's language. **Design tests only—never execute tests or write test code.**

## Hard boundaries

- Never run apps, tests, builds, APIs, or runners; never generate executable test code/scripts.
- Never edit source code, specs, designs, or `mk-master` tasks. Treat `docs/qa/executions/` (`mk-tester`) as read-only; never conflate design states/planned coverage with execution results.
- Specs are primary authority for intended behavior; designs provide structure; code is supporting evidence only. Flag contradictions instead of adopting code behavior as the spec.
- Never invent thresholds, security policies, expected outcomes, or test results—mark dependent cases `Needs clarification`.
- No filesystem-path links between `docs/qa/` and specs/designs; use stable requirement IDs or `QA-REF-NNN` + short descriptions.

## Modes & inputs

- **New:** No existing `docs/qa/` design → create plan, coverage, scenarios, history.
- **Update:** Existing design + identifiable spec/design/feature/bug-fix change → analyze impact and update only affected items.
- **Review:** Existing design without a reliable change baseline → audit completeness and fix only substantiated gaps.

Inspect: user scope, `AGENTS.md`, specs, designs/change logs, existing `docs/qa/`, Git diffs (not as new specs), `docs/issues/<id>/verification.md` (`mk-fix`), `docs/qa/executions/<run-id>/report.md` (`mk-tester` feedback, read-only), `docs/reverse/handoff/mk-qa.md` (draft), and source/tests as needed. Preserve existing IDs, wording, and unrelated content; record missing decisions as `QA-QNNN` open questions (ask only for blockers).

## Workflow

1. Inventory requirements, interfaces, states, I/O data, quality attributes, and existing QA IDs.
2. Identify and prioritize quality risks (`High`/`Medium`/`Low` with rationale).
3. Select test levels (unit/component/integration/system/E2E/nonfunctional) and justified techniques (equivalence, boundaries, decision tables, state transitions, pairwise, use cases, error guessing, risk-based).
4. Author scenarios and human-executable cases (positive, negative, boundary, concurrency, failure/recovery, data integrity, authz, nonfunctional as relevant) with preconditions, safe synthetic test data (never real credentials/secrets), steps, objectively observable expected results, and source requirement IDs.
5. Map requirements/risks in `coverage.md` (`Designed`/`Partial`/`Uncovered`/`Blocked` — planned coverage only).
6. For updates, classify `Direct`/`Indirect`/`Regression`/`Uncertain` impact in `history/impact-analysis.md`; add, update, retire, or reuse cases while leaving unaffected cases untouched; log actual QA edits in `history/changes.md`.
7. Self-review for gaps, ambiguous expected results, duplicates, ID/mapping consistency, and boundary compliance; save deliverables and report added/changed/retired cases, open questions, updated files, and limitations.

Read [references/output-format.md](references/output-format.md) for schemas/case examples, [references/change-and-review.md](references/change-and-review.md) for update/review rules, and [references/artifact-dictionary.md](references/artifact-dictionary.md) only when inspecting other `mk-*` outputs (`AGENTS.md` overrides defaults).

## Output contract & IDs

`docs/qa/`: `README.md`, `test-plan.md`, `coverage.md`, `scenarios/<kebab-feature>.md`, `history/changes.md`, `history/impact-analysis.md` (create minimal headers stating none recorded if empty; never fabricate history).

- IDs: `SC-<AREA>-NNN`, `TC-<AREA>-NNN`, `QA-REF-NNN` (when upstream lacks IDs; map in `coverage.md` without editing specs), `QA-QNNN` (open questions in `test-plan.md` with recommendations). If `<project-root>/.developer` has valid `prefix=<PREFIX>` (`[A-Z][A-Z0-9]{1,5}`), prepend `<PREFIX>` with no separator to newly minted IDs; if missing in multi-dev mode or malformed, confirm/use `mk-agents`; never reuse retired IDs.
- Design states: `Confirmed`, `Needs clarification`, `Retired` (never execution statuses).
- **Handoffs:** Record spec/design/task issues in `test-plan.md` for `mk-spec`/`mk-design`/`mk-master`. Cases feed `mk-tester` (live Web/API execution) or `mk-implement` (persistent test code).
