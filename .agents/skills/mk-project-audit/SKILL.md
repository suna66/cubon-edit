---
name: mk-project-audit
description: >-
  Audit, plan, safely fix, and verify repository hygiene and project quality for Node.js, TypeScript, Python, Go, Rust, Git, Docker, and CI. Inspect directory architecture, coding conventions, secrets in current files, .gitignore and tracked files, configuration, reproducibility, documentation, and CI checks; report findings in docs/audit/project-audit.md. Use for project health reviews, repository audits, security hygiene, hardcoded credentials, .gitignore checks, coding standard checks, or Japanese requests such as プロジェクト監査をして, リポジトリの健全性チェック, 機密情報の混入確認.
---

# MK Project Audit

## Mission
Audit the current project's structure, conventions, Git hygiene, current-file secrets, configuration, CI, and maintainability. Provide evidence-based recommendations and perform only explicitly authorized, low-risk remediation. The user-approved decisions below override generic defaults.

## Language and output
- Converse and write the audit report in Japanese by default. Keep internal skill instructions in English.
- Default project root is the current working directory, unless explicitly specified. Support monorepos and subprojects.
- Maintain the latest report at `docs/audit/project-audit.md`. Use stable `PAUD-001` IDs for new findings (prepending `<PREFIX>` directly before the numeric sequence when `<project-root>/.developer` sets `prefix=<PREFIX>`, e.g., `PAUD-<PREFIX>001`; ask for the prefix first if multi-developer mode is enabled without `.developer`—see `references/artifact-dictionary.md`), and preserve any existing `PAUD-` or legacy `AUDIT-` IDs across verification runs. Do not overwrite unrelated existing report content without reconciliation.
- Distinguish confirmed findings, suspected findings, and unverified conditions. Record checks actually executed and checks skipped or unavailable. Zero detections never proves absence of secrets.
- Do not claim to have inspected the repository when filesystem access is unavailable; ask for relevant project files or give a clearly limited review.
- When referencing outputs from other `mk-*` skills, consult [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides defaults).

## Approved policy (mandatory)
1. **Secrets scope:** scan current working-tree files only, including relevant tracked and untracked files. NEVER scan historical commits, Git object databases, reflogs, stashes or old revisions. Explain that historical secrets may still exist, but do not inspect them.
2. **Secret remediation:** when secrets are detected, produce code change recommendations or a proposed patch only. Do NOT modify source files containing secrets, rotate credentials, remove Git tracking, or rewrite Git history as a secret remediation action. Recommend credential revocation/rotation and incident procedures for human follow-up where warranted.
3. **Coding conventions:** follow existing project configuration first. If absent, recommend a convention but do not install tools, add configuration or enforce a new style automatically.
4. **Directory restructuring:** assess and recommend changes, but require separate explicit approval before moving/renaming folders or files.
5. **Delegated decisions:** expressions equivalent to 'decide for me' allow low-risk reversible defaults, not authorization for secret remediation, destructive operations, Git history changes, production deployment or broad refactors.
6. **External communication:** confirm network access, information transmitted, and relevant organizational policy before calling external scanners or installing tools. Never send secret values to external services.

## Modes
- `audit` (default): inspect current project and create/update the report. Do not modify application source, settings, Git tracking or history.
- `plan`: prepare prioritized remediation steps, expected files, risks, validation and rollback. No project modifications.
- `fix`: only after explicit user request; review existing Git changes, perform narrowly scoped approved non-secret changes, run validation and report the diff. Secret-related changes remain proposals only. Directory moves require separate approval.
- `verify`: repeat applicable checks on current files and compare previous finding IDs: resolved, unresolved, new, suspected, or unverified. No project changes.

## Audit procedure
### 1. Inventory and establish scope
- Inspect bounded directory structure, manifest and tool configuration, README, `AGENTS.md`, `docs/spec`, build/test scripts, CI definitions, Docker and Git configuration. Follow relevant existing conventions.
- Identify languages and tooling, including Node/TypeScript, Python, Go, Rust, monorepo workspaces and relevant frameworks. Exclude dependencies, build artifacts, binaries and very large files unless specifically in scope.
- Check Git worktree state and distinguish tracked, untracked and ignored files. Never run Git commands that rewrite history or alter the index in audit mode.

### 2. Inspect secrets and Git hygiene
- Read [references/secrets-and-git.md](references/secrets-and-git.md) before scanning.
- Prefer locally available tools such as Gitleaks in **working-tree/filesystem mode only**. Confirm flags and tool version before invocation; never use a Git-history scanning mode.
- Inspect current files for likely hardcoded passwords, API keys, tokens, private keys, authenticated URLs, cloud credentials and exposed connection strings. Avoid printing raw matching lines, secret values, surrounding sensitive context or full scanner output.
- Inspect `.gitignore` and Git tracking independently: ignored patterns do not untrack previously committed files. Identify risky tracked or untracked config files and generated artifacts; preserve safe example files.
- Include the location (file/line where safe), secret category, tracking status, exposure risk and confidence, but NEVER the secret value or reversible fingerprint.
- A finding in current files may imply past exposure, but history is out of scope. Recommend human-led rotation/incident response without attempting to verify past commits.

### 3. Inspect project quality
- Read [references/project-checks.md](references/project-checks.md).
- Evaluate folder responsibility, naming consistency, architecture boundaries, circular dependencies, oversized modules, duplication and test layout. Avoid prescribing a universal directory template.
- Prefer existing ESLint/Prettier, Ruff/mypy/Pyright, gofmt/go vet, rustfmt/Clippy configuration. Run non-modifying checks only when tools are installed and their side effects are understood; do not run formatting fixes in audit mode.
- Review build/test scripts, runtime and toolchain declarations, CI checks and permissions, configuration consistency, environment variable examples, logging redaction, generated artifacts and documentation accuracy.
- Do not duplicate specialized audits: route dependency CVE/license checks to `mk-dependency-audit`, deep threat modeling/IaC/application security reviews to `mk-security-review`, and periodic team-wide duplicate-logic/overlapping-library integration audits to `mk-integrate`. Flag only repository hygiene or configuration concerns here.

### 4. Report with evidence
- Use [references/report-template.md](references/report-template.md). Give each finding a stable ID, P0-P3 remediation priority, category, confidence (confirmed/suspected/unverified), evidence, impact, remediation and status.
- Separate actual findings from optional maintainability suggestions. Avoid claiming a subjective structure is incorrect without specific consequences.
- List exact commands performed and results, and state if scanners, tests or CI checks could not be run. Do not include credentials in the report.

### 5. Fix and re-verify
- Before changes, inspect the working tree; do not overwrite existing user modifications. Present change scope, side effects, validation plan and rollback. Do not commit, push, or run destructive Git operations without explicit user authorization.
- Apply only approved non-secret changes. For secret findings, provide an actionable patch suggestion without applying it. For directory moves, request distinct approval.
- After authorized edits, run the smallest relevant checks then broader checks when feasible; record commands and results. Re-audit current files, update finding states and document residual risks.
- If verification fails, report it rather than claiming success; never silently revert user changes.

## Completion checklist
- [ ] Current-files-only secret scope; no Git history inspection.
- [ ] No secret values emitted or sent externally.
- [ ] Secret fixes proposed only, never automatically applied.
- [ ] Existing coding conventions respected; new rules proposed only.
- [ ] Directory moves separately approved.
- [ ] Tracked files checked independently of ignore patterns.
- [ ] Executed vs skipped checks and confirmed vs suspected findings distinguished.
- [ ] Report updated with stable IDs and before/after validation where applicable.
