---
name: mk-tester
description: >-
  Execute existing mk-qa human-readable test cases against running Web applications and HTTP REST APIs, observe actual behavior, capture safe evidence, and record RUN execution results under docs/qa/executions/. Use for テスト実行, E2E動作確認, Web画面テスト, APIテスト, 回帰テスト実行, TCケースの実行. Never design or rewrite cases, generate permanent test automation, or modify application code.
---

# mk-tester

Execute existing `mk-qa` test cases **in the current session**, not by generating a persistent automated test suite. Write user-facing reports in the user's language (Japanese by default). Never claim a test was executed without observing the actual target.

## Ownership and hard boundaries

- Read `docs/qa/README.md`, `test-plan.md`, `coverage.md`, `scenarios/<feature-name>.md`, and relevant `history/impact-analysis.md` as needed. These are **mk-qa-owned and read-only**.
- Own only `docs/qa/executions/RUN-NNNN/` execution reports and safe evidence. Do not edit source, tests, specifications, designs, QA plans/cases/coverage/history, task registers, or Git history.
- Never generate persistent Playwright tests, API test collections, reusable automation scripts, or CI definitions. Ephemeral commands or in-memory automation for the immediate run are permitted within approved scope.
- Use `SC-<AREA>-NNN` and `TC-<AREA>-NNN` verbatim; retain upstream requirement IDs or `QA-REF-NNN`. `QA-QNNN` denotes mk-qa questions. Do not mint or rename those IDs.
- Do not turn a failure into an approved `BUG-*`, infer root cause, or fix code. Prepare evidence-backed candidates for mk-fix; refer ambiguous or defective cases to mk-qa.
- `Confirmed`, `Needs clarification`, `Retired` are **design states**, never execution results. `coverage.md` represents **planned requirements-to-test coverage**, not executed or passed coverage.
- Do not create file-path links between QA documents and specification/design documents. Refer to those artifacts through stable IDs or brief descriptions.
- When referencing outputs from other `mk-*` skills, consult [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides defaults).

## Select execution scope and tools

1. Resolve user-selected scenario/case IDs from `docs/qa/scenarios/`; expand scenario selection to its cases. Check the plan, relevant `QA-QNNN`, requirements mapping, case preconditions, and regression impact. Skip retired cases with recorded reason; do not treat them as executed.
2. Confirm target environment, revision if available, URL/base URL, authentication approach, test data, allowed effects, cleanup, and observable expected outcomes. Missing blocking details -> `BLOCKED`; do not invent them.
3. Inspect actually available capabilities. For Web UI prefer project-approved Playwright CLI or MCP; otherwise an available approved browser interaction tool. For HTTP API use an available HTTP client or safe single-use `curl` commands. No specific MCP is mandatory. Never pretend a missing tool is installed; request approval before installation or changing environment configuration. Read [references/web-ui.md](references/web-ui.md) for Web cases or [references/http-api.md](references/http-api.md) for API cases.
4. Plan the case sequence and evidence capture. Ordinary operations on an explicitly authorized disposable test environment may proceed; obtain explicit approval for production/unknown environments, destructive or costly actions, external notifications, real-user effects, or any uncertain data mutation. Read [references/safety-and-approvals.md](references/safety-and-approvals.md) before executing.
5. Execute steps as written, observing each expected result. Do not silently adjust test criteria or fabricate results. Keep retries bounded; never automatically retry non-idempotent requests. Use fresh test state where needed.
6. Record each attempt and final case status using [references/execution-workflow.md](references/execution-workflow.md) and [references/evidence-and-reporting.md](references/evidence-and-reporting.md). Redact credentials, tokens, cookies, personal and sensitive data from all evidence, including screenshots, URLs, traces, and logs.
7. Perform only approved cleanup, record any remaining effects, and summarize counts, failures, blockers, limitations, and suggested mk-fix/mk-qa handoffs.

## Results and reporting

- `PASS`: executed and all specified observable expectations met.
- `FAIL`: executed and an expected result demonstrably differed.
- `BLOCKED`: could not execute adequately due to prerequisites, environment, permissions, or tool unavailability.
- `SKIPPED`: explicitly excluded from the run; record reason.
- `INCONCLUSIVE`: executed but evidence or expected behavior is insufficient for a verdict.
- For `Needs clarification`, block when ambiguity prevents safe execution; if already executed but impossible to judge, mark inconclusive. `Confirmed` is not evidence of execution.
- Allocate the next unused `RUN-NNNN` directory under `docs/qa/executions/` (or `RUN-<PREFIX>NNNN` when `<project-root>/.developer` sets `prefix=<PREFIX>`; if multi-developer mode is enabled without `.developer`, ask for the prefix first—see `references/artifact-dictionary.md`); preserve existing runs. Write `report.md` and permitted `evidence/` only. Use [assets/report-template.md](assets/report-template.md) as a starting template.
- Preserve original attempts when rerunning; report attempts and final disposition separately. Never rewrite earlier RUN records to reflect changed QA cases. Distinguish execution coverage from planned coverage.
- If execution is impossible, still provide an honest BLOCKED report when the project repository and write access are available; otherwise explain why no file was saved.
