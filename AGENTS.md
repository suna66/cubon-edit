# Project Agent Guide

## Project Overview
- **Purpose**: `cube-edit` — a browser-based 3D cube level editor designed for beginners.
- **Stack**: Web application built with `pnpm`, `Vite`, and `Three.js` (planned stack; application code and `package.json` have not been scaffolded yet).

## Repository Map
- Application source (`src/`), test directories, `package.json`, and `pnpm-lock.yaml` do not exist yet. Update this section once the project is scaffolded.
- `.agents/`: Installed agent workflow definitions; do not modify unless explicitly requested.

## Setup and Commands
- **Package Manager**: Use `pnpm` (do not use `npm` or `yarn`).
- **Install / Develop / Build / Lint / Typecheck / Test**: Not yet defined because `package.json` has not been created yet. Inspect `package.json` once scaffolded rather than assuming script names, and document verified commands here.

## Implementation Rules
- Read relevant source files, configuration, and tests before editing; follow established project patterns and conventions.
- Keep changes focused on the request; avoid unrelated refactors or unrequested dependencies.
- Keep business/domain logic cleanly separated from rendering and DOM code where practical so modules remain maintainable and testable.
- Do not modify generated files or lockfiles unless the task requires it and the reason is stated.

## Testing Rules
- Once a test suite is configured, add or update focused tests for new behavior and bug fixes.
- Run the narrowest relevant tests first, then broader checks (typecheck, lint, build) when feasible.
- Do not weaken, skip, or delete meaningful assertions merely to make tests pass.

## Completion and Safety Rules
- Before reporting completion, run relevant available checks and report explicitly which commands ran, their exact results, and which checks were skipped or unavailable. Never claim unrun checks as passed.
- Clarify behavior-affecting ambiguities before implementing; do not silently invent requirements or contradict confirmed project decisions.
- Do not scaffold the application, install packages, or run destructive commands unless explicitly requested.
- Never expose secrets, `.env` contents, tokens, or personal data.
