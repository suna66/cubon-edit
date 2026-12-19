# Japanese report structure

Create or update `docs/security/security-review.md`:
- Scope: provider, IaC framework, paths, mode, policy source, exclusions.
- Checks performed: exact command/tool and result; checks skipped with reasons; no cloud APIs or dynamic tests.
- Findings: stable `SEC-001` ID, safe file/line evidence, classification, confirmed/suspected/unverified confidence, severity, separate P0-P3 remediation priority, impact, recommended action, validation, state (`未対応` / `計画中` / `修正済` / `再検証済` / `対応保留`).
- Fixes: approved scope, code diff summary, verification results, residual risks, rollback.
- Questions: checklist of important unresolved decisions.

Create `docs/security/threat-model.md` with actors/assets, data flows, trust boundaries, STRIDE threats, controls and open questions.

Create `docs/security/security-test-plan.md` with `ST-001` IDs, related SEC/FR/AC, preconditions, negative test steps, expected results and explicit note that dynamic tests were NOT executed.

Write all generated reports in Japanese. Do not include secrets, sensitive plan/state contents, or unverified compliance claims.
