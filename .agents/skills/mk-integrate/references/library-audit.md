# Library and technology consistency audit

## Local discovery

Inspect relevant ecosystem files and actual usage, including:

- JavaScript/TypeScript: `package.json`, npm/pnpm/yarn lockfiles, `import`, `require`, framework configuration.
- Python: `pyproject.toml`, `uv.lock`, `requirements*.txt`, imports.
- Rust: `Cargo.toml`, `Cargo.lock`, crate uses.
- Go: `go.mod`, `go.sum`, imports.
- Java: Maven/Gradle declarations and imports.
- .NET: `*.csproj`, `Directory.Packages.props`, `using` declarations.

Only inspect ecosystems actually present. Treat generated dependency metadata as supporting evidence, not proof of direct use.

## Evaluation sequence

1. Identify packages serving overlapping capabilities (e.g. `date-fns`/`dayjs`, `zod`/`yup`, `axios`/`ky`, `pino`/`winston`). Examples are candidates, never a fixed blacklist.
2. Locate real imports and call sites; compare the actual features used. Note separate packages, workspaces, targets, runtime versions, and sync/async requirements.
3. Locate accepted policy in ADRs/designs/project rules. If none, classify the predominant library as **predominant**, not **approved**.
4. Assess compatibility, migration effort, tests, bundle size where measured, and dependency/coupling impact; do not invent numbers.
5. Check for hand-written functionality duplicating existing libraries or project utilities. Determine whether special domain constraints justify it.
6. Present **keep both**, **consolidate**, and **defer pending evidence** as appropriate, with rationale and handoff.

## Findings example

`INT-F007` (`INT-07`, Medium, confidence Medium): both `date-fns` and `dayjs` are used for formatting in two feature modules. Cite each import and call site. If an approved ADR chooses `date-fns`, flag possible divergence; otherwise request rationale. Do not automatically replace either dependency. Recommend `mk-design` for the technology decision and `mk-implement` only after approval.

Do not use package registries, install dependencies, or assess CVEs/licenses by default. Route those to `mk-dependency-audit`.
