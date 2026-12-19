---
name: mk-integrate
description: >-
  Audit project-wide consistency across code, architecture, designs, terminology, and overlapping libraries in incremental, full, or scope mode without modifying source. Use for team integration audits or duplicate code/library checks (統合監査, 重複コード・ライブラリ確認, 設計とのズレ横断監査).
---

# mk-integrate

Read-only, project-wide consistency auditor for collaborative repos. Detect structural drift, duplicate logic, and overlapping libraries; report evidence-backed remediation candidates without forcing uniformity across legitimate domain boundaries.

## Boundaries & authority

- **Read-only:** Never edit source, tests, specs, designs, ADRs, manifests, `tasks/`, `issues/`, or Git state; write only `docs/integration/reports/INT-NNN.md` and `docs/integration/findings.md`. No builds, tests, installs, registry/network calls, branch switches, merges, commits, or automatic skill invocations.
- **Authority:** Respect approved architecture, ADRs, project rules, and user direction. Flag conflicts rather than inventing standards; predominant usage does not imply approval.
- **Loose coupling & secrets:** Never add filesystem-path links between specs and designs (evidence paths are fine in reports). Redact any secrets.
- **Skill boundaries:** `mk-review` = localized diff/PR review; `mk-verify` = requirement-to-artifact traceability; `mk-project-audit` = repo hygiene/CI/current-file secrets; `mk-dependency-audit` = CVEs/licenses/upgrades; `mk-integrate` = project-wide structural drift, duplicate logic, and overlapping libraries.

## Mode & scope

1. Modes: `incremental` (default), `full`, or `scope`.
2. **`incremental`:** Compare from previous report's Git baseline to current revision (+ staged/unstaged/relevant untracked files), checking affected cross-cutting code/docs beyond the diff; never claim full-repo coverage.
3. **First run / missing baseline:** Ask user to confirm scope before scanning unless `full` or a concrete `scope` was already requested.
4. **Exclusions:** Precedence `explicit user > project config > defaults` (`node_modules/`, build/generated outputs, caches, vendor, binaries). Record exclusions and partial coverage.

Read [references/audit-rubric.md](references/audit-rubric.md) and [references/report-and-ledger.md](references/report-and-ledger.md). Read [references/library-audit.md](references/library-audit.md) when evaluating overlapping dependencies/libraries, and [references/artifact-dictionary.md](references/artifact-dictionary.md) only when inspecting other `mk-*` outputs (`AGENTS.md` overrides defaults).

## Workflow

1. **Baseline:** Inspect `AGENTS.md`, repo rules, approved specs/designs/ADRs, layout, manifests/lockfiles, source, and existing `docs/integration/findings.md`.
2. **Audit 7 categories (`INT-01`–`INT-07`):** duplicate logic (`INT-01`), design contradictions (`INT-02`), architecture/placement (`INT-03`), naming/terminology/style (`INT-04`), doc placement/duplication (`INT-05`), bypassed utilities/abstractions (`INT-06`), overlapping libraries/tech choices (`INT-07`). Note N/A categories.
3. **Verify real usage:** Check call sites, actual imports, semantics, and contracts—never confirm a defect from a name match or manifest entry alone. Start `INT-07` with **direct dependencies**; classify as `approved`, `predominant in use`, `parallel use`, or `unknown rationale` (inspect transitive deps only with evidence).
4. **Weigh trade-offs:** Document valid reasons for parallel code/libraries (env, API compat, sync/async, ownership, migration cost) before recommending consolidation; avoid speculative refactors.
5. **Reconcile ledger:** Match prior findings by ID/root cause/evidence; preserve human notes and statuses (`New`, `Existing`, `Resolved`, `Reopened`, `Accepted`, `Unverified`). Never mark `Resolved` merely because files were unexamined. `Accepted` requires recorded rationale, scope, approver/record, and reevaluation trigger (never invent approvals).
6. **Write outputs:** Create immutable `docs/integration/reports/INT-NNN.md` and update `docs/integration/findings.md` (if concurrent ledger edits or ambiguous ownership appear, pause mutation and propose reconciliation; if filesystem is unavailable, deliver inline and disclose).
7. **Propose handoffs only:** Recommend `mk-design`, `mk-implement`, `mk-spec`, `mk-qa`, `mk-fix`, `mk-master`, or `mk-dependency-audit`—require explicit approval before downstream changes.

## Reporting & IDs

- Prose in user's language; keep technical names and IDs ASCII.
- Category IDs `INT-01`–`INT-07`; finding IDs `INT-FNNN`. Allocate next unused ID for genuinely new findings (if `<project-root>/.developer` has valid `prefix=<PREFIX>` `[A-Z][A-Z0-9]{1,5}`, prepend `<PREFIX>` with no separator to new `INT-NNN.md` filenames and `INT-F*` IDs; if missing in multi-dev mode or malformed, confirm/use `mk-agents`; never rename existing IDs).
- Severity: `Critical`/`High`/`Medium`/`Low`/`Info`; Confidence: `High`/`Medium`/`Low`. Include evidence locations, compared entities, impact, exception cases, and owning-skill recommendation.
