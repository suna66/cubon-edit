# Verification report format

```markdown
# Verification: VER-001

- Scope: <feature or requirement set>
- Baseline: <commit/working tree/unknown>
- Evidence inspected: <repository-relative files or sections>
- Method: static artifact verification; tests not run

## Summary
<alignment, gaps, unknowns; no blanket claim of correctness>

## Traceability matrix
| ID | Requirement / acceptance | Design / ADR | Implementation | QA | Task | Status | Evidence strength |
| --- | --- | --- | --- | --- | --- | --- | --- |
| V-R001 | ... | ... | ... | ... | ... | Missing evidence | Indirect |

## Findings
### [Medium] VER-F001: <specific gap>
- Status: Mismatch / Missing evidence / Ambiguous / Stale
- Evidence: `docs/spec/example.md` heading; `src/example.ts:25`
- Expected: ...
- Observed: ...
- Impact: ...
- Confidence: high / medium / low
- Recommended owner skill: mk-spec / mk-design / mk-qa / mk-tester / mk-implement / mk-master / mk-review / mk-fix
- Suggested action: ... (approval required before modifications)

## Unresolved questions
...

## Recommended handoffs
...

## Limitations
...
```

Do not invent path links between spec and design. Evidence locations belong in this report only. If no actionable issues are supported, say so explicitly while retaining unknowns and limitations.
