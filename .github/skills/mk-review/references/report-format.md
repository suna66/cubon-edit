# Review report template

Use headings in the user's language. Adapt details to the review; omit empty sections except the findings section.

```markdown
# Review: REV-001

- Target: <files, branch, commit, PR, or design>
- Baseline: <base revision or not applicable>
- Date: <date>
- Scope: <included and excluded areas>
- Evidence: <sources examined>
- Verification: static review only; tests not run (unless explicitly approved and performed)

## Summary
<short assessment and counts by severity; no claim of full correctness>

## Findings
### [High] REV-F001: <specific issue>
- Location: `path/to/file.ts:42`
- Confidence: high
- Trigger: <preconditions>
- Evidence: <specific code behavior or design contradiction>
- Impact: <user/system consequence>
- Recommendation: <minimal actionable change>

## Questions and unconfirmed risks
- <missing context and how to validate>

## Recommended follow-up
- <owner skill, proposed action, approval required if mutation>

## Limitations
- <files, tests, or contexts not examined>
```

If there are no supported findings, explicitly say "No actionable findings identified in the reviewed scope" and retain scope/limitations. Do not claim the change is bug-free.

Use stable IDs within the report (`REV-F001`, etc.). Avoid embedding secrets, unnecessary code excerpts, personal data, or absolute local filesystem paths. If a location cannot be line-anchored, identify the design heading or file and explain the limitation.
