# Evidence model (mk-devteam-lite)

Use simple local identifiers per `docs/reverse/` batch:

- `REV-01`, `REV-02`, ... — observed behavior, contract, or architecture finding
- `Q-01`, `Q-02`, ... — open question (whether observed behavior is intended, missing contract, etc.)
- `CON-01`, `CON-02`, ... — conflict between code, docs, or tests

Do not reuse retired IDs during `update` runs.

## Classifications

- **`Observed`**: Behavior directly read in source code (not a runtime-verified or approved requirement).
- **`Documented`**: Stated in an existing document or comment (not verified against code or runtime).
- **`Inferred`**: Hypothesis derived from partial evidence; requires confirmation.
- **`Unknown`**: Not determinable from inspected files.
- **`Conflict`**: Two sources disagree; record both sides without silently reconciling them.

## Minimal claim format

Record only what is needed to verify and promote the finding into `docs/design/`:

- **ID & Classification**: e.g., `REV-01` (`Observed`)
- **Statement**: Factual description of current behavior (never normative "must/should" unless quoting an existing doc).
- **Evidence**: Repo-relative path, symbol/function, line range (when available), and baseline revision if known.
- **Confidence**: `high` / `medium` / `low` with a short reason.
- **Questions / Notes**: Related `Q-*` / `CON-*` IDs or uninspected paths.

Example:

```markdown
- **REV-01** (`Observed`, confidence: high): Admin role bypasses permission checks and always returns `true`.
  - Evidence: `src/auth/permission.ts` (`checkPermission`, lines 15–20)
  - Questions: `Q-01` (is this bypass intended?)
```

Do not fabricate evidence, line numbers, or confidence. Line numbers may drift—always keep file paths and symbol names.

