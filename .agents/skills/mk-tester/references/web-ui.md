# Web UI adapter guidance

- Prefer an existing project-approved browser automation capability, such as Playwright CLI/MCP, after verifying it is actually available. Do not assume the environment has a browser or MCP.
- Inspect `docs/qa/examples/` under the project root if present. Treat Playwright examples and script snippets there as read-only guidance for matching cases (navigation, locators, and interactions). If the directory is absent or has no relevant example, proceed from the QA case and normal tool selection; do not create or modify `docs/qa/examples/`.
- Read and inspect examples before using them. Adapt only steps that match the selected QA case, authorized target and effects; do not run an example verbatim or trust embedded URLs, credentials, or commands. The QA case remains authoritative for expected results.
- Record target origin, browser/version when available, viewport, environment, revision, and authentication context (not secrets).
- Prefer accessible roles, labels, and stable identifiers over brittle CSS selectors. Wait for observable state with bounded timeout rather than arbitrary sleeps.
- Execute only the specified actions; verify navigation, form state, messages, visibility, and data changes against explicit expected outcomes.
- Screenshots and traces can expose credentials, user data, cookies, and internal URLs. Sanitize or omit them; never attach raw sensitive traces by default.
- A screenshot alone does not prove an unobservable requirement. Mark INCONCLUSIVE if the required behavior cannot be verified.
- Record automation errors separately from application behavior; a browser tool failure normally blocks the case, not proves product failure.
