# test-report

Template for a client-facing **Verification / Acceptance Test Summary Report**. Omit this `# test-report` header and instructional notes from the generated deliverable. Never fabricate test execution, coverage, or pass counts—cite only observed automated test results or `mk-tester` summaries. Localize headings to the configured document language.

---

# <System / Release Name> Test Summary Report

## Document Information
| Item | Value |
| --- | --- |
| Document Version | <vX.Y or Needs confirmation> |
| Test Date(s) | <YYYY-MM-DD or Needs confirmation> |
| Target Revision / Release | <tag / commit or Needs confirmation> |
| Target Environment | <disposable / staging / local, or Needs confirmation> |

## 1. Test Scope & Strategy
- **In Scope:** <features, `docs/design/` sections, and `docs/qa/` suites verified>
- **Out of Scope / Not Tested:** <explicit exclusions and limitations>
- **Verification Layers:** <e.g., Unit / Integration / E2E / Manual QA>

## 2. Summary of Results
| Category / Suite | Total | Passed | Failed | Blocked / Skipped | Notes |
| --- | --- | --- | --- | --- | --- |
| <suite or `docs/qa/<feature>.md`> | <N> | <N> | <N> | <N> | <evidence source or `Not run`> |

## 3. Acceptance & QA Case Traceability
| Case ID (`QA-*` / `AC-*`) | Description | Verdict | Evidence / Notes |
| --- | --- | --- | --- |
| <ID> | <concise test expectation> | `PASS` / `FAIL` / `BLOCKED` / `SKIPPED` / `Not run` | <redacted summary reference> |

## 4. Defects, Risks & Residual Items
| Severity | Summary | Status / Impact | Follow-up / Mitigation |
| --- | --- | --- | --- |
| <Critical/High/Medium/Low> | <issue summary> | <open/resolved> | <plan or `Needs confirmation`> |

## 5. Overall Assessment & Sign-off Notes
- **Readiness Summary:** <factual summary of observed results and remaining blockers>
- **Open / Confirmation Items:**
  - [ ] <unverified items, missing sign-off metadata, or environment caveats>
