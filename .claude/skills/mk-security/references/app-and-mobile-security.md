# Application, Transport, Mobile, STRIDE & Working-Tree Secret Security (`mk-security`)

## 1. Web & API Implementation / Transport Security (OWASP ASVS / API Top 10)
- **Authentication & Sessions:**
  - Weak password hashing (MD5/SHA-1/unsalted SHA-256 instead of Argon2/scrypt/bcrypt).
  - Hardcoded JWT secrets, missing signature/`exp`/`iss`/`aud` verification, accepting `alg: none`.
  - Session cookies missing `HttpOnly`, `Secure`, or appropriate `SameSite`; missing login/OTP/reset throttling or lockout.
- **Authorization & Multi-Tenancy:**
  - Missing server-side auth middleware on routes, webhooks, GraphQL resolvers, or admin/debug endpoints.
  - Broken Object Level Authorization (BOLA / IDOR) or missing tenant isolation (`user_id` / `tenant_id` check on read/update/delete and nested IDs).
  - Mass assignment / over-posting trusting client-supplied role, price, tenant, or status flags.
  - Gateway/edge authentication present without proving object- or tenant-level authorization inside the workload.
- **Injection, Parsing & File Handling:**
  - SQL/NoSQL string interpolation instead of parameterized queries.
  - OS command injection (`child_process.exec`, `subprocess(..., shell=True)`, `os.system`) with untrusted input.
  - Path traversal (`path.join` without canonicalization + base-directory containment check).
  - SSRF (outbound fetches of user-supplied URLs without allowlist / private-IP blocking including `127.0.0.0/8`, `10.0.0.0/8`, `169.254.169.254`, `::1`, `fc00::/7`).
  - XSS (`dangerouslySetInnerHTML`, `v-html`, `innerHTML`, unescaped templates), CSRF on cookie-authenticated mutations.
  - Unsafe deserialization (`pickle.loads`, `yaml.load` without `SafeLoader`, `ObjectInputStream`, `unserialize`, `eval`/`new Function`), XXE, file upload MIME/extension/size/storage validation.
- **Transport, Communication & Crypto:**
  - Cleartext protocols (`http://`, `ws://`, `ftp://`, `telnet://`) for sensitive data or credentials.
  - Disabled TLS certificate verification: `NODE_TLS_REJECT_UNAUTHORIZED=0`, `rejectUnauthorized: false`, Python `verify=False`, Go `InsecureSkipVerify: true`, `curl -k`.
  - Overly permissive CORS (`Access-Control-Allow-Origin: *` with `Allow-Credentials: true`, or blind reflection of `Origin`), missing HSTS / security headers.
  - Unverified webhook signatures (missing HMAC + constant-time compare + replay window check).
  - Outbound HTTP/RPC calls missing explicit timeouts, retry caps, or response size limits.
  - Non-CSPRNG (`Math.random`, Python `random`) used for tokens/codes; weak hashes (`MD5`/`SHA-1`) for security; stack traces/SQL errors/tokens leaked in API responses or logs.

## 2. Mobile Security (OWASP MASVS — when iOS/Android/RN/Flutter files exist)
- Detect native iOS (`.swift`/`.plist`), Android (`.kt`/`.java`/`AndroidManifest.xml`), React Native, or Flutter from actual files.
- Check Keychain/Keystore usage vs insecure local storage (`UserDefaults`, `SharedPreferences`, `AsyncStorage`, unencrypted SQLite/caches).
- Check TLS/ATS/Network Security Config (`NSAllowsArbitraryLoads`, `cleartextTrafficPermitted`, custom trust managers bypassing cert checks).
- Check deep links / Universal Links / App Links validation, WebView JS bridges & file access, Android exported components (`android:exported="true"`), permissions, backup flags (`allowBackup`), debug/release build flags, sensitive logs, and push notification payloads.
- Do not perform device testing or dynamic instrumentation; provide a security test plan for runtime checks.

## 3. Threat Modeling (STRIDE)
- Map actors, protected assets, data classifications, entry points, data flows, trust boundaries, identities, and external services.
- Evaluate **STRIDE**: **S**poofing, **T**ampering, **R**epudiation, **I**nformation Disclosure, **D**enial of Service, **E**levation of Privilege.
- Record prerequisites, evidence/uncertainty, impact, observed controls, remediation, and verification per threat.

## 4. Working-Tree Secret & Git Hygiene (Strict Scan Boundary)
- **Current working tree only:** Never run `git log -p`, `git show` on historical commits, `git rev-list`, history-mode `gitleaks git`, `git filter-repo`, or BFG. Historical Git exposure is out of scope—state that explicitly.
- Inspect tracked (`git ls-files`) and non-ignored untracked (`git ls-files --others --exclude-standard`) files for hardcoded AWS keys (`AKIA...`), private keys (`-----BEGIN ... PRIVATE KEY-----`), DB connection strings, OAuth secrets, bearer tokens, `.env` files, or cloud service account JSONs (avoid flagging safe `.env.example` placeholders).
- Remember: adding a path to `.gitignore` does **not** untrack an already-tracked file (`git check-ignore -v --no-index <path>` explains ignore status); never run `git rm --cached` automatically—propose it for separate approval.
- If Gitleaks is installed, verify version-supported directory scan syntax (e.g., `gitleaks dir <path>`) with redacted output only; never dump raw secrets to chat.
- **Redaction mandatory:** Report only `path:line`, secret category, Git tracking state, confidence, and remediation (including credential revocation/rotation advisory for likely live secrets). A clean static scan never proves secrets do not exist.
