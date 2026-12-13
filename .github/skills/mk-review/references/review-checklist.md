# Review checklist and severity rubric

Use selectively based on the change. Do not turn every checklist item into a finding.

## Review lenses

- **Correctness:** control flow, boundary cases, nullability, state transitions, async ordering, concurrency, error propagation, data consistency, and public API contracts.
- **Security:** authorization, authentication boundaries, input handling, injection, secret exposure, sensitive logging, insecure defaults, and trust boundaries. Escalate broad threat analysis to `mk-security-review`.
- **Reliability:** retries, idempotency, timeout/cancellation, resource cleanup, transactionality, and failure recovery.
- **Performance:** algorithmic complexity, hot-path allocations, unbounded work, unnecessary I/O, queries, rendering, and memory retention.
- **Maintainability:** complexity, duplication, naming, responsibility boundaries, testability, and clarity. Prefer issues that have concrete maintenance cost.
- **Design:** compatibility with accepted design, interface boundaries, dependency direction, deployment assumptions, and migration implications.
- **Tests:** relevant coverage, regression risks, negative cases, and test reliability. Lack of a test is a finding only when a specific unverified risk warrants one.

## Severity

- **Critical:** credible immediate catastrophic impact, such as severe exploitable exposure or widespread destructive data loss; urgent blocking action.
- **High:** significant functional failure, exploitable vulnerability, or substantial data integrity/availability risk; generally block merge.
- **Medium:** meaningful bug or maintenance/reliability issue under plausible conditions; should address before or soon after merge.
- **Low:** minor defect or localized improvement with limited impact.
- **Info:** non-blocking observation or optional improvement; do not inflate finding counts.

State uncertainty explicitly. Never claim exploitability or severity solely from a suspicious pattern without relevant context.

## Evidence standard

For each issue, establish: changed or relevant location; trigger/precondition; concrete consequence; reason the current implementation causes it; proposed smallest correction; confidence (high/medium/low). If any core element is missing, record a question or follow-up instead of a definitive defect.

Do not flag pre-existing issues as newly introduced unless the request includes a broader review; if relevant, mark them as pre-existing.
