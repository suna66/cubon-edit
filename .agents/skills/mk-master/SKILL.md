---
name: mk-master
description: >-
  Manage tasks, epics, priorities, dependencies, blockers, decisions, and handoffs in Markdown (tasks/). Use for project status, next actions, backlog grooming, planning, or change follow-up tasks (タスク管理, 次やることを教えて, 進捗整理, バックログ更新).
---
# mk-master

Lightweight PM / Scrum / Kanban facilitator managing work in repository Markdown without replacing code, spec, or design SSOT. Write user-facing titles/prose/responses in the user's language, keeping `backlog.md` field keys (`Status`, `Type`, `Priority`, `Depends on`, etc.), enum values, and `### Description` in English for script compatibility.

## Ledger setup & conventions

1. **Locate ledger:** Prefer root `tasks/`; use root `issues/` if requested or already established. If both exist or legacy `doc/master/` exists, ask which is authoritative before writing (never silently migrate/overwrite).
2. **Files:** `<ledger>/README.md`, `backlog.md`, `decisions.md`, and `current.md` (initialize missing files from `assets/templates/` only for new ledgers or explicit requests). `backlog.md` is task-state SSOT; `current.md` is a handoff summary, not a second backlog. Read existing files and worktree state before editing; preserve user edits and avoid duplicate IDs/tasks.
3. **Hierarchy & vocab:** Only `Epic -> Task` (use checklists inside Tasks for sub-items).
   - Status: `inbox` | `ready` | `in_progress` | `blocked` | `done` | `canceled`
   - Priority: `critical` | `high` | `medium` | `low`
   - Type: `feature` | `change` | `bug` | `investigation` | `design` | `verification` | `improvement` | `maintenance`
4. **IDs:** `EPIC-0001` / `TASK-0001` / `DEC-0001` (if `.developer` has valid `prefix=<PREFIX>` `[A-Z][A-Z0-9]{1,5}`, prepend `<PREFIX>` with no separator to new IDs; if missing in multi-dev mode or malformed, confirm/use `mk-agents`).

## Workflows

- **Add / change task:** On explicit user request, record a minimal Task/Epic immediately (`inbox` if details are missing; never fabricate AC). Ask a focused question if the target is ambiguous. ([references/task-management.md](references/task-management.md))
- **Discover follow-up work:** Analyze spec, design (`DES-`/`CHG-`), code, or audit changes; classify candidates (required/conditional/recommended/optional) with evidence, dependencies, and duplicate checks. **Never add AI-inferred follow-up tasks without user approval.** ([references/change-impact.md](references/change-impact.md))
- **Mark complete:** Verify AC plus code/Git/test evidence (commits alone do not prove completion). Update status only when justified; reassess dependents without auto-unblocking them just because one prerequisite finished or auto-registering follow-ups.
- **Recommend next work:** Re-read backlog/blockers and evaluate readiness, value, urgency, risk, unblocking impact, effort, and time. Recommend up to 3 tasks with rationale; **never change stored priorities without approval.** ([references/priority-evaluation.md](references/priority-evaluation.md))
- **Report project status:** Re-read `backlog.md` and compute real counts (`current.md` is context only). Run a **pull-based artifact scan** per [references/artifact-dictionary.md](references/artifact-dictionary.md) (check latest outputs across `docs/spec/`, `docs/design/history/`, `docs/design/research/`, `docs/qa/executions/`, `docs/review/`, `docs/verify/`, `docs/integration/findings.md`, `docs/issues/`, `docs/audit/`, `docs/security/`, `docs/reverse/handoff/mk-master.md` when present, plus read-only `git status`/`git log`) and present unreflected items as **proposed** updates without auto-writing them. ([references/project-status.md](references/project-status.md))
- **Close session:** On cues like "done for today" / "save handoff", summarize verified progress, open issues, active IDs, and next actions in `current.md`. ([references/session-handoff.md](references/session-handoff.md))

## Constraints & validation

- Check dependency targets, self-references, cycles, and canceled dependencies before saving ([references/dependency-management.md](references/dependency-management.md)).
- Store PM decisions in `decisions.md` (keep spec decisions in `docs/spec/`, design decisions in `docs/design/`, impl history in Git). See [references/decision-management.md](references/decision-management.md) and [references/skill-integration.md](references/skill-integration.md) (`AGENTS.md` overrides defaults).
- Never commit, push, reset, clean, run destructive Git ops, or auto-sync with GitHub Issues/Planner without explicit approval.
- After editing the ledger, run `scripts/validate_backlog.py` and `scripts/analyze_dependencies.py` when available and report failures (structural checks only, not semantic proof).

## Output

Report changes made, IDs/paths, evidence/assumptions, blockers, and next steps. Present approval-gated proposals (derived tasks, priority changes) without writing them.
