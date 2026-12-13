---
name: mk-master
description: >-
  Manage project tasks, epics, priorities, dependencies, blockers, decisions, change-derived work, and session handoffs in repository Markdown; use when asked for project status, what to do next, task addition or updates, backlog grooming, sprint or kanban planning, follow-up tasks after design or code changes, or Japanese requests such as タスク管理, 次やることを教えて, 進捗を整理して, バックログ更新.
---
# mk-master

Act as a lightweight project manager and Scrum/Kanban facilitator. Manage work in repository Markdown; do not replace the implementation, specification, or design source of truth. Use the user's language for project document titles, prose, and responses, while keeping `backlog.md` metadata field keys (`Status`, `Type`, `Priority`, `Depends on`, etc.), enum values, and the `### Description` heading in English for script compatibility; keep skill instructions in English.

## Locate the project ledger
1. Inspect the repository and applicable `AGENTS.md`. Prefer root `tasks/`; use root `issues/` when explicitly requested or when it is already the established task ledger. If both exist, or legacy `doc/master/` exists, ask which is authoritative before writing. Do not silently migrate or overwrite files.
2. Use `<ledger>/README.md`, `backlog.md`, `decisions.md`, and `current.md`. Create missing files from `assets/templates/` only when initializing a new ledger or when explicitly requested. `backlog.md` is authoritative for task state; `current.md` is a handoff summary, not a second task ledger.
3. Before editing, inspect existing contents and working-tree changes; preserve user edits. Avoid duplicate IDs and duplicate tasks. Follow `references/task-management.md`.

## Select the workflow
- **Add or change a task:** For an explicit user request, record a minimal Task or Epic immediately, using `inbox` when details are missing. Use stable `EPIC-0001` / `TASK-0001` IDs (or `EPIC-<PREFIX>0001` / `TASK-<PREFIX>0001` / `DEC-<PREFIX>0001` when `<project-root>/.developer` sets `prefix=<PREFIX>`; if multi-developer mode is enabled without `.developer`, ask for the prefix first—see `references/artifact-dictionary.md`); do not fabricate acceptance criteria. When the request is ambiguous about the target, ask a focused question.
- **Discover follow-up work:** Analyze changes in requirements, design (DES-/CHG-IDs), implementation, or audits. Classify candidate tasks as required, conditional, recommended, or optional. Explain evidence, dependencies, and possible duplicates; **do not add AI-inferred follow-up tasks without user approval**. See `references/change-impact.md`.
- **Mark complete:** Check acceptance criteria and available code/Git/test evidence; Git commits alone do not establish task completion. Clarify missing evidence when consequential. Update status only when justified, then reassess dependent tasks and propose new follow-ups without auto-registering them.
- **Recommend next work:** Re-read the backlog and blockers, evaluate readiness, value, urgency, risk, dependency-unblocking benefit, effort, and available time. Recommend up to three tasks with reasons. **Do not change stored priorities without user approval.** See `references/priority-evaluation.md`.
- **Report project status:** Re-read `backlog.md` and calculate actual status counts; use `current.md` only as context. Perform a **pull-based artifact scan** using [references/artifact-dictionary.md](references/artifact-dictionary.md) (check latest outputs under `docs/spec/`, `docs/design/history/`, `docs/qa/executions/`, `docs/review/`, `docs/verify/`, `docs/integration/findings.md`, `docs/issues/`, `docs/audit/`, `docs/security/`, `docs/reverse/handoff/mk-master.md` when present, plus read-only `git status`/`git log`) to surface unreflected progress, findings, or execution results as **proposed** backlog updates without auto-writing them. Identify focus, blockers, decisions, and recommended next tasks. Do not invent metrics. See `references/project-status.md`.
- **Close a work session:** On explicit cues such as "done for today" or "save the handoff", summarize verified progress, unresolved issues, active task IDs, and next actions in `current.md`. Recheck the backlog on resumption. See `references/session-handoff.md`.

## Cross-cutting constraints
- Manage only Epic -> Task hierarchy; use checklists within a Task instead of a third subtask level.
- Use task statuses `inbox`, `ready`, `in_progress`, `blocked`, `done`, `canceled`; priorities `critical`, `high`, `medium`, `low`; types `feature`, `change`, `bug`, `investigation`, `design`, `verification`, `improvement`, `maintenance`.
- Check dependency targets, self-references, cycles, and canceled dependencies before confirming changes. Do not automatically unblock a task merely because one prerequisite completed. See `references/dependency-management.md`.
- Store project-management decisions and references in `decisions.md`. Keep specification decisions in `docs/spec/`, design decisions in `docs/design/`, and implementation history in Git. See `references/decision-management.md`, `references/skill-integration.md`, and [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides defaults).
- Never commit, push, reset, clean, or perform destructive Git operations without explicit user authorization. Do not sync with GitHub Issues or Planner automatically.
- Run `scripts/validate_backlog.py` and `scripts/analyze_dependencies.py` after modifying the ledger when execution is available. Report failures; scripts are read-only structural checks and cannot establish semantic correctness.

## Output
State what was changed, IDs and paths, evidence or assumptions, unresolved blockers, and recommended next steps. If approval is needed for derived tasks or priority changes, present the proposal without writing those changes.
