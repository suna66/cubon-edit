# Verification

1. Discover existing build, typecheck, lint, and test commands from project configuration and `AGENTS.md`. Do not invent commands or assume a particular language.
2. Add necessary tests using existing frameworks. When `docs/qa/` scenarios or `TC-` cases exist for the scope, use them as input for automated test coverage alongside relevant happy paths, errors, boundaries, state transitions, and regression risks. Do not edit `docs/qa/` files from `mk-implement`.
3. Run proportionate checks: targeted tests first, then wider suites and build/typecheck/lint when available.
4. If tests fail, investigate whether the failure was introduced by this change. Report unrelated baseline failures; do not silently fix out-of-scope problems.
5. Do not delete meaningful assertions, weaken validation, or falsely report success to pass tests.
6. Review resulting behavior against specification and design IDs. Distinguish confirmed compliance from unverified assumptions.
7. Report each applicable check as **passed**, **failed**, or **not run** with the reason. Environment limitations are not passes.
8. Suggest specialized audit skills when dependencies, architecture, security, or project hygiene risks justify them; avoid automatically running full audits.
