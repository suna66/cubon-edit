# HTTP API adapter guidance

- Use approved tools to send one-off HTTP requests to the explicit target base URL. Check the hostname and environment before each potentially consequential request. Do not install clients without approval.
- Follow test case method, path, query, headers, authentication, body, and expected status/response. OpenAPI may help interpret the interface but does not override mk-qa expected results.
- Validate only specified outcomes: status, required headers, response fields/types, error payload, and documented state effects. Do not invent acceptance thresholds.
- Mask Authorization, cookies, tokens, identifiers, personal data, URL query secrets, and response bodies as appropriate. Save only minimum evidence, such as redacted request metadata, status, selected fields, timestamps, and correlation ID when safe.
- Evaluate side effects of every method, including GET endpoints. Non-idempotent requests must not be retried automatically. Respect rate limits, timeouts, and test data cleanup.
- Authentication failures from missing credentials or unreachable targets are BLOCKED when prerequisites are missing; unexpected response codes during a valid executed case may be FAIL.
