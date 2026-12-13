# Change impact and self-review rules

## Update algorithm

1. Read existing QA files and the most reliable available change baseline (spec/design changelog, user-described change, or Git diff). If the baseline is missing, switch to review mode rather than guessing.
2. Determine which requirements and behaviors were added, modified, removed, or are uncertain. Separate intended spec changes from code-only changes.
3. Build an impact inventory:
   - Direct: changed behavior's own cases.
   - Indirect: shared state, data, interfaces, related features.
   - Regression: existing behavior potentially broken by the change.
   - Uncertain: insufficient evidence to judge impact.
4. Match inventory to existing case IDs. Reuse a case when verification intent remains; create a new ID when the intent is materially new. Retire obsolete cases with reason and preserve their historical IDs.
5. Update only affected scenario sections, coverage mappings, plan decisions, and both history documents. Do not reformat unrelated cases.
6. For feature additions, consider integration with existing features; for bug fixes, add or adapt a regression case; for deletions, document retirement; for nonfunctional changes, revisit conditions and thresholds.
7. Record changes actually performed separately from recommended or blocked changes.

## Self-review checklist

- Are all in-scope requirements and high-risk behaviors mapped to cases or explicitly flagged as gaps?
- Do positive, negative, boundaries, state transitions, concurrency, failure/recovery, and nonfunctional angles receive risk-appropriate consideration?
- Is the technique and test level appropriate, with a rationale?
- Are preconditions, test data, actions, and expected results specific enough for a human tester?
- Are all expected results supported by specifications, not inferred from current implementation?
- Are unknown acceptance criteria marked `Needs clarification` and linked to QA-QNNN?
- Are cases nonredundant, with stable unique IDs and no reuse of retired IDs?
- Do coverage and history agree with the scenarios and actual edits?
- Are credentials, private production data, and test execution outcomes absent?
- Are upstream documents unchanged and free of filesystem path links from QA artifacts?

A completed self-review means design documentation was reviewed, not that product quality or test execution has been verified.
