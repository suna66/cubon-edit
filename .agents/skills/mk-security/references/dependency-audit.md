# Dependencies, Tooling, CI/CD & Vulnerability DB Verification (`mk-security`)

## 1. Ecosystem Inspection Guide
Verify installed tool versions, flags, network behavior, and lockfile side effects before running any command. Obtain explicit user approval before any network call; never run auto-fixing commands (`npm audit fix`, `cargo update`, etc.) in read-only audit mode.

- **Node.js:** Inspect `package.json`, `package-lock.json`/`pnpm-lock.yaml`/`yarn.lock`, workspaces, `.npmrc` (redact tokens), `engines`, and CI runtime. Candidate checks: `npm audit --omit=dev --json` / `pnpm audit --prod`. Never execute untrusted lifecycle scripts.
- **Python:** Inspect `pyproject.toml`, `requirements*.txt`, `uv.lock`, `poetry.lock`, `Pipfile.lock`, Python version, and index configs (redact credentials). Candidate check: `pip-audit` (when installed; note network mode requires consent).
- **Go:** Inspect `go.mod`, `go.sum`, `go.work`, `replace` directives, Go version. Candidate check: `govulncheck ./...` (distinguish module-level vs code-reachable); `go list -m -u all` and proxy calls require network consent.
- **Rust:** Inspect `Cargo.toml`, `Cargo.lock`, workspaces, `rust-toolchain`, features. Candidate check: `cargo audit` (DB refresh uses network—ask first).
- **Java / Ruby / PHP / .NET:** Inspect `pom.xml`/`build.gradle*`/lockfiles, `Gemfile.lock`, `composer.lock`, `*.csproj`/`packages.lock.json` for unpinned ranges, EOL frameworks, and missing locks.
- **Docker, Compose & Runtimes:** Inspect `Dockerfile*` base images (floating `:latest` tags vs pinned digests, EOL distros, running as `root`, secrets in `ARG`/`ENV` layers) and `docker-compose*` (`ports: ["5432:5432"]` binding to `0.0.0.0` instead of `127.0.0.1`, `privileged: true`, host network/PID sharing). Never pull or build images in audit mode.
- **CI/CD Workflows (`.github/workflows/` etc.):**
  - `pull_request_target` checking out untrusted PR code.
  - Shell injection via `${{ github.event.issue.title }}` / PR body / head ref inside `run:` blocks.
  - Missing minimal `permissions:` block (overly broad `GITHUB_TOKEN`), unpinned third-party actions (`@main`/`@v1` instead of commit SHA in high-risk repos), unsafe `curl | sh` installers.
- **Licenses (factual reporting):** Inspect local package metadata and `LICENSE`/`NOTICE` (flag unknown, dual, copyleft such as GPL/AGPL/SSPL, or commercial/seat-restricted licenses). Without explicit project license policy, report observed license facts and mark acceptability `Needs Policy Confirmation`.

## 2. Vulnerability DB Verification (OSV + NVD — Consent-Gated)
- **Explicit Consent & Privacy Gate:** Obtain user approval before calling `https://api.osv.dev` or `https://services.nvd.nist.gov`, disclosing that ecosystem, canonical package name, exact version, and CVE IDs leave the machine. Filter private/internal packages locally; never transmit repo contents, internal names, URLs, or credentials.
- **Exact-Version Inventory:** Extract resolved direct + transitive versions from lockfiles (handling workspaces, aliases, overrides, replacements). Mark unpinned ranges, floating Docker tags, unverified git/local refs, or missing lockfiles as **`unresolved`** (never `clean`).
- **OSV (Primary Lookup):** `POST https://api.osv.dev/v1/querybatch` with `{"queries":[{"package":{"ecosystem":"<eco>","name":"<pkg>"},"version":"<ver>"}]}`; follow positional `next_page_token` until exhausted (no silent truncation) and fetch full details via `GET https://api.osv.dev/v1/vulns/{id}` with bounded timeouts/backoff. Match exact canonical ecosystem/name/version (or valid PURL), never keyword similarity.
- **NVD (CVE Enrichment):** `GET https://services.nvd.nist.gov/rest/json/cves/2.0?cveIds=<CVE-ID>` for CVE aliases (if an API key is used, pass via `apiKey` header from env/secret store only). Handle 429/5xx with bounded retry/backoff; if NVD fails, retain OSV evidence and mark NVD unavailable.
- **Reconciliation & Honest Reporting:**
  - Deduplicate aliases (CVE / GHSA / OSV) while preserving all IDs and reference links.
  - Label `Confirmed` only on exact resolved version or verified product match; otherwise `Probable` / `Needs Verification`.
  - Keep CVSS/advisory severity separate from remediation priority (`P0`–`P3`: exploitability, exposure, direct vs transitive, reachability; unknown reachability ≠ `safe`).
  - Report resolved vs unresolved counts, queried vs skipped counts, DB access status/timestamp, and offline limits. Offline/denied lookups → `not checked` (never infer vulnerability-free from empty or skipped checks).
