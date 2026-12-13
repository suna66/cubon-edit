# Implementation rules

- Follow applicable `AGENTS.md`, existing conventions, and explicit design contracts. If these conflict materially, ask for clarification.
- Keep modifications minimal and focused. Avoid speculative features, broad refactors, and new dependencies without need.
- Preserve public APIs, data compatibility, and existing behavior unless the approved design explicitly requires changes.
- Make routine internal decisions independently: variable names, helper decomposition, standard library use, and obvious error handling.
- Escalate architectural changes, breaking API/data changes, new external services, important dependency changes, and authentication/authorization decisions.
- Do not discard uncommitted user changes or overwrite files modified by others without inspecting the overlap.
- Handle secrets carefully; never print or embed credentials in generated code or reports.
- Respect the host agent's capabilities; do not depend on a vendor-specific slash command or invent tool invocations.
