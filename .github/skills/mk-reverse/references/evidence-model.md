# Evidence model

Use stable identifiers such as `REV-FR-0001` (observed feature), `REV-DES-0001` (architecture), `REV-Q-0001` (question), `REV-CON-0001` (conflict). Do not recycle IDs on update.

Every material claim should contain:

- `ID`: stable reverse-analysis identifier.
- `Classification`: `Observed`, `Documented`, `Inferred`, `Unknown`, or `Conflict`.
- `Statement`: precise claim; never describe code behavior as normative requirements.
- `Evidence`: repository-relative path, symbol, line range where available, and baseline revision when known.
- `Confidence`: high/medium/low with justification.
- `Coverage`: investigated scope and remaining unknowns.
- `Questions`: related open question IDs, if any.

`Observed` means source behavior inferred by reading implementation, not a verified production result. `Documented` means an existing document says it, not that it is true. `Inferred` is a hypothesis. `Unknown` is unresolved. `Conflict` must show both competing sources.

Example:

```markdown
### REV-FR-0001: Administrator bypass
- Classification: Observed
- Statement: The implementation returns true for the admin role in this permission branch.
- Evidence: `src/auth/permission.ts`, `checkPermission`, lines 15-20 (revision if known)
- Confidence: high; direct branch inspection
- Coverage: other authorization paths not yet inspected
- Questions: REV-Q-0001 (is this intended?)
```

Line numbers may drift; preserve symbols and revision to make references robust. Do not invent evidence or confidence.
