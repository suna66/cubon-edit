# AGENTS.md template (adapt, do not fill blindly)

The output `AGENTS.md` should be concise, repository-specific, and written in English unless requested otherwise. Only include substantiated commands and paths.

```markdown
# Project Agent Guide

## Project Overview
- Purpose: [1-2 concise sentences on the project's overall purpose; no feature lists, user flows, or specifications]
- Stack: [verified languages, frameworks, runtime, package manager]

## Repository Map
- `[stable/source-or-config/dir]`: [broad role, e.g., application source / tests / build config] (exclude specs, designs, QA, issues, audits, or other generated artifacts)

## Setup and Commands
- Install: `[command from project evidence]`
- Develop: `[command from project evidence]`
- Build: `[command from project evidence]`
- Lint/typecheck: `[command from project evidence]`
- Test: `[command from project evidence]`

## Implementation Rules
- [coding style, naming, formatting, type-safety, and error-handling conventions from tooling/evidence]
- [scope rule: keep changes focused on the request and follow existing project patterns]

## Testing Rules
- [when to add/update tests, test layout/framework conventions, and required checks]
- Do not weaken, skip, or delete meaningful assertions merely to force tests to pass.

## Completion and Safety Rules
- Run relevant build, lint/typecheck, and test checks before reporting completion; state exactly which commands ran, their outcomes, and any skipped checks.
- Clarify behavior-affecting ambiguities before implementing; do not silently invent requirements.
- [If multi-developer prefix mode is enabled: Maintain a gitignored `.developer` file (`prefix=<PREFIX>`, 2–6 uppercase alphanumeric chars) at the project root before allocating new `mk-*` sequence filenames or IDs; never commit `.developer` or write personal prefixes into `AGENTS.md`.]
- [Optional — if `mk-master` milestone reporting is enabled: After substantial milestones (design change, implementation, test execution, review/audit), append a concise `mk-master` handoff summary (IDs, artifact paths, proposed status/task updates) in chat and update `tasks/` only after explicit user approval.]
- [files or operations requiring extra care, e.g., generated files, migrations, deployments]
- Avoid unrelated refactors and never expose secrets or credentials.
```

## Selection guidelines
- Include only project overview/purpose/stack, stable code/config paths and commands, implementation/testing rules, and common completion/safety rules.
- **Never write application or system specifications** (feature descriptions, business logic, user flows, API endpoints, DB schemas, UI behavior, or functional requirements) into `AGENTS.md`.
- Include project-specific commands and paths, not placeholders. If a command is unknown, omit it and mention the gap in the user-facing summary.
- Add framework-specific coding/testing rules only when supported by repository evidence or user choices.
- Include database, deployment, or generated-code notes only as operational guardrails (e.g., "do not edit generated files" or "require approval before running migrations"), never as system specifications.
- Distinguish `AGENTS.md` (project overview, tech stack, commands, and agent rules) from `README.md` (human onboarding) and specification/design documents; never duplicate them or list volatile paths/filenames to generated artifacts in `AGENTS.md`.
- For an existing `AGENTS.md`, prefer surgical updates over replacement.

## Example question set (to be asked in Japanese)
1. Which package manager should be standard? A: Follow the repository lockfile (recommended) / B: Specify another.
2. May the agent execute database migrations? A: Prepare migrations but require human approval to execute (recommended) / B: Permit execution in development only.
3. If tests do not yet exist, what should the agent do? A: Add focused tests when making changes (recommended) / B: Propose a test strategy first.
4. Will multiple developers generate `mk-*` artifacts concurrently? A: Enable gitignored `.developer` prefix mode (`prefix=<PREFIX>`, format `<PREFIX>NNNN`) and create `.developer` now / B: Keep standard unprefixed sequential IDs.
5. Should agents append a `mk-master` handoff summary after major work milestones? A: Keep pull-based `mk-master` sync only (default, lower noise) / B: Opt in via `AGENTS.md` to append a short `mk-master` update proposal after milestones (still requires approval before editing `tasks/`).

When the user delegates a decision, including through Japanese expressions meaning "decide for me" or "leave it to you", choose defaults only within the delegated scope and explain the rationale in Japanese.
