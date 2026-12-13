---
name: mk-integrate
description: >-
  Audit project-wide consistency across code, architecture, design documents, terminology, and library choices. Use for periodic team-development integration audits, duplicate code and overlapping dependency detection, unused existing utilities, misplaced responsibilities, documentation drift, requests to run mk-integrate in incremental, full, or scope mode, or Japanese requests such as 統合監査をして, 重複コードや重複ライブラリを確認して, 設計とのズレを横断監査して. Track recurring findings and propose approved handoffs without fixing source artifacts.
---

# mk-integrate

Audit a collaboratively developed repository for **cross-cutting consistency**, not for merging branches. Detect structural drift, redundant solutions, and fragmented technical choices; report evidence-backed remediation candidates. Never optimize for uniformity at the expense of legitimate domain boundaries.

## Contract and authority

- Treat source code, tests, specifications, designs, ADRs, dependency manifests, and Git state as **read-only**. Write only audit reports and the findings ledger in `docs/integration/`.
- Do not run builds, tests, install dependencies, contact registries, change branches, merge PRs, commit, or deploy by default. Do not silently invoke other skills or make downstream edits.
- Respect approved architecture, ADRs, project rules, and explicit user direction. When authority is unclear or sources conflict, flag ambiguity rather than inventing a standard. The most-used library is not necessarily the approved one.
- Respect loose coupling between specification and design artifacts: do not add direct file-path links between them. Evidence paths may appear in audit reports.
- Avoid exposing secrets in outputs. Report a location with redacted values if necessary.

## Select mode and scope

1. Use the user-specified `full`, `incremental`, or `scope` mode. Default to `incremental`.
2. For `incremental`, find the previous report's recorded Git baseline and current revision; include staged, unstaged, and relevant untracked files when accessible. Inspect affected existing code, dependencies, and documents beyond the diff. Do not claim whole-repository coverage.
3. **First run or missing trustworthy baseline:** ask the user to confirm the baseline audit scope before scanning. Do not silently switch to full-repository mode. If the user has already explicitly selected `full` or a concrete `scope`, that is sufficient confirmation.
4. For `full`, inspect the entire agreed repository within practical bounds; declare partial coverage. For `scope`, inspect specified paths/features and the relevant cross-cutting dependencies.
5. Resolve include/exclude precedence: **explicit user instructions > project rules/configuration > default exclusions**. By default exclude `node_modules/`, generated/build outputs, caches, vendored third-party code, and binaries. Inspect generated artifacts only when relevant to hand-written contract mismatches. Record exclusions.
6. Read [references/audit-rubric.md](references/audit-rubric.md). For dependency/library issues, also read [references/library-audit.md](references/library-audit.md). For persistence, read [references/report-and-ledger.md](references/report-and-ledger.md). When referencing outputs from other `mk-*` skills, consult [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides defaults).

## Audit workflow

1. **Establish baseline:** inspect AGENTS.md, repository rules, approved specs/designs/ADRs, module layout, dependency manifests and lockfiles, source code, and existing `docs/integration/findings.md`. Distinguish approved choices from inferred usage patterns.
2. **Inventory seven categories:** duplicate logic (`INT-01`); design contradictions (`INT-02`); architectural boundaries and placement (`INT-03`); naming/terminology/style (`INT-04`); document location/duplication (`INT-05`); existing utilities and abstraction opportunities (`INT-06`); overlapping libraries and technical choices (`INT-07`).
3. **Trace real behavior and usage:** compare function semantics and call sites, dependency declarations against actual imports, library capabilities and usage, cross-module contracts, and document ownership. A name match or two packages in a manifest is only a candidate, not a confirmed defect.
4. **Assess alternatives:** explain legitimate reasons for duplication or parallel libraries, including environment, API compatibility, sync/async needs, ownership boundaries, migration cost, and coupling. Separate detection of similarity from recommendation to consolidate. Avoid speculative refactoring.
5. **Validate findings:** for each, provide evidence locations, compared entities, observed divergence, consequences, confidence, severity, exception possibilities, and minimal next steps. If insufficient evidence, label it an investigation candidate.
6. **Reconcile previous findings:** match by stable ID, root cause, and evidence identity; avoid re-registering the same issue. Preserve human-approved statuses. Use `New`, `Existing`, `Resolved`, `Reopened`, `Accepted`, and `Unverified` as specified in the ledger reference. Never mark a finding resolved merely because its files were not inspected.
7. **Write outputs:** create a new immutable `docs/integration/reports/INT-NNN.md` and update `docs/integration/findings.md` without discarding human notes. Never overwrite an existing report. If concurrent ledger edits or ambiguous ownership are detected, stop ledger mutation and present a proposed reconciliation.
8. **Recommend handoffs only:** use `mk-design` for architecture/library policy, `mk-implement` for approved code changes, `mk-spec` for authoritative requirements, `mk-qa` for test scenarios, `mk-fix` for bug investigation, `mk-master` for approved task creation, and `mk-dependency-audit` for vulnerability/license/upgrade work. Explicit approval is required before modifications outside this skill's reports.

## Library-specific guardrails

- Start with **direct dependencies** and actual imports/usages. Examine transitive dependencies only when relevant; never label a transitive package a deliberate alternative without evidence.
- Distinguish `approved`, `predominant in use`, `parallel use`, and `unknown rationale`. Do not infer an approval from frequency alone.
- Identify existing libraries or project utilities bypassed by ad hoc code, but do not assume library use is always superior.
- Do not perform CVE, license, version currency, or package upgrade audits; route these to `mk-dependency-audit`.
- Respect skill boundaries: `mk-review` handles localized diff/PR defect reviews; `mk-verify` traces requirements-to-artifact alignment; `mk-project-audit` checks repository hygiene, conventions, CI, and current-file secrets (and supports approved hygiene fixes); `mk-integrate` focuses on read-only, project-wide structural consistency, duplicate logic, and overlapping library/technical choices.
- Avoid network access and registry queries by default. Clearly disclose missing evidence when library semantics cannot be established locally.

## Reporting rules

- Report prose in the user's language; keep technical names and stable IDs unchanged.
- Use category IDs `INT-01` through `INT-07` separately from finding IDs `INT-FNNN`. Preserve IDs across reports; allocate the next unused ID for genuinely new findings. Before minting new report filenames (`INT-NNN.md`) or `INT-FNNN` IDs, check `<project-root>/.developer` per `references/artifact-dictionary.md`: when `prefix=<PREFIX>` is active, use `INT-<PREFIX>NNN.md` and `INT-F<PREFIX>NNN` (if multi-developer mode is enabled without `.developer`, ask for the prefix first).
- Severity: Critical / High / Medium / Low / Info; confidence: High / Medium / Low. A suspicious pattern alone does not justify a high-severity conclusion.
- The ledger is an **audit finding register**, not the task backlog. Do not change `tasks/` or `issues/`.
- `Accepted` requires recorded reason, scope, approving person or approval record, and reevaluation condition; record date when known. Never invent an approver or approval.
- If writing reports is unavailable, provide the report inline and explicitly state that no files were saved.

## Completion checklist

- Mode, scope, Git baseline, exclusions, and unexamined areas documented.
- Seven categories considered, with not-applicable categories identified.
- Library overlap grounded in actual use and approved policy when available.
- Each actionable finding includes evidence, impact, confidence, severity, and owning-skill recommendation.
- Previous findings reconciled without duplicate IDs or false resolution.
- No source, Git, dependency, or other authoritative artifact modified.
