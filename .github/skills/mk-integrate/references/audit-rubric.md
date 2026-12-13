# Cross-project consistency rubric

## Categories

| ID | Inspect | Avoid false positives |
| --- | --- | --- |
| INT-01 | Same business logic implemented separately; copied or semantically equivalent functions | Similar syntax can represent distinct domain rules. |
| INT-02 | Contradictory design/ADR claims, API contracts, data models, auth assumptions | Verify applicable versions and scope. |
| INT-03 | Dependency direction, layering, file placement, responsibility ownership | Folder names alone are not proof. |
| INT-04 | Terminology, naming, formatting, documentation tone and granularity | Different bounded contexts may legitimately use different terms. |
| INT-05 | Duplicated canonical guidance, incorrect document location, fragmented source of truth | References and summaries are not necessarily duplicate authorities. |
| INT-06 | Existing shared utilities ignored; repeated infrastructure glue; excessive abstraction | Commonality must outweigh added coupling and migration cost. |
| INT-07 | Overlapping libraries, alternate technology stacks, ad hoc substitutes | Parallel libraries can be intentional and justified. |

## Evidence quality

For each candidate, inspect **both** sides and their call sites/consumers. Include repository-relative path and line/heading references, policy/ADR evidence when available, concrete consequences, and why the difference is not intentional. Use `Confirmed`, `Likely`, or `Needs investigation` as an evidence conclusion separate from severity.

## Severity

- Critical: credible immediate catastrophic integrity/security consequence.
- High: significant contradiction or structural drift with serious correctness, availability, or maintainability impact.
- Medium: material duplication, inconsistent contracts, or unjustified technology fragmentation with meaningful maintenance cost.
- Low: localized drift, terminology, or placement issue with limited impact.
- Info: observation or optional improvement.

Do not flag style preferences as high severity. When a specialized security issue appears, recommend `mk-security-review`; for package vulnerabilities/licenses use `mk-dependency-audit`.

## Coverage

Full means agreed repository scope, not proof every file was read. Incremental requires comparing changed artifacts with relevant existing ones. List skipped paths and confidence limits. Do not invent metrics or counts.
