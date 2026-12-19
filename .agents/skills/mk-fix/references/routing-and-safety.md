# Routing, Approvals & Safety (`mk-fix`)

## Decision precedence (size alone never overrides spec/design impact)
1. Undefined/contested intended behavior → `mk-spec` first.
2. Clear behavior, architecture/design must change → `mk-design` before `mk-implement`.
3. Localized defect with valid spec & design → `mk-implement`.
4. Matches authoritative spec → `Not a bug` (propose `mk-spec` only if behavior change is desired).
5. Cause unconfirmed → continue investigation and state next discriminating check.

## Fix-mode approval & handoff gate
- "Fix it" initiates investigation + planning only—never approval of an unseen plan.
- Present proposed changes, impacts, risks, validation, and downstream skills; wait for explicit execution approval of **that reviewed plan**.
- On approval, record `State: Approved`, authorization evidence, and approved scope in `fix-plan.md` (`## Execution approval`) **before** delegating to `mk-implement` (which verifies it). Re-approve if new findings materially alter scope/risk.
- If automatic delegation is unavailable, write a self-contained handoff (skill, inputs, expected output, AC) and never claim it ran. Record post-fix results in `verification.md` via Review mode.

## Safe diagnostics
- Allowed: read-only inspection, log review, static analysis, non-destructive local repro/tests within project rules.
- Forbidden without explicit approval: destructive migrations, prod edits/restarts, deployments, credential changes, side-effecting external/paid APIs.
- Redact secrets/PII in logs and issue files. Label notes `Observed`, `Inferred`, or `Not checked`.

## State vocabulary
`New` → `Investigating` → `Root cause identified` (needs evidence) → `Fix planned` → `Handed off` (actually delivered/invoked) → `Verified` (real post-fix evidence) / `Closed` (downstream result or user confirmation).
Also: `Blocked` (missing evidence/approval), `Not a bug` (matches spec).
