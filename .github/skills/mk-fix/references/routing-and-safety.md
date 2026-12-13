# Routing, approvals, and safety

## Decision precedence

1. If intended behavior is undefined or contested, involve mk-spec before proposing a behavioral fix.
2. If intended behavior is clear but the architecture/design must change, involve mk-design before mk-implement.
3. If a localized implementation defect can be fixed without design/requirements change, route directly to mk-implement.
4. If behavior matches the specification, report `Not a bug`; request a new feature/requirement decision instead of changing code.
5. If cause is not established sufficiently for a safe fix, keep the issue in investigation and state the next discriminating check.

Size alone (Small/Medium/Large) never overrides specification/design impact.

## Mandatory Fix-mode approval gate

- A request to fix starts investigation and planning; it is not approval of an unseen plan.
- Present the specific proposed changes, expected impact, risk, validation strategy, and intended downstream skills.
- Wait for an explicit user instruction to execute **that reviewed plan** before modifying implementation through downstream skills.
- If new findings materially alter scope or risk, present a revised plan and seek approval again.
- If skill invocation is unavailable, write a self-contained handoff with the skill name, required inputs, expected output, and acceptance criteria. Do not claim delegation succeeded.

## Safe diagnostics

- Allowed: read-only file inspection, log review, static analysis, local non-destructive reproduction and tests when permitted by project guidance.
- Do not run destructive migrations, modify production data, deploy, restart production services, change credentials, or call paid/external APIs with side effects without explicit approval.
- Minimize log exposure; redact secrets and personal data. Never embed real passwords or tokens in issue files.
- Separate `Observed`, `Inferred`, and `Not checked` in diagnostic notes.

## State vocabulary

`New` -> `Investigating` -> `Root cause identified` -> `Fix planned` -> `Handed off` -> `Verified` / `Closed`.

- `Blocked`: missing evidence or approval.
- `Not a bug`: observed behavior agrees with authoritative specification.
- `Root cause identified`: require sufficient evidence; otherwise remain `Investigating`.
- `Handed off`: only after the handoff was actually delivered or the next skill was invoked, not just suggested.
- `Verified`: only after real post-fix verification evidence.
- `Closed`: only when completion is supported by downstream results or user confirmation.

## Review checklist

- Are expected and observed behaviors clearly distinguished?
- Is the root cause supported by evidence and falsifiable checks?
- Were alternatives, direct/indirect impacts, and regression risks considered?
- Is the smallest viable fix preferred without ignoring structural defects?
- Is the route to mk-spec, mk-design, mk-implement, and mk-qa justified?
- Is execution approval explicit, current, and specific to the reviewed plan?
- Are actually run checks separated from planned checks?
- Are prior issue records preserved and sensitive information redacted?
