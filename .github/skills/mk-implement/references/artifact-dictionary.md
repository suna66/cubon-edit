<!-- AUTO-GENERATED from docs/artifact-dictionary.md by tools/sync-artifact-dictionary/sync_artifact_dictionary.py.
     Do not edit this copy directly; edit docs/artifact-dictionary.md and re-run the sync script. -->

# MK Skills Artifact Dictionary

Canonical reference of default output paths, entrypoints, stable IDs,
key status vocabularies, and cross-skill reading rules across all
16 `mk-*` skills.

This dictionary defines shared artifact conventions.
Each skill's `SKILL.md` defines its operational workflow.
Report inconsistencies rather than silently overriding either.

## Global Precedence & Safety Rules

1. **Project overrides win:**
   If the target project's `AGENTS.md` or explicit user instructions
   define different paths or conventions (e.g., `issues/` instead of
   `tasks/`), follow those instead of the defaults below.

2. **Artifact-level ownership:**
   Ownership is defined by artifact type and path, not merely
   by the parent directory. Never modify another skill's
   authoritative artifacts directly. Recommend a handoff to
   the owning skill and obtain explicit user approval before
   downstream changes.

3. **Loose coupling (no spec↔design path links):**
   Do not insert direct filesystem-path links between specifications
   (`docs/spec/`) and designs (`docs/design/`), QA (`docs/qa/`),
   or bug records (`docs/issues/`).
   Reference requirements/designs by stable IDs or identifiable
   headings/titles. Links between design documents are allowed.
   Evidence paths are permitted in reverse analysis, research,
   review, verification, audit, security, and test execution reports
   when needed, without introducing prohibited cross-artifact links.

4. **Never assume absence is an error:**
   Not every project uses all 16 skills. Inspect only artifacts
   relevant to the current task and disclose missing or unavailable
   evidence honestly.

5. **Test design vs. execution:**
   `mk-qa` owns test design and planned coverage.
   `mk-tester` owns execution results and evidence.
   `mk-implement` owns persistent automated test code.
   Never confuse QA design states with execution outcomes,
   or planned coverage with executed coverage.

## Artifact Registry (16 Skills)

