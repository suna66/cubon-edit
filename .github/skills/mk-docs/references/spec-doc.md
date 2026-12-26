# spec-doc

Template for a client-facing **Functional / Requirement Specification** deliverable. Omit this `# spec-doc` header and instructional notes from the generated deliverable. Localize headings to the configured document language.

---

# <System / Feature Name> Functional Specification

## Document Information
| Item | Value |
| --- | --- |
| Document Version | <vX.Y or Needs confirmation> |
| Date | <YYYY-MM-DD or Needs confirmation> |
| Target Revision / Release | <tag / commit or Needs confirmation> |
| Author / Reviewer | <Needs confirmation> |
| Target Audience | <e.g., Client stakeholders, product owner> |

## 1. Purpose & Scope
- **Background & Objective:** <why this system/feature exists>
- **In Scope:** <deliverable capabilities covered by this document>
- **Out of Scope:** <explicitly excluded features or responsibilities>

## 2. Users, Roles & Permissions
| Role | Description | Permitted Actions / Restrictions |
| --- | --- | --- |
| <role> | <description> | <permissions and boundaries> |

## 3. Functional Requirements
Group by feature or user journey. For each major function, state only verified behavior:
### 3.1 <Feature Name>
- **Overview:** <purpose and trigger>
- **Preconditions:** <required state / auth / inputs>
- **Main Flow:** <observable user/system behavior>
- **Validation, Boundary & Error Behavior:** <key constraints, limits, and user-visible error handling>
- **Acceptance Criteria:** <verifiable conditions derived from `docs/design/` AC>

## 4. Non-Functional Requirements & Constraints
- **Security & Privacy:** <confirmed auth, access control, data protection>
- **Performance / Availability / Retention:** <confirmed values only, or `Needs confirmation`>
- **Supported Environments:** <confirmed browsers, OS, runtimes, or `Needs confirmation`>

## 5. External Dependencies & Assumptions
- <external services, APIs, operational prerequisites, or `Needs confirmation`>

## 6. Glossary
| Term | Definition |
| --- | --- |
| <domain term> | <plain definition> |

## 7. Open / Confirmation Items
- [ ] <any unresolved question, missing metadata, or `docs/design/` vs code discrepancy>
