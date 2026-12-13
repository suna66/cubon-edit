# Report and findings ledger

## Report: `docs/integration/reports/INT-NNN.md`

```markdown
# Integration Audit INT-001

- Date: ...
- Mode: full / incremental / scope
- Git baseline: <commit or explicitly unknown>
- Scope / exclusions: ...
- Sources examined: ...
- Execution: static local inspection; no tests or installs

## Executive summary
<counts by status/severity, key risks, limits>

## Technology usage overview
| Capability | Approved choice (if documented) | Observed alternatives | Evidence | Assessment |
| --- | --- | --- | --- | --- |

## Findings
### INT-F001 [Medium] Duplicate validation rules
- Category: INT-01 / INT-06
- State: New
- Evidence status: Confirmed / Likely / Needs investigation
- Confidence: Medium
- Evidence: `src/a.ts:20`, `src/b.ts:42`
- Comparison and impact: ...
- Legitimate exception / counterevidence: ...
- Options and tradeoffs: ...
- Recommended owner: mk-design / mk-implement
- Approval needed: yes, before any source changes

## Previous findings reconciliation
| Finding ID | Previous state | Current state | Evidence / reason |
| --- | --- | --- | --- |

## Gaps, exclusions, and unresolved questions
...

## Recommended handoffs
...
```

Use the next unused report number. Never overwrite a report. If numbering cannot be safely determined, choose a unique timestamp suffix and disclose it.

## Ledger: `docs/integration/findings.md`

Maintain one entry per distinct root-cause finding, with:

| Field | Purpose |
| --- | --- |
| ID | Stable `INT-FNNN` |
| Category | One or more of INT-01..INT-07 |
| Severity / confidence | Independent judgments |
| State | New / Existing / Resolved / Reopened / Accepted / Unverified |
| First detected / last checked | Actual dates only |
| Evidence | Repository-relative locations, relevant report IDs |
| Owner skill | Suggested specialist; not a task assignment |
| Acceptance details | Rationale, scope, approver or approval record, date if known, reevaluation trigger |

### Transition rules

- New -> Existing when still present on a later audit.
- New/Existing/Reopened -> Resolved only with positive evidence of removal or correction.
- Resolved -> Reopened when the same root cause reappears.
- Any active finding -> Accepted only with explicit approval evidence; do not infer consent from silence.
- Any finding -> Unverified when not sufficiently inspected; preserve prior confirmed disposition and record the current verification result separately if changing the canonical state would lose important history.
- Accepted findings are suppressed from repetitive actionable alerts while their approved scope and assumptions remain valid; reevaluate on material changes.

Do not reset IDs, remove human comments, or change approved decisions without authority. If concurrent edits conflict, provide a proposed ledger update rather than overwriting. Keep task management in `mk-master`.
