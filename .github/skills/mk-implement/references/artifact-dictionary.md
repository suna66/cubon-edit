<!-- AUTO-GENERATED from docs/artifact-dictionary.md by tools/sync-artifact-dictionary/sync_artifact_dictionary.py.
     Do not edit this copy directly; edit docs/artifact-dictionary.md and re-run the sync script. -->

# MK Skills Artifact Dictionary

Canonical reference of default paths, entrypoints, stable IDs, state vocabularies, and cross-skill read rules across all 16 `mk-*` skills. Operational workflows live in each skill's `SKILL.md`; report inconsistencies rather than silently overriding either.

## Global Rules

1. **Project overrides win:** Target `AGENTS.md` or explicit user paths/conventions override defaults below.
2. **Artifact ownership:** Owned by artifact type/path, not parent dir. Never edit another skill's authoritative artifacts directly; propose an approved handoff to the owning skill.
3. **Loose coupling:** No filesystem-path links between `docs/spec/` and `docs/design/`, `docs/qa/`, or `docs/issues/`; reference by stable IDs or headings. Intra-design links are allowed; evidence paths are allowed in reverse, research, review, verify, audit, security, and test-execution reports.
4. **Absence ≠ error:** Inspect only task-relevant artifacts and disclose missing evidence honestly.
5. **QA vs execution vs test code:** `mk-qa` owns test design/planned coverage; `mk-tester` owns execution results/evidence; `mk-implement` owns persistent automated tests. Never conflate design states with execution outcomes.
6. **`.developer` prefix:** Optional `<project-root>/.developer` (Git-ignored; `prefix=<PREFIX>`, `[A-Z][A-Z0-9]{1,5}`, no PII/secrets).
   - When valid, prepend `<PREFIX>` (no separator) immediately before the numeric sequence on **newly minted** sequential IDs/filenames (e.g., `CHG-KOU0001`, `history/KOU0001-slug.md`, `DES-AUTH-KOU001`, `BUG-KOU001/`, `TASK-KOU0001`, `sessions/YYYY-MM-DD-KOU01.md`).
   - `mk-tester` uses `RUN-<PREFIX>-<YYYYMMDDhhmmss>` (UTC); default `<PREFIX>` to `LOCAL` only when `.developer` is absent in solo mode.
   - If `.developer` is missing while multi-dev mode is enabled (`AGENTS.md` or existing prefixed artifacts), pause ID allocation and ask/guide onboarding via `mk-agents` (read-only skills never write `.developer`/`.gitignore`). If `.developer` exists but is malformed, warn and ask—never silently fall back.
   - Never rename existing IDs/files or fixed/feature-named paths (`docs/spec/<feature>.md`, `docs/audit/project-audit.md`, etc.). External issue IDs take precedence over `BUG-*`.
7. **Pull-based `mk-master` sync:** Other skills never auto-edit `tasks/` or `issues/`; return IDs/paths and proposed next actions. `mk-master` pulls latest artifacts + read-only Git state and proposes backlog updates for approval. Projects may opt in via `AGENTS.md` to append a milestone handoff summary in chat.

## Artifact Registry (16 Skills)

