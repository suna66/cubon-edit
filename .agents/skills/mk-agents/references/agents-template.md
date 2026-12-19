# AGENTS.md Template (adapt; omit irrelevant items)

Write concisely in English (unless Japanese requested), using only substantiated commands and paths—no placeholders, no specs, no volatile artifact paths.

```markdown
# Project Agent Guide

## Project Overview
- Purpose: [1–2 concise sentences; no feature lists, flows, or specs]
- Stack: [verified languages, frameworks, runtime, package manager]

## Repository Map
- `[stable/source-or-config/dir]`: [broad role] (exclude specs, designs, QA, issues, audits, generated artifacts)

## Setup and Commands
- Install / Develop / Build / Lint & Typecheck / Test: `[verified commands from repo]`

## Implementation Rules
- [style, naming, formatting, type-safety, error-handling rules from repo tooling/evidence]
- Keep changes focused on the request and follow existing patterns.

## Testing Rules
- [test layout, framework, and required checks]
- Never weaken, skip, or delete meaningful assertions to force tests to pass.

## Completion and Safety Rules
- Run relevant build, lint/typecheck, and test checks before claiming completion; report exact commands, outcomes, and skipped checks.
- Clarify behavior-affecting ambiguities before implementing; never silently invent requirements.
- [If multi-dev `.developer` mode is enabled: Maintain gitignored `<project-root>/.developer` (`prefix=<PREFIX>`, `[A-Z][A-Z0-9]{1,5}`) before allocating new `mk-*` sequence filenames/IDs; never commit `.developer` or write personal prefixes in `AGENTS.md`.]
- [Optional opt-in: After major milestones, append a concise `mk-master` handoff summary in chat and edit `tasks/` only after user approval.]
- [Sensitive files/ops: e.g., generated files, migrations, deployments]
- Avoid unrelated refactors and never expose secrets or credentials.
```

## Authoring notes
- Exclude all app/system specs (features, business logic, API/DB/UI specs, requirements) and volatile generated-artifact paths/links.
- Distinguish `AGENTS.md` (agent guardrails/commands) from `README.md` (human onboarding) and installed generic rule files; avoid duplicating them.
- For existing `AGENTS.md`, apply surgical edits; omit unknown commands and disclose gaps in the Japanese summary.

## Example clarification questions (ask in Japanese, max 5/round)
1. Package manager: A) Follow lockfile (recommended) / B) Other.
2. DB migrations: A) Prepare only; human executes (recommended) / B) Dev execution allowed.
3. Missing tests: A) Add focused tests with changes (recommended) / B) Propose strategy first.
4. Multi-developer `mk-*` artifacts: A) Enable gitignored `.developer` prefix (`<PREFIX>NNNN`) / B) Standard unprefixed IDs.
5. `mk-master` milestone summary in chat: A) Pull-based sync only (default) / B) Opt in via `AGENTS.md` (still requires approval before editing `tasks/`).
