# Git integration

- Inspect `git status` and `git diff` before editing to identify pre-existing changes. Use `git log` and `git show` when needed to determine whether a CHG-ID was already implemented.
- Never run destructive reset/clean/checkout operations that discard work. Never rewrite user commits or stage unrelated changes.
- Commit **only** on explicit user request. Push and destructive operations require explicit authorization as well. Project conventions do not override this restriction.
- If asked to commit, include the relevant change ID in the message, e.g. `feat(auth): add two-factor authentication [CHG-0002]`.
- Git commits/PRs and test evidence are the implementation history. Do not create a duplicate progress or completion ledger.
- `docs/design/history/*.md` provides design change handoff context (not a completion ledger). If a legacy `pending.md` exists, do not infer unfinished work solely from its presence or update it as a completion flag.
