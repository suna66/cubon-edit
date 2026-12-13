# Web UI adapter guidance

- Prefer an existing project-approved browser automation capability, such as Playwright CLI/MCP, after verifying it is actually available. Do not assume the environment has a browser or MCP.
- Record target origin, browser/version when available, viewport, environment, revision, and authentication context (not secrets).
- Prefer accessible roles, labels, and stable identifiers over brittle CSS selectors. Wait for observable state with bounded timeout rather than arbitrary sleeps.
- Execute only the specified actions; verify navigation, form state, messages, visibility, and data changes against explicit expected outcomes.
- Screenshots and traces can expose credentials, user data, cookies, and internal URLs. Sanitize or omit them; never attach raw sensitive traces by default.
- A screenshot alone does not prove an unobservable requirement. Mark INCONCLUSIVE if the required behavior cannot be verified.
- Record automation errors separately from application behavior; a browser tool failure normally blocks the case, not proves product failure.