| Skill | Default Output | Entrypoint (Read First) | Stable IDs | Key States / Vocab | Cross-Skill Read Rule |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `mk-idea` | `ideas/<slug>/` | `README.md`, `handoff-to-mk-spec.md` | `IDEA-001`, `DEC-001` | `Seed`, `Exploring`, `Developing`, `Promising`, `Ready`, `Parked`, `Rejected` | Read-only; brainstorming notes/handoff drafts, not finalized requirements. |
| `mk-spec` | `docs/spec/<feature>.md` | Target `<feature>.md` | `FR-001`, `NFR-001`, `UC-001`, `AC-001`, `Q-001` | `Level 0–3`, `[確定]` / `[提案]` / `[未決定]` | Authoritative requirements SSOT. Read-only for other skills; no path links from Design/QA/Fix. |
| `mk-design` | `docs/design/`; research: `docs/design/research/RES-NNNN.md` | `README.md`, `history/*.md`; research: relevant `research/RES-NNNN.md` | `DES-AREA-001`, `CHG-0001`, `ADR-0001`, `RES-0001` | Research: `Facts`, `Inferences`, `Recommendations`, `Open questions` | Authoritative design SSOT. Research reports are non-authoritative evidence and recommendations. No automatic design/ADR updates. Read `history/*.md` for `CHG-NNNN` handoff. |
| `mk-implement` | Repository source & tests | Changed files, tests, Git log (`[CHG-NNNN]`) | References `CHG-NNNN`, `DES-*`, `TC-*` | Verification: `passed` / `failed` / `not run` | Git is the implementation history SSOT. Owns persistent automated test code. Never treat an unrun check as passed. |
| `mk-qa` | `docs/qa/` | `README.md`, `coverage.md`, `test-plan.md`, `scenarios/*.md` | `SC-AREA-001`, `TC-AREA-001`, `QA-REF-001`, `QA-Q001` | `Confirmed`, `Needs clarification`, `Retired`; coverage `Designed`/`Partial`/`Uncovered`/`Blocked` | Read-only; test design only. `mk-tester` executes existing cases without modifying them; `mk-implement` owns automated test code. |
| `mk-tester` | `docs/qa/executions/RUN-NNNN/` | `report.md`, `evidence/` (if present) | `RUN-0001`; references `SC-*`, `TC-*`, `QA-REF-*`, `QA-QNNN` | `PASS`, `FAIL`, `BLOCKED`, `SKIPPED`, `INCONCLUSIVE` | Execution results SSOT. Executes existing mk-qa cases against Web UI / HTTP APIs. No changes to test design, production code, or persistent test scripts. |
| `mk-review` | `docs/review/REV-NNN.md` | Latest `REV-NNN.md` | `REV-F001` (finding) | Severity: `Critical`/`High`/`Medium`/`Low`/`Info` | Read-only; immutable per run. Findings are distinct from `mk-reverse` (`REV-FR-*`). |
| `mk-verify` | `docs/verify/VER-NNN.md` | Latest `VER-NNN.md` | `V-R001` (trace row), `VER-F001` (finding) | `Aligned (static)`, `Mismatch`, `Missing evidence`, `Ambiguous`, `Stale`, `Not applicable` | Read-only; static consistency check only (not runtime/test proof). |
| `mk-integrate` | `docs/integration/` | `findings.md`, latest `reports/INT-NNN.md` | `INT-01`–`INT-07` (categories), `INT-F001` (findings) | `New`, `Existing`, `Resolved`, `Reopened`, `Accepted`, `Unverified` | Read-only; cross-cutting finding register, not a task backlog. |
| `mk-fix` | `docs/issues/<id>/` | `investigation.md`, `fix-plan.md`, `verification.md` | `BUG-001` (or existing issue ID) | `New`→`Investigating`→`Root cause identified`→`Fix planned`→`Handed off`→`Verified`/`Closed`; `Blocked`, `Not a bug` | Read-only; verify explicit `Execution approval` in `fix-plan.md` before downstream fixes. May consume mk-tester failure evidence. |
| `mk-reverse` | `docs/reverse/` | `README.md`, `handoff/mk-*.md`, `questions.md`, `conflicts.md` | `REV-FR-0001`, `REV-DES-0001`, `REV-Q-0001`, `REV-CON-0001` | `Observed`, `Documented`, `Inferred`, `Unknown`, `Conflict` | Read-only; observed-code drafts, including current technology stack and dependency inventory. Never treat as authoritative specs or designs. |
| `mk-master` | `tasks/` (or `issues/`) | `backlog.md`, `current.md`, `decisions.md` | `EPIC-0001`, `TASK-0001`, `DEC-0001` | `inbox`, `ready`, `in_progress`, `blocked`, `done`, `canceled` | Read-only for other skills; `backlog.md` is task status SSOT (`current.md` is handoff summary). |
| `mk-agents` | `AGENTS.md` | Project-root `AGENTS.md` (and nested if present) | — | — | Read-only; project conventions & commands override generic defaults. |
| `mk-project-audit` | `docs/audit/project-audit.md` | `project-audit.md` | `PAUD-001` (or legacy `AUDIT-*`) | `未対応`, `提案済`, `修正済`, `再検証済`, `対応保留`; confidence `確定`/`疑い`/`未検証` | Read-only; never expose raw secret values; current-files-only secret scope. |
| `mk-dependency-audit` | `docs/audit/dependency-audit.md` | `dependency-audit.md` | `DAUD-001` (or legacy `AUDIT-*`) | `未対応`, `計画中`, `修正済`, `再検証済`, `判定保留` | Read-only; check OSV/NVD external-access and offline limitations before citing. |
| `mk-security-review` | `docs/security/` | `security-review.md`, `threat-model.md`, `security-test-plan.md` | `SEC-001`, `ST-001` | Confidence: `Confirmed`/`Suspected`/`Unverified`; priority `P0`–`P3` | Read-only; local static review only (never implies live cloud posture). |
