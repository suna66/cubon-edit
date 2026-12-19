# Integration with mk-series
- mk-idea: turn promising ideas into Epic/Task candidates.
- mk-reverse: review `docs/reverse/handoff/mk-master.md` draft candidates and register only user-approved tasks.
- mk-spec: link requirements and unresolved questions; do not rewrite specifications.
- mk-design: link DES IDs, CHG IDs, design change history (`docs/design/history/`), and research reports (`docs/design/research/RES-*`); do not duplicate design decisions.
- mk-implement: use implementation reports, tests, and Git evidence to reassess tasks; do not treat an implementation report alone as automatic task completion.
- mk-qa: turn uncovered requirements, open QA questions, or regression test design follow-ups from `docs/qa/test-plan.md` into Task candidates; do not edit QA artifacts directly.
- mk-tester: turn `FAIL` / `BLOCKED` follow-ups from `docs/qa/executions/<run-id>/report.md` into Task candidates after user approval; do not edit execution records directly.
- mk-review: turn approved remediation items from `docs/review/REV-NNN.md` (`REV-F*`) into Task candidates without editing review reports.
- mk-verify: turn approved gap/consistency findings from `docs/verify/VER-NNN.md` (`VER-F*`) into Task candidates without editing verification reports.
- mk-integrate: turn approved cross-cutting consistency findings from `docs/integration/findings.md` (`INT-F*`) into Task candidates without editing the integration findings ledger.
- mk-fix: register investigation/fix follow-up Task candidates referencing `docs/issues/<issue-id>/` without duplicating technical root-cause logs; wait for user approval before adding AI-derived tasks.
- mk-project-audit, mk-dependency-audit, mk-security-review: propose follow-up tasks from findings (`PAUD-*`, `DAUD-*`, `SEC-*`).
Read existing outputs and suggest the relevant skill; do not require or pretend automatic cross-skill invocation. The backlog owns task status, spec owns requirements, design owns architecture, and Git owns implementation history.
