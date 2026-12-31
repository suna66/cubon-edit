# Pre-Project Research Checklist (`mk-research`)

Use this checklist to avoid blind spots during pre-project investigation and assumption discovery. Skip categories that clearly do not apply and note why.

## 1. Benchmarks & Comparable Precedents
- **Architecture & Delivery Patterns:** Monolith vs modular/microservices, serverless vs containers, managed SaaS vs custom build, BFF/mobile vs web.
- **Hidden Complexity Drivers:** Multi-tenancy, offline sync, real-time messaging, complex permissions/RBAC/ABAC, multi-currency/tax/invoicing, internationalization/timezones, legacy data migration/cleansing, high-volume batch processing.
- **Recurring Failure Modes in Similar Projects:** Underestimated external integration quirks, missing sandbox parity with production, late non-functional surprises (latency, peak concurrency, cold starts), unclear operational ownership after launch.

## 2. Legal, Regulatory, Compliance & Security
- **Privacy & Personal Data:**
  - Applicable regimes (e.g., Japan APPI / 個人情報保護法, GDPR, CCPA/CPRA, HIPAA).
  - Sensitive / special-category data handling, consent & withdrawal flows, data subject rights (export/deletion), cross-border data transfer rules, sub-processor / DPA requirements.
  - Data retention, anonymization, and log PII scrubbing obligations.
- **Domain / Industry Regulations:**
  - Payment/finance (PCI-DSS, 3DS, fund settlement / 資金決済法, invoice / インボイス制度, 電子帳簿保存法).
  - Healthcare/medical, telecom/SMS carrier regulations, consumer protection / 特定商取引法, accessibility standards (WCAG / JIS X 8341-3).
- **Security & Enterprise Governance:**
  - Authentication/SSO (SAML/OIDC, MFA), RBAC/audit log retention, vulnerability assessment / penetration test gates before launch, client security checklists (e.g., FISC, SOC2, ISO 27001).
  - OSS license compatibility (GPL/AGPL/SSPL vs MIT/Apache-2.0) and third-party API terms of service (scraping, caching, rate limits, AI training/data-retention clauses).

## 3. External Lead Times & Third-Party Bottlenecks
- **Account & Commercial Onboarding:** Cloud/enterprise account creation, billing/PO approval, NDA/MSA/DPA signing, SaaS enterprise plan provisioning.
- **External API & Platform Reviews:**
  - Mobile app store organization accounts (Apple Developer / D-U-N-S, Google Play organization verification) and initial app review / rejection cycles.
  - Payment service provider (PSP) merchant screening, KYC/eKYC providers, social login / OAuth app verification (Google sensitive scopes, Meta, LINE, Apple), SMS sender ID / short-code registration.
- **Infrastructure & Network Lead Times:**
  - Cloud service quota increases (SES production access, GPU/instance quotas, EIP/VPC limits).
  - Domain acquisition, DNS delegation, SSL/TLS certificates, static IP allowlisting, VPN / Direct Connect / PrivateLink setup with partner networks.
  - Security review / vulnerability scan scheduling (external vendor booking lead time).
- **Client / Internal Organizational Lead Times:**
  - Access to legacy systems, staging/sandbox environments, anonymized test datasets, brand/copy/legal text (ToS, Privacy Policy) delivery, UAT stakeholder availability, corporate release freeze periods.

## 4. Assumptions & Constraints Dimensions
Check whether the brief explicitly defines or silently assumes each dimension:
- **Scope & Quality Bar:** MVP vs full feature set, supported browsers/OS/devices, localization.
- **Scale & Non-Functional Targets:** Peak RPS/concurrent users, data volume growth (1–3 years), latency SLO, availability SLA, RPO/RTO, maintenance windows.
- **Technical & Legacy Constraints:** Mandatory languages/clouds/regions, existing IdP/DB/ERP integration limits, zero-downtime migration requirement.
- **Team & Delivery Constraints:** Confirmed headcount, skill gaps/ramp-up time, part-time allocations, single-point-of-failure specialists, external vendor boundaries.
- **Budget & Running Cost:** Initial build cap vs ongoing cloud/SaaS/API usage costs (e.g., per-seat, per-MAU, per-token, egress fees).
- **Operations & Handover:** Who handles L1/L2/L3 support, 24/7 vs business-hours on-call, monitoring/alerting ownership, deliverable documentation expectations.

## 5. Report Structure (`mk-research` Output Format)

Localize headings to match the output language:

1. **Executive Summary & Top Go/No-Go Risks:** 3–7 highest-impact findings affecting feasibility, schedule, or cost.
2. **Benchmark, Alternatives & Comparable Precedents:** Patterns, pitfalls, basis/confidence, and comparison matrix when comparing options (`Option | Compatibility | Maintainability | Cost / Performance | Security & Compliance | Migration & Lead-Time Risk`).
3. **Legal, Regulatory & Security Landscape:** Table (`Area | Requirement / Risk | Applicability | Impact | Status (Verified / Needs Expert Review) | Source`).
4. **External Lead Times & Critical Dependencies:** Table (`External Dependency | Owner | Typical / Verified Lead Time | Blocking Phase | Earliest Start Trigger | Mitigation`).
5. **Assumptions & Constraints Register:** Confirmed Constraints (with source) + Implicit/Unverified Assumptions table (`ID ASM-01 | Assumption | Risk if False | Validation Owner / Method`).
6. **Prioritized Pre-Kickoff Actions & Open Questions:** Ordered by urgency (highlighting long-lead items and inputs for `mk-plan` or requirements definition).
