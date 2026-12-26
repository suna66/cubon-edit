# design-doc

Template for a client-facing **Basic / External System Design** deliverable. Omit this `# design-doc` header and instructional notes from the generated deliverable. Omit sections that do not apply (e.g., Screen Transitions for a backend-only API) with a brief note rather than inventing filler. Localize headings to the configured document language.

## Single-file vs Multi-file Layout

- **Small / single-feature scope:** Output one Markdown file using the full section structure below.
- **Medium / large scope (split for human readability):** Create a folder (e.g., `docs/deliverables/<system>-design/`) with an entry `README.md` (Document Information, scope summary, and linked table of contents) plus only the applicable split files:
  - **By concern (typical for system-wide basic/external design):**
    - `README.md` — Document Information, Reading Guide & Table of Contents
    - `01-architecture.md` — System Overview, Component Architecture, Tech Stack, Key Decisions
    - `02-screens-and-flows.md` — Screens, User Flows & State Transitions *(omit if no UI/stateful flow)*
    - `03-api.md` — External Interfaces, Endpoints, Auth/Validation & Error Contracts *(split further per domain if large)*
    - `04-database.md` — Data Model, Tables/Entities, Indexes & Migration/Retention Policy *(omit if stateless)*
    - `05-security-and-ops.md` — AuthN/AuthZ, Data Protection, Error/Logging Policy & Open Items
  - **By feature (typical when multiple independent functional modules dominate):**
    - `README.md` — Document Information, Shared Architecture & Links to Feature Specs
    - `01-common.md` — Shared Auth, Common Error Codes, Data/Infra Overview
    - `features/<feature>.md` — Per-feature screens/flows, APIs, data impact, and decisions
- Keep cross-file links relative (e.g., `[API Design](03-api.md)`) and include `## Open / Confirmation Items` in `README.md` (or linked per file) so reviewers never miss unresolved items.

---

# <System / Feature Name> System Design Document

## Document Information
| Item | Value |
| --- | --- |
| Document Version | <vX.Y or Needs confirmation> |
| Date | <YYYY-MM-DD or Needs confirmation> |
| Target Revision / Release | <tag / commit or Needs confirmation> |
| Author / Reviewer | <Needs confirmation> |

## 1. System Overview & Architecture
- **System Boundary & Responsibilities:** <high-level scope>
- **Component Structure & Data Flow:** <concise description; include a Mermaid diagram if helpful>
- **Technology Stack:** <verified languages, frameworks, data stores, and infrastructure>

## 2. Screen / State Transitions *(if applicable)*
- <key user-facing screens, states, and transitions; Mermaid state/flow diagram only if helpful>

## 3. External Interfaces / API Contracts *(if applicable)*
For each endpoint, webhook, CLI command, or batch interface:
| Interface | Method / Trigger | Auth / Role | Request / Input | Response / Output | Key Error Cases |
| --- | --- | --- | --- | --- | --- |
| <path or name> | <HTTP method / schedule> | <required role> | <key fields / validation> | <status / payload> | <4xx/5xx / retry behavior> |

## 4. Data Model & Storage Design *(if applicable)*
- **Entities / Tables:** <entity purpose, primary keys, key relations, retention/deletion policy>
- **Schema / Migration Notes:** <backward compatibility or migration constraints>

## 5. Authentication, Authorization & Security Design
- **Authentication:** <verified mechanism>
- **Authorization:** <role/object/tenant-level checks>
- **Data Protection:** <encryption in transit/at rest, secret handling—never actual secret values>

## 6. Error Handling, Logging & Observability
- **Error Policy:** <user-facing error contract, retry/idempotency rules>
- **Logging & Monitoring:** <verified audit/app logs, metrics, alerts, or `Needs confirmation`>

## 7. Key Design Decisions & Constraints
- <curated summary of consequential decisions and constraints from `docs/design/` `## Decisions` relevant to stakeholders>

## 8. Open / Confirmation Items
- [ ] <unresolved questions or `docs/design/` vs code discrepancies>