| Skill | Default Output | Entrypoint | Stable IDs | Key States / Vocab | Cross-Skill Read Rule |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `mk-idea` | `ideas/<slug>/` | `README.md`, `handoff-to-mk-spec.md` | `IDEA-001`, `DEC-001` | `Seed`/`Exploring`/`Developing`/`Promising`/`Ready`/`Parked`/`Rejected` | Read-only brainstorming drafts, not finalized specs. |
| `mk-spec` | `docs/spec/<feature>.md` | `<feature>.md` | `FR-001`, `NFR-001`, `UC-001`, `AC-001`, `Q-001` | `Level 0–3`, `[確定]`/`[提案]`/`[未決定]` | Requirements SSOT. Read-only; no path links from Design/QA/Fix. |
| `mk-design` | `docs/design/`; `docs/design/research/RES-NNNN.md` | `README.md`, `history/*.md`; `research/RES-*.md` | `DES-AREA-001`, `CHG-0001`, `ADR-0001`, `RES-0001` | Research: `Facts`, `Inferences`, `Recommendations`, `Open questions` | Design SSOT. `research/` is non-authoritative (no auto design/ADR updates). Read `history/*.md` for `CHG-*` handoff. |
| `mk-implement` | Source & tests | Changed files, tests, Git log (`[CHG-NNNN]`) | Refs `CHG-*`, `DES-*`, `TC-*` | `passed`/`failed`/`not run` | Git is impl SSOT. Owns automated test code. Never mark unrun checks passed. |
| `mk-qa` | `docs/qa/` | `README.md`, `coverage.md`, `test-plan.md`, `scenarios/*.md` | `SC-AREA-001`, `TC-AREA-001`, `QA-REF-001`, `QA-Q001` | `Confirmed`/`Needs clarification`/`Retired`; coverage `Designed`/`Partial`/`Uncovered`/`Blocked` | Read-only test design; `mk-tester` executes without editing; `mk-implement` owns test code. |
| `mk-tester` | `docs/qa/executions/<run-id>/`; `.runner/<run-id>/` (ignored) | `report.md` (summary + failures only) | `RUN-<PREFIX>-<YYYYMMDDhhmmss>`; refs `SC-*`/`TC-*`/`QA-REF-*`/`QA-Q*` | `PASS`/`FAIL`/`BLOCKED`/`SKIPPED`/`INCONCLUSIVE` | Execution SSOT. Details local-only. Never edit QA design, source, or persistent tests. |
| `mk-review` | `docs/review/REV-NNN.md` | Latest `REV-NNN.md` | `REV-F001` | `Critical`/`High`/`Medium`/`Low`/`Info` | Read-only, immutable per run. Distinct from `mk-reverse` (`REV-FR-*`). |
| `mk-verify` | `docs/verify/VER-NNN.md` | Latest `VER-NNN.md` | `V-R001`, `VER-F001` | `Aligned (static)`/`Mismatch`/`Missing evidence`/`Ambiguous`/`Stale`/`Not applicable` | Read-only static check only (not runtime/test proof). |
| `mk-integrate` | `docs/integration/` | `findings.md`, latest `reports/INT-NNN.md` | `INT-01`–`INT-07`, `INT-F001` | `New`/`Existing`/`Resolved`/`Reopened`/`Accepted`/`Unverified` | Read-only cross-cutting finding register, not a task backlog. |
| `mk-fix` | `docs/issues/<id>/` | `investigation.md`, `fix-plan.md`, `verification.md` | `BUG-001` (or external ID) | `New`→`Investigating`→`Root cause identified`→`Fix planned`→`Handed off`→`Verified`/`Closed`; `Blocked`, `Not a bug` | Read-only; require `Execution approval` in `fix-plan.md` before downstream fixes. May consume `mk-tester` evidence. |
| `mk-reverse` | `docs/reverse/` | `README.md`, `inventory.md`, `handoff/mk-*.md`, `questions.md`, `conflicts.md` | `REV-FR-0001`, `REV-DES-0001`, `REV-Q-0001`, `REV-CON-0001` | `Observed`/`Documented`/`Inferred`/`Unknown`/`Conflict` | Read-only observed-code drafts + stack/dependency inventory; not authoritative specs/designs. |
| `mk-master` | `tasks/` (or `issues/`) | `backlog.md`, `current.md`, `decisions.md` | `EPIC-0001`, `TASK-0001`, `DEC-0001` | `inbox`/`ready`/`in_progress`/`blocked`/`done`/`canceled` | Read-only for other skills; `backlog.md` is task SSOT (`current.md` is handoff summary). |
| `mk-agents` | `AGENTS.md` | Root `AGENTS.md` (and nested) | — | — | Read-only; project conventions/commands override defaults. |
| `mk-project-audit` | `docs/audit/project-audit.md` | `project-audit.md` | `PAUD-001` (legacy `AUDIT-*`) | `未対応`/`提案済`/`修正済`/`再検証済`/`対応保留`; `確定`/`疑い`/`未検証` | Read-only; never expose raw secrets; current-files-only secret scan. |
| `mk-dependency-audit` | `docs/audit/dependency-audit.md` | `dependency-audit.md` | `DAUD-001` (legacy `AUDIT-*`) | `未対応`/`計画中`/`修正済`/`再検証済`/`判定保留` | Read-only; check OSV/NVD network consent and offline limits before citing. |
| `mk-security-review` | `docs/security/` | `security-review.md`, `threat-model.md`, `security-test-plan.md` | `SEC-001`, `ST-001` | `未対応`/`計画中`/`修正済`/`再検証済`/`対応保留`; `Confirmed`/`Suspected`/`Unverified`; `P0`–`P3` | Read-only static review only (never implies live cloud posture). |
