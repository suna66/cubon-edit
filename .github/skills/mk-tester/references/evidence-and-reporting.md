# Evidence & Execution Report Contract (`mk-tester`)

## Run ID & storage
- Format: `RUN-<PREFIX>-<YYYYMMDDhhmmss>` (14-digit 24h UTC, e.g. `RUN-KOU-20261213054205`).
- `<PREFIX>` (`[A-Z][A-Z0-9]{1,5}`): use valid `.developer` prefix; if `.developer` is malformed, warn and ask (no silent fallback); if missing in multi-dev mode, ask and recommend `mk-agents`; if absent in solo mode, use `LOCAL`.
- Check both `docs/qa/executions/` and `.runner/` for collisions; reserve non-overwriting dirs (advance to next unused second on collision). Never overwrite, rename, or delete prior runs (including legacy sequential IDs).
- `docs/qa/executions/<run-id>/`: write **only** `report.md` (no raw logs, per-case files, screenshots, or scripts).
- `.runner/<run-id>/`: local-only detailed attempts, redacted screenshots/traces/logs, and one-run scripts (never permanent automation or wholesale copy of `docs/qa/examples/`). Configure tool outputs here before execution.
- **Git exclusion gate:** Require `/.runner/` in root `.gitignore` (ask user approval before appending; preserve existing rules). In Git repos, verify `git check-ignore` on target paths and confirm `git ls-files -- .runner/` is empty. If unconfirmed, tracked, or redirected outside project, do **not** save local artifacts or untrack files—record the limitation and proceed only if safe without local storage.

## Shared summary (`report.md`) & redaction
- Include: RUN ID, timestamps, target env, revision (if known), tools, scope/exclusions, `PASS`/`FAIL`/`BLOCKED`/`SKIPPED`/`INCONCLUSIVE` counts (executed vs selected denominator, distinct from planned coverage), and blockers/cleanup/evidence limits.
- Per failed case only: `TC-*` ID, concise expected vs observed diff, minimal repro/handoff context, and optional local evidence path (note retry failures separately without inflating final failure count; treat `.runner/` paths as unavailable to repo-only readers).
- Keep full step observations, attempts, and case references local in `.runner/<run-id>/`.
- Never store credentials, raw auth headers, cookies, PII, unredacted screenshots/traces, or oversized binaries. Reports are immutable historical records (use a new RUN for later sessions; cite case revision/expected result).
