# Project structure and quality review

## Project structure
- Identify module and directory responsibilities, domain boundaries, naming conventions, tests, generated files and shared utilities.
- Flag concrete maintainability issues: dependency cycles, unclear ownership, giant modules, or configuration drift. Cite examples and explain impact; route periodic team-wide duplicate-logic, naming-divergence, and overlapping-library audits to `mk-integrate`.
- Do not enforce a fixed `src/components` or feature-folder architecture on every project. Propose restructures, but obtain separate approval before moves.

## Coding standards by ecosystem
- Node/TypeScript: inspect package scripts, tsconfig, ESLint and Prettier settings. Use installed non-fixing lint/typecheck commands if safe. Never run `--fix` during audit.
- Python: inspect pyproject, Ruff, mypy/Pyright, pytest settings. Prefer configured check-only commands and avoid tools that modify files.
- Go: inspect go.mod, gofmt differences, go vet and existing lint config. Go commands may download modules; request network approval before execution.
- Rust: inspect Cargo.toml, rust-toolchain, rustfmt and Clippy. Prefer check-only flags; Cargo may fetch dependencies.
- All: if rules are absent, recommend a minimal convention and explain rationale; do not install or configure it automatically.

## Configuration, CI and docs
- Check runtime/toolchain declarations, environment samples, reproducible setup, Git ignore patterns, CI lint/test/type checks, least-privilege permissions, build artifacts, Docker and logging redaction.
- Compare README, AGENTS.md, installed agent rule files (`.github/copilot-instructions.md`, `.github/instructions/`, `.agents/rules/`, `.claude/rules/` when present), and docs/spec with actual paths/scripts and project linter/formatter configs. Report mismatches or conflicting rules, not unsupported guesses.
- Do not run deploys, migrations, installs, builds with unknown hooks, or network operations without appropriate approval.
- Leave dependency vulnerability, upgrade and OSS license reviews to mk-dependency-audit.
