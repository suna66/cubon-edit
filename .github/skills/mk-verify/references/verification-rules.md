# Verification rules

## Evidence and traceability

Prefer stable requirement/acceptance IDs; otherwise assign report-local IDs such as `V-R001` and quote short identifying headings. Map each row to requirement, design/ADR, code, QA, task, and assessment. Do not create artificial relationships solely because terms are similar.

Use evidence strength: **Direct** (explicit IDs or demonstrable behavior in code), **Indirect** (strong contextual alignment), **Unverified** (no adequate evidence). Cite repository-relative paths and line numbers or document headings where possible.

## Status vocabulary

- **Aligned (static):** observed evidence is consistent across applicable artifacts; no runtime guarantee.
- **Mismatch:** directly conflicting claims or implementation behavior.
- **Missing evidence:** required relationship cannot be substantiated with available material.
- **Ambiguous:** source meaning or precedence unclear.
- **Stale:** artifact clearly refers to superseded behavior, with version evidence.
- **Not applicable:** dimension not needed for this requirement, with rationale.

Do not treat absence of a design document as a failure when the project's workflow does not require one. Never count unknown as pass. Report coverage as `mapped / applicable`, with unknowns shown separately; do not invent percentages when the denominator is unclear.

## Severity

Critical: immediate severe integrity/security risk established by evidence. High: significant required behavior contradicted or unverified before a consequential change. Medium: material inconsistency or missing acceptance coverage. Low: localized documentation drift or traceability cleanup. Confidence is independent of severity.

## Change-specific checks

Check whether modified requirements imply design, code, QA, and task updates; changed interfaces imply API consumers and regression scenarios; changed data structures imply migrations and compatibility; changed security assumptions imply security review. Propose, never execute, downstream work.
