# QA Markdown output formats

Use these as minimum structures, adapting headings to the project's language and existing style. Do not invent values to fill fields.

## README.md
- Purpose, scope, artifact inventory, ID conventions, design-status meanings, open-question location.

## test-plan.md
- Objective, scope and exclusions, evidence/assumptions, test levels, selected techniques and rationale, quality risks with High/Medium/Low priorities, nonfunctional criteria and measurement conditions, design completion criteria.
- `Questions / Confirmations`: `QA-QNNN`, issue, why it blocks objective expectations, suggested options, status, affected cases.
- `Handoff candidates`: proposed `mk-spec` / `mk-design` / `mk-master` follow-ups, plus `mk-tester` (live Web/API execution) and `mk-implement` (persistent automated test code) inputs; no external file mutation.

## coverage.md

| Requirement ID | Requirement summary | Risk/angle | Case IDs | Design coverage | Gap / reason |
|---|---|---|---|---|---|
| FR-001 | Valid login | Positive authentication | TC-AUTH-001 | Designed | None |

Use `Designed`, `Partial`, `Uncovered`, or `Blocked`, not execution results. For requirements lacking IDs, create QA-REF-NNN and include original heading and a short unambiguous summary. Distinguish untested risk from missing designed coverage.

## scenarios/<feature-name>.md

```markdown
# Authentication QA scenarios

## SC-AUTH-001: Valid login flow
- Requirement: FR-001
- Purpose: Verify a valid user can sign in
- Level: Integration
- Priority: High
- Technique: Use-case testing (primary workflow)

### TC-AUTH-001: Sign in with valid credentials
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - A valid test user exists
  - The user is signed out
- Test data:
  - Email: valid@example.com (synthetic)
  - Password: a valid test-environment credential (never store the secret)
- Steps:
  1. Open the sign-in page.
  2. Enter the test account credentials.
  3. Submit the form.
- Expected results:
  1. Authentication succeeds.
  2. The user reaches the destination defined by the specification.
  3. An authenticated session is established.
- Notes: If the destination is not defined, mark Needs clarification and raise QA-QNNN.
```

For nonfunctional cases, specify workload, environment, measurement method, and acceptance threshold **only when sourced**. Otherwise mark blocked criteria and raise a question. Each test must have observable expected outcomes, concrete setup/data when known, and reproducible steps.

## history/impact-analysis.md
Each change entry: change ID, source/evidence, summary, Direct / Indirect / Regression / Uncertain effects, impacted IDs, proposed additions/updates/retirements, unknowns.

## history/changes.md
Each entry: change ID, reason, actually added/updated/retired IDs, concise changes, remaining risks. For new projects, record initial artifact creation without inventing prior changes.
