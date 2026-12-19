---
name: mk-dependency-audit
description: >-
  Audit, plan, safely update, and verify dependencies (Node, Python, Go, Rust, Docker, runtimes) with OSV/NVD CVE, EOL, and license checks. Use for dependency security, upgrades, or OSS licenses (依存関係監査, 脆弱性チェック, ライセンス確認, ライブラリ更新).
---

# MK Dependency Audit

Inspect dependency security, currency, compatibility, and licensing; propose and (when authorized) apply safe updates. Converse and write `docs/audit/dependency-audit.md` in Japanese by default.

## Scope, paths & evidence

- Default root: current working directory (enumerate monorepo packages/workspaces; honor explicit overrides).
- Maintain one latest report at `docs/audit/dependency-audit.md`; save historical snapshots only when requested without overwriting existing history.
- Never claim checks, fixes, or verification ran if tools/files/network were unavailable. Separate confirmed facts, recommendations, uncertainty, and offline limits. Never assert `latest` or `safe` without verified evidence.
- Consult [references/artifact-dictionary.md](references/artifact-dictionary.md) only when inspecting outputs from other `mk-*` skills (`AGENTS.md` overrides defaults).

## Mandatory gates

1. **External network consent:** Ask BEFORE any outbound call (registries, OSV/NVD, package downloads, remote metadata, license pages), stating destination, purpose, and transmitted package metadata. Never send manifests, lockfiles, repo names, or secrets. If declined, work offline and label freshness limits.
2. **Major updates:** Require explicit package-specific user confirmation even after general "fix"/"upgrade"/"decide for me".
3. **License policy:** Request the organization's OSS policy as input; without it, report license facts/terms (including Enterprise/seat/version conditions) and mark acceptability `判定保留`. Never make legal determinations.
4. **Safety:** "Decide for me" delegates low-risk reversible choices only—never major upgrades, prod deployment, destructive actions, secret rotation, or Git commits/push/history rewrites.

## Modes

- **audit (default):** Read-only inspection + report writing if requested; never run modifying commands (`npm audit fix`, installs/updates, `cargo update`, `docker pull`).
- **plan:** Ranked remediation options, compatibility impact, validation steps, and rollback plan; no dependency changes.
- **fix:** Only on explicit modification request. Check Git tree, preserve unrelated edits, present scope/risks, obtain required approvals, apply minimal updates via the project's package manager, validate, and re-audit.
- **verify:** Recheck prior findings and report resolved, unresolved, new, and unverified items with stable IDs.

## Workflow

1. **Discover:** Inspect manifests/lockfiles (`package.json` + locks, `pyproject.toml`/`requirements*.txt` + Poetry/uv/Pipenv locks, `go.mod`/`go.sum`/`go.work`, `Cargo.toml`/`Cargo.lock`, `Dockerfile*`, compose, runtime files, CI). Detect real package manager and workspaces; prefer lockfile resolved versions over ranges (`unresolved` if missing). Exclude vendor/generated dirs; never auto-install scanners or run untrusted lifecycle scripts.
2. **Local & license checks:** Read [references/ecosystems.md](references/ecosystems.md) for detected ecosystems. Run available local read-only scanners; collect advisory ID, exact version, affected/fixed range, severity source, and timestamp. Score remediation priority (`P0`–`P3`) using severity + exploitability/reachability, exposure, direct/transitive, dev-only status, and fix availability (keep advisory severity separate). Check EOL/deprecation, Docker digests/CI alignment, and declared licenses.
3. **External OSV/NVD cross-check (when authorized):** Propose OSV.dev + NVD lookup on exact resolved versions; **request network consent first**. After approval, read [references/vulnerability-databases.md](references/vulnerability-databases.md) and execute paginated OSV batch + NVD CVE enrichment, deduplicating aliases and preserving conflicting scores/sources. If execution is blocked, mark `not executed` and provide reproducible commands.
4. **Report:** Read [references/report-template.md](references/report-template.md). Assign stable `DAUD-001` IDs (if `<project-root>/.developer` has valid `prefix=<PREFIX>` `[A-Z][A-Z0-9]{1,5}`, prepend `<PREFIX>` with no separator to newly minted IDs; if missing in multi-dev mode or malformed, confirm/use `mk-agents`; preserve existing `DAUD-`/legacy `AUDIT-` IDs). List executed, skipped, failed, offline/stale, and N/A checks; redact credentials and private URLs.
5. **Plan/Fix (if requested):** Detail manifest/lockfile/transitive/code/CI impacts, tests, and rollback. Confirm major upgrades, network calls, and risky lifecycle scripts. Apply minimal approved edits, run builds/typechecks/tests, re-audit under comparable conditions, and offer rollback on failure without discarding user edits.
