---
name: mk-dependency-audit
description: >-
  Audit, plan, safely fix, and verify software dependencies for Node.js, Python, Go, Rust, Docker, and runtime versions. Inspect manifests and lockfiles, cross-check exact package versions against OSV.dev and NVD CVE records, detect known vulnerabilities, outdated or deprecated packages, license conditions, and compatibility risks; write docs/audit/dependency-audit.md. Use when asked to check dependency security, package upgrades, OSS licenses, vulnerabilities, or Japanese requests such as 依存関係の監査をして, 脆弱性チェック, ライセンス確認, or ライブラリ更新.
---

# MK Dependency Audit

## Purpose
Inspect the current repository's dependency security, currency, compatibility and licensing, then propose and, when authorized, implement safe changes. Follow the approved policy below without silently expanding authorization.

## Language, paths and evidence
- Converse and write reports in Japanese by default. Keep these internal instructions in English.
- Default root is the current working directory; accept explicit path and scope overrides. For monorepos, enumerate each detected package/workspace.
- Report at `docs/audit/dependency-audit.md` (latest report in one file). Save historical snapshots only when needed or requested, and never overwrite existing historical records silently.
- If filesystem or required tools are unavailable, do not claim to have scanned, fixed or verified anything. Offer evidence-based partial results and label unverified checks.
- Distinguish confirmed facts from recommendations, uncertainty and information unavailable due to offline conditions.
- When referencing outputs from other `mk-*` skills, consult [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides defaults).

## Approved decisions (mandatory)
1. **External network access:** ask the user BEFORE any external communication, including registry, vulnerability DB, package download, remote metadata, license websites or cloud services. Explain destination/purpose and what project information may be transmitted. Approval for one bounded operation does not authorize unrelated transmissions. If declined, work offline and mark freshness limitations.
2. **Updates:** consider patch, minor and major versions. A major update requires explicit package-specific user confirmation on whether to proceed, even if the user generally says 'fix', 'upgrade', or 'decide for me'. Other updates must remain within the requested fix scope and avoid unexpected side effects.
3. **License policy:** request the organization's applicable OSS/license policy as explicit input. If absent, report license facts and risks but leave acceptability undecided. Do not make legal or contract determinations. Check Enterprise editions, seat/employee-count terms and version-dependent licensing when verifiable.
4. **Report history:** maintain one latest report by default; store historical snapshots only when needed.
5. **Safety:** 'decide for me' delegates low-risk reversible decisions only. Never treat it as approval for major upgrades, production deployment, destructive actions, secret rotation or Git history rewriting.

## Modes
- `audit` (default): read-only inspection of project artifacts and available local metadata; do not modify dependencies, lockfiles, configs or Git history. A report file may be written if requested or consistent with the audit request.
- `plan`: prepare ranked remediation options, proposed changes, expected compatibility impact, validation steps and rollback plan; do not modify project dependencies.
- `fix`: only when the user explicitly requests modification; inspect Git working tree and preserve unrelated edits, present scope and consequences, obtain required approvals, update selected packages and lockfiles, validate and re-audit.
- `verify`: recheck previous findings and report resolved, unresolved, new and unverified items with stable IDs.

## Workflow
### 1. Discover projects and tooling
- Inspect bounded manifests/lockfiles: `package.json`, npm/pnpm/Yarn locks, `pyproject.toml`, `requirements*.txt`, Poetry/uv/Pipenv locks, `go.mod`, `go.sum`, `go.work`, `Cargo.toml`, `Cargo.lock`, `Dockerfile*`, compose files, runtime version files and CI definitions.
- Detect the actual package manager and package/workspace boundaries. Prefer lockfile resolved versions over manifest ranges; never substitute a different package manager without agreement.
- Separate direct/transitive, development/production, and private/public dependencies where possible. Exclude generated/vendor directories unless necessary.
- Check local tool availability and command side effects. Do not automatically install scanners or execute lifecycle scripts.

