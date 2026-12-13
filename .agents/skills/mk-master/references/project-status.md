# Project status
Read the current authoritative backlog for every status query. Count actual TASK headings and statuses, not Epic headings or summary text. Report focus, in-progress work, blockers, open decisions, and up to three next-action suggestions. Use current.md for session context only and verify stale claims. Do not infer completion from commits or fabricate counts, deadlines, or percentages. If data is missing, say which data is unavailable.

## Pull-based artifact scan
To stay current without requiring other skills to edit `tasks/` or `issues/`, inspect available latest outputs per `references/artifact-dictionary.md` (only directories that exist in the project):
- `docs/spec/` (readiness level / open high-priority questions)
- `docs/design/history/` and `docs/design/research/` (recent `CHG-*` / `RES-*`)
- `docs/qa/test-plan.md` and `docs/qa/executions/RUN-*/report.md` (open `QA-Q*`, recent `FAIL`/`BLOCKED`)
- `docs/review/REV-*.md`, `docs/verify/VER-*.md`, `docs/integration/findings.md` (unresolved `REV-F*`, `VER-F*`, `INT-F*`)
- `docs/issues/*/fix-plan.md` & `verification.md` (pending approvals, open `BUG-*`)
- `docs/audit/` & `docs/security/` (`PAUD-*`, `DAUD-*`, `SEC-*`) and `docs/reverse/handoff/mk-master.md`
- Read-only `git status` / recent `git log` (for `[CHG-*]` or implementation evidence)

Compare these observations against `backlog.md` and list any unreflected items as **proposed status updates or candidate tasks** for user approval; never silently mutate `backlog.md`.
