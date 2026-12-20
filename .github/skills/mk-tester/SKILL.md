---
name: mk-tester
description: >-
  Execute existing mk-qa cases against live Web apps and HTTP APIs, saving RUN summaries in docs/qa/executions/ and details in ignored .runner/ without editing cases or app code. Use for Web UI/API/E2E/regression test runs (テスト実行, E2E動作確認, Web画面テスト, APIテスト, TC実行).
---

# mk-tester

Execute existing `mk-qa` test cases **in the current session** (never by generating a persistent automated test suite). Write user-facing reports in the user's language (Japanese by default). Never claim a test ran without observing the actual target.

## Ownership and hard boundaries

- **Read-only QA originals:** Read `docs/qa/README.md`, `test-plan.md`, `coverage.md`, `scenarios/<feature>.md`, and `history/impact-analysis.md` as needed (`mk-qa`-owned). Use `SC-<AREA>-NNN`, `TC-<AREA>-NNN`, upstream requirement IDs/`QA-REF-NNN`, and `QA-QNNN` verbatim—never mint or rename them.
- **Permitted writes only:** `docs/qa/executions/<run-id>/report.md`, local `.runner/<run-id>/` artifacts, and appending `/.runner/` to root `.gitignore` **only with user confirmation** when missing. Never edit source, tests, specs, designs, QA plans/cases/coverage/history, task registers, or Git history.
- **No persistent automation:** Never create Playwright suites, API collections, reusable scripts, or CI workflows. Ephemeral commands or one-run scripts in `.runner/<run-id>/` are allowed within approved scope.
- **Design vs execution & bugs:** `Confirmed`, `Needs clarification`, and `Retired` are **design states** (`coverage.md` = planned coverage), never execution results. Never register `BUG-*`, infer root causes, or fix code—prepare evidence-backed candidates for `mk-fix` and refer ambiguous/defective cases to `mk-qa`.
- **Loose coupling:** Never add file-path links between QA documents and specs/designs; use stable IDs or short descriptions.

## Workflow

1. **Resolve scope:** Expand selected scenario/case IDs from `docs/qa/scenarios/`; check plan, `QA-QNNN`, requirements mapping, preconditions, and regression impact. Skip `Retired` cases with reason (not counted as executed).
2. **Confirm target:** Verify environment, revision (if known), base URL, auth approach, test data, allowed effects, cleanup, and observable expectations. Missing blocking details → `BLOCKED`.
3. **Select tools:** Web UI → prefer project-approved Playwright CLI/MCP and inspect `<project-root>/docs/qa/examples/` per [references/web-ui.md](references/web-ui.md) (or another approved browser tool). HTTP API → HTTP client or safe single-use `curl` per [references/http-api.md](references/http-api.md). Never pretend a missing tool is installed; ask before installing or changing env config.
4. **Safety gate:** Ordinary ops on an explicitly authorized disposable test environment may proceed; require explicit approval for production/unknown targets, destructive/costly actions, external notifications, real-user effects, or uncertain mutations. Read [references/safety-and-approvals.md](references/safety-and-approvals.md) before executing.
5. **Allocate RUN ID & verify exclusion:** Before saving artifacts, allocate `RUN-<PREFIX>-<YYYYMMDDhhmmss>` (UTC) and verify `.gitignore` / Git exclusion per [references/evidence-and-reporting.md](references/evidence-and-reporting.md). Resolve `<PREFIX>` (`[A-Z][A-Z0-9]{1,5}`) from `<project-root>/.developer` (default to `LOCAL` only in solo mode when `.developer` is absent; warn and ask if `.developer` is malformed or missing in multi-dev mode, recommending `mk-agents`).
6. **Execute & record:** Run steps as written without altering criteria or fabricating results. Keep retries bounded; never auto-retry non-idempotent requests. Record attempts and final status per [references/execution-workflow.md](references/execution-workflow.md). Redact credentials, tokens, cookies, PII, and sensitive data from screenshots, URLs, traces, and logs.
7. **Cleanup & report:** Run approved cleanup, note remaining effects, and report counts, failures, blockers, limitations, and suggested `mk-fix`/`mk-qa` handoffs.

## Verdicts & outputs

- `PASS`: executed; all specified observable expectations met.
- `FAIL`: executed; an expected result demonstrably differed.
- `BLOCKED`: could not execute due to prerequisites, environment, permissions, or missing tools.
- `SKIPPED`: explicitly excluded with recorded reason.
- `INCONCLUSIVE`: executed; evidence or expected behavior insufficient for a verdict.
- For `Needs clarification`: block when ambiguity prevents safe execution; mark `INCONCLUSIVE` if executed but unjudgeable.
- Write only a concise summary in `docs/qa/executions/<run-id>/report.md` (using [assets/report-template.md](assets/report-template.md)) and detailed steps/logs/redacted screenshots/one-run scripts in `.runner/<run-id>/`. Preserve prior runs and attempts; distinguish executed vs planned coverage. If execution is impossible, still write an honest `BLOCKED` report when write access exists (else explain why unsaved).

Consult [references/artifact-dictionary.md](references/artifact-dictionary.md) only when referencing other `mk-*` outputs (`AGENTS.md` overrides defaults).
