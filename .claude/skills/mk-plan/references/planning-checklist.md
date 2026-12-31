# Estimation Audit & Planning Checklist (`mk-plan`)

Use this checklist to detect hidden effort/cost omissions, optimism bias, and schedule traps.

## 1. Frequently Omitted Effort Items
- **Upstream & Alignment:** Kickoff, stakeholder interviews, requirement clarification, specification/design reviews, PoC/spike for unproven tech, vendor/external API spec verification.
- **Foundation & Infrastructure:** Local dev setup, repository/CI/CD pipelines, IaC (CDK/Terraform) for dev/staging/prod, IAM/network/secret setup, monitoring/logging/alerting, backup/restore setup.
- **Cross-Cutting Engineering:** AuthN/AuthZ & permission edge cases, validation & error handling, audit logging, i18n/timezone/DST, pagination/rate limiting, accessibility, security hardening, performance tuning.
- **Testing & Stabilization:** Test planning/cases, test data/fixtures/seeding, integration & E2E testing, cross-browser/device QA, load/security testing, **bug-fix & retest cycles (stabilization sprint)**, client UAT support & defect triage.
- **Migration & Release:** Legacy data mapping/cleansing, migration scripts, dry-run rehearsals, cutover runbook, rollback rehearsal, DNS/SSL switchover, app store submission & rejection rework, post-release hypercare.
- **Management & Handover:** Technical reviews (PR/design), weekly status/risk management, change-request triage, deliverable documentation, operations handover/training.

## 2. Frequently Omitted Non-Labor Costs
- Cloud infrastructure across **all** environments (dev, staging, prod, load-test peaks, NAT gateways, log retention, egress).
- Third-party SaaS / API usage fees (auth, email/SMS, payment fees, maps, AI/LLM APIs, observability, CI minutes).
- External security / penetration testing, accessibility audits, legal review, load-testing tools, certificates, developer program accounts.
- Contingency budget for scope clarification or vendor delays.

## 3. Classic Optimism Biases to Flag
- **100% Utilization Fallacy:** Assuming 1 person = 5 full coding days/week (ignores meetings, PR reviews, onboarding, holidays, unplanned interruptions; realistic net focus is typically ~65–80%).
- **Effort = Calendar Duration:** Assuming 20 person-days with 4 engineers takes 5 days without accounting for task dependencies, review queues, or integration bottlenecks.
- **Happy-Path Sizing:** Estimating only normal UI/API coding while omitting error paths, permissions, migrations, and tests (often 40–100%+ of core coding effort).
- **Zero-Friction External Dependencies:** Assuming third-party APIs, sandboxes, client decisions, security reviews, and app store reviews happen immediately without rework.
- **First-Time Tech Discount:** Estimating an unfamiliar framework, cloud service, or legacy codebase at veteran speed with zero spike/learning buffer.
- **Single-Point Commitment:** Committing to a single optimistic number rather than a confidence range (`O / M / P`) when requirements are still fluid.
- **Shared Bottleneck Blindness:** Assigning the same architect, infra engineer, or client approver to parallel tracks on the critical path.

## 4. Buffer Sizing Heuristics (Make Explicit, Never Silent Padding)
- **Project Buffer:** Place at the end of the critical path (commonly 15–30% of critical-path duration depending on requirement clarity and technical novelty; higher for unproven integrations or strict regulatory reviews).
- **Feeding Buffers:** Place before merge points where high-uncertainty side tracks (e.g., external API integration, data migration, vendor deliverables) join the critical path.
- **Risk-Linked Contingency:** Size separately for discrete high-impact risks (e.g., app store rejection cycle +5–10 business days, legacy schema mismatch +1–2 weeks) with explicit trigger conditions rather than blending into baseline tasks.
- **Rule of Thumb:** State the rationale for every buffer percentage/duration so leadership sees *what risk it buys down* instead of cutting it arbitrarily.

## 5. Report Structure (`mk-plan` Output Format)

Include sections relevant to the request (localize headings to match the output language):

1. **Executive Verdict & Feasibility Summary:** Realistic vs proposed effort/cost/date gap, overall confidence, and top 3 schedule/budget threats.
2. **Estimate Audit: Missing Items & Optimism Bias:** Table (`Severity | Category (Omission / Optimism Bias / Cost Gap) | Finding & Evidence | Impact on Effort/Cost/Schedule | Recommended Adjustment`).
3. **WBS & Dependency Table:** Table (`ID | Phase / Deliverable | Role | Effort | Duration | Predecessors / External Wait | Exit Criteria`).
4. **Master Schedule, Milestones & Critical Path:** Milestone table (`M1`..`Mn` with target timing and Go/No-Go criteria), critical/near-critical path analysis, and optional concise Mermaid diagram.
5. **Buffer & Contingency Design:** Project Buffer, Feeding Buffers, and Risk-Linked Contingency with sizing rationale and trigger rules.
6. **Tradeoff Options & Open Confirmations:** Concrete scope/staffing/date tradeoffs if tight, plus assumptions and stakeholder decisions needed.
