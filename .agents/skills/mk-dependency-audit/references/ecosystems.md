# Ecosystem Inspection Guide (`mk-dependency-audit`)

Candidate commands only—verify installed versions, flags, network behavior, and lockfile side effects first. Obtain user approval before any network call.

- **Node.js:** Inspect `package.json`, locks, workspaces, `.npmrc` (redact tokens), `engines`, CI runtime. Use `npm audit --json` / `npm outdated --json` (or matching `pnpm`/Yarn major-version commands). `npm audit fix` modifies lockfiles → **fix mode + consent only** (never `--force` automatically). Validate with declared `package.json` scripts without untrusted lifecycle hooks.
- **Python:** Inspect `pyproject.toml`, `requirements*.txt`, `poetry.lock`, `uv.lock`, `Pipfile.lock`, runtime, and index configs (redact creds). Use `pip-audit` when installed (note network modes need consent). Match the project's actual tool (pip/uv/Poetry/Pipenv); never mix lock formats.
- **Go:** Inspect `go.mod`, `go.sum`, `go.work`, `replace` directives, Go version. Use `govulncheck ./...` (distinguish module-level vs code-reachable); `go list -m -u all` and module proxy calls require network consent. Validate with `go test ./...`.
- **Rust:** Inspect `Cargo.toml`, `Cargo.lock`, workspaces, MSRV/`rust-toolchain`, features. Use `cargo audit` (DB update may use network) / `cargo outdated` if installed. `cargo update` is **fix mode only**; validate with `cargo test` / `cargo clippy`.
- **Docker & runtimes:** Inspect `Dockerfile*` base images (tags vs digests), compose files, toolchains, and CI versions. Require identified image/digest + supported scanner; never pull/build images in audit mode. Verify EOL/latest only with browsing consent.
- **Licenses:** Read local metadata and `LICENSE`/`NOTICE` (flag unknown, dual, transitive). Check authoritative terms for commercial/seat/version limits only with network consent. Without company policy, report facts and mark acceptability `判定保留`.