### 2. Inspect security, updates, support and licensing
- Read [references/ecosystems.md](references/ecosystems.md) for ecosystem-specific commands and pitfalls.
- Prefer locally available supported vulnerability scanners; collect advisory ID, package/version, affected ranges, fixed versions, severity source, scan timestamp and evidence. Explain scanner limitations and potential false positives.
- Assess priority using severity PLUS exploitability/reachability evidence, deployment exposure, direct/transitive use, development-only status and availability of a fix. Never assert exploitability solely from a package match.
- Investigate stable updates, patch/minor/major classification, deprecation, runtime EOL/support, compatibility, Docker image base/digest and CI runtime alignment. Do not claim 'latest' without current registry/official evidence.
- Examine declared licenses, notices, license changes and terms; confirm Enterprise or employee-count restrictions from authoritative license terms where available. Without the supplied company policy, status is `判定保留`.

### 3. Prioritize and report
- Use [references/report-template.md](references/report-template.md). Give each new issue a stable `DAUD-001` identifier (prepending `<PREFIX>` directly before the numeric sequence when `<project-root>/.developer` sets `prefix=<PREFIX>`, e.g., `DAUD-<PREFIX>001`; ask for the prefix first if multi-developer mode is enabled without `.developer`—see `references/artifact-dictionary.md`, preserving any existing `DAUD-` or legacy `AUDIT-` IDs across runs), P0-P3 remediation priority, advisory severity separately, evidence, impact, options, status and confidence.
- Explicitly list checks executed, skipped, failed, offline/stale and not applicable. Zero findings is not proof of safety.
- Include version recommendations only when supported by verified package metadata; otherwise state a required lookup.

### 4. Plan and fix with consent
- For each change: identify the manifest/lockfile and transitive impacts, affected code and CI, expected API breakage, test strategy and rollback.
- Confirm major upgrades individually. Confirm any network access before executing commands that may contact registries or fetch metadata. Verify that package scripts or build hooks will not execute unexpectedly; ask if execution is risky.
- Do not run `npm audit fix`, package install/update, `cargo update`, Docker pulls, or similar modifying commands in audit/plan modes.
- In fix mode, make minimal approved edits with the project's package manager; do not rewrite unrelated dependencies. Do not change application source, CI or runtime versions beyond authorized scope. Do not commit, push, or run destructive Git operations without explicit user authorization.
- Run relevant type checks, builds, tests and follow-up scans when possible and safe; document exact commands, results and skipped checks. Re-audit with comparable conditions and update issue statuses. If a change fails, report the failure and offer rollback; do not silently discard user changes.

## External vulnerability database cross-check (mandatory when authorized)
- Read [references/vulnerability-databases.md](references/vulnerability-databases.md) before any external vulnerability lookup. This step augments, not replaces, ecosystem-native audits and the existing license/compatibility review.
- In every audit, identify exact resolved direct/transitive versions from lockfiles or trustworthy installed dependency metadata. If unavailable, report `unresolved` rather than treating declared ranges as installed versions.
- Propose querying OSV.dev for ecosystem-specific package/version matching and NVD for CVE enrichment; **request explicit network consent first** per Approved decision 1. Never transmit entire manifests, lockfiles, proprietary repository names or secrets; disclose the package identifiers/versions to be transmitted. Do not fetch data until consent is granted.
- After approval, query OSV by exact ecosystem/name/version or PURL (prefer batch for multiple packages), follow pagination, then retrieve full advisory records. For CVE IDs, retrieve NVD CVE API records, scores and references; use NVD CPE-based discovery only where vendor/product/version mapping is verified. Do not use keyword results alone as evidence that a package version is affected.
- Deduplicate OSV/GHSA/CVE aliases; preserve differing severities and sources, distinguish affected version matches from potential/unverified CPE matches, and check fixed version and exploitability/reachability separately. Report timestamps, source URLs, failures, partial coverage and offline limitations. An empty API response is not proof of no vulnerabilities.
- If authorized external calls cannot be executed in the environment, mark the cross-check `not executed` and give reproducible commands rather than fabricating findings. Never execute untrusted project scripts just to perform this lookup.

## Quality checks
- No network activity without prior explicit approval.
- No major upgrade without specific confirmation.
- No license acceptability claim without supplied policy.
- No unverified 'latest' or 'secure' assertions.
- No leaked credentials, private URLs or sensitive package metadata in reports.
- Latest report and stable DAUD IDs (or preserved legacy IDs) are maintained, with truthful before/after validation.
