# Evidence and execution report contract

Output root: `docs/qa/executions/RUN-NNNN/` with `report.md` and optional `evidence/`.

Required report fields:
- Run ID, start/end time, agent, environment and target, source revision if known, browser/client tool details, permissions/scope.
- Source scenario/case IDs and requirement IDs or QA-REF references; original QA design state and relevant QA-Q questions.
- Each case's steps, expected and actual result, status, evidence pointer, attempts, and failure/block reason.
- Summary counts by all five statuses; executed-case count and denominator clearly defined; do not call planned coverage an execution success rate.
- Cleanup performed/not performed, remaining effects, missing evidence, limitations, and proposed handoffs.

Never store credentials, raw auth headers, cookies, customer data, unredacted screenshots/traces, or unnecessarily large binary files. Follow project evidence retention and Git ignore policies. If evidence cannot be safely stored, note the limitation instead of inventing evidence.

Reports are immutable historical records in principle: use a new RUN for later sessions, and preserve all attempts within a session. Reference the case source revision or recorded expected result so later case changes do not rewrite history.
