# Issue record templates

Write documents in the user's language. Adapt headings to existing project conventions. Do not fill missing facts with guesses.

## investigation.md

```markdown
# BUG-001 Investigation

## Status
Investigating

## Reported symptoms
...

## Expected behavior and authority
- Requirement/design identifier or descriptive source (no filesystem-path link)

## Actual behavior and impact
...

## Environment and reproduction
- Platform/version/configuration:
- Reproduction steps:
- Frequency:
- Reproduced by agent: Yes / No / Not attempted

## Evidence
- Observations, log excerpts with secrets removed, static code observations, diff references

## Root cause hypotheses
| Hypothesis | Supporting evidence | Disconfirming evidence / next check | Status |
|---|---|---|---|

## Cause assessment
- Confidence: Confirmed / Probable / Unconfirmed / Not a bug
- Reasoning and limitations:

## Questions / confirmations
- [ ] Q1. ...

## Investigation history
- Date/time, action, actual observation, updated conclusion
```

## fix-plan.md

```markdown
# BUG-001 Fix plan

## Fix required?
Yes / No / Uncertain, with rationale

## Proposed minimal change
- Approach and why it is preferred
- Affected behavior and scope

## Alternatives and tradeoffs
...

## Impact analysis
- Direct:
- Indirect:
- Regression:
- Compatibility/data/security:
- Uncertain:

## Downstream skill route
- mk-spec: required/not required and why
- mk-design: required/not required and why
- mk-implement: required/not required and why
- mk-qa: regression-design handoff
- mk-tester: post-fix live Web/API re-execution handoff, if warranted
- mk-master: task candidate only, if needed

## Acceptance criteria
- Observable correction and regression criteria

## Execution approval
- State: Awaiting review / Approved / Not approved
- User authorization evidence: (only if explicitly provided after plan review)
- Approved scope:

## Handoff status
Not started / Prepared / Invoked / Completed / Blocked (with evidence)
```

## verification.md

```markdown
# BUG-001 Verification notes

## Diagnostics actually executed
| Check | Environment | Observed result | Evidence |
|---|---|---|---|

## Checks not performed
- What and why

## Post-fix verification plan
- Reproduce original failure and confirm specified behavior
- Check directly and indirectly affected features
- Consider data, security, performance, and rollback checks as relevant

## mk-qa handoff
- Reproduction conditions:
- Failure mode:
- Requirements and expected results:
- Regression test candidates:
- Open decisions:

## Remaining risks
...
```

Only label `Verified` when actual post-fix evidence exists. Never equate an approved plan or handoff with a completed fix.
