# Ecosystem inspection guide

Commands below are candidates, not unconditional execution instructions. Check versions, help output, network behavior, lockfile effects and project-specific scripts before use. Obtain user approval before any network request.

## Node.js
- Inspect `package.json`, lockfiles, workspaces, `.npmrc` without exposing tokens, `engines`, CI runtime.
- `npm audit --json`, `npm outdated --json`; with pnpm use corresponding `pnpm audit` and `pnpm outdated` where supported. Yarn commands depend on installed major version and must be checked locally.
- `npm audit fix` can modify lockfiles and install packages: **fix mode only**, after consent. Never use force as an automatic workaround.
- Validate using scripts actually declared in package.json, avoiding untrusted lifecycle scripts unless authorized.

## Python
- Inspect `pyproject.toml`, `requirements*.txt`, `poetry.lock`, `uv.lock`, `Pipfile.lock`, Python runtime and index configuration without revealing credentials.
- `pip-audit` for known vulnerabilities when available; confirm supported input modes and installed version. Some modes contact vulnerability services and require prior approval.
- Determine versions with the project's actual tool (pip, uv, Poetry, Pipenv); do not mix tools or assume one lock format covers all dependencies.
- Verify environment resolution, Python constraints and tests before/after updates.

## Go
- Inspect `go.mod`, `go.sum`, `go.work`, module replace directives and Go version.
- `govulncheck ./...` when available; distinguish module-level affected versions from code-level reachability. Go commands may download modules or contact proxy/checksum services; ask first.
- Use `go list -m -u all` only when authorized for network access; validate `go test ./...` and other project checks.

## Rust
- Inspect `Cargo.toml`, `Cargo.lock`, workspaces, MSRV/rust-toolchain and feature flags.
- `cargo audit` when installed; advisory DB updates may use network. `cargo outdated` may be available but is not built into Cargo.
- Treat `cargo update` as modifying and use only in fix mode. Check major compatibility, features, MSRV and `cargo test`/`cargo clippy` as applicable.

## Docker and runtime
- Inspect Dockerfile base images, tags vs digests, compose references, Node/Python/Go/Rust toolchains and CI versions.
- Image vulnerability scanning requires a supported scanner and a clearly identified image/digest. Never pull or build images automatically in audit mode.
- Confirm runtime support/EOL and latest stable versions from official release/lifecycle sources only when authorized to browse.

## License checks
- Read local license metadata and LICENSE/NOTICE files; distinguish unknown, dual and transitive licenses.
- Use authoritative current terms for commercial editions, employee/seat limits, and license changes; request approval before visiting external sources.
- Without explicit company policy: report findings, but mark organization-specific acceptability undecided.
