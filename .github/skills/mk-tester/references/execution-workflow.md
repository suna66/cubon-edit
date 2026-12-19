# Execution workflow and case interpretation

1. Read project `AGENTS.md` and mk-qa's plan and scenarios. Project conventions override default paths where explicitly specified. Do not modify upstream artifacts.
2. Identify the exact source case ID, scenario ID, QA design state, related requirement/QA-REF ID, expected outcome, prerequisites, data, and dependencies. Preserve case source revision or content identity if available.
3. For scenario requests, expand to all member cases, deduplicate IDs, and list exclusions. `Retired` is excluded and recorded as SKIPPED only when part of the requested selection; do not count it as executed.
4. Examine unresolved `QA-QNNN`. For unsafe or impossible prerequisites, mark BLOCKED; for ambiguous verdict after execution, INCONCLUSIVE. Ask about a blocking decision rather than inventing it.
5. Establish a bounded run plan and safe cleanup. Do not execute unapproved operations.
6. For each case, record steps, observations, expectations, evidence, attempt number, and outcome in the local run directory when safe to persist. An assertion that cannot be observed must not pass. Tool errors and product errors must be distinguished.
7. For a rerun within a session, retain attempts locally with reason, time, and environment differences. Do not hide a prior failure; distinguish retry failures from final status counts in the shared summary.
8. Aggregate only the selected cases: PASS, FAIL, BLOCKED, SKIPPED, INCONCLUSIVE. Separately show executed = PASS + FAIL + INCONCLUSIVE; planned design coverage is not an execution metric.
9. If a case is wrong or unclear, report proposed correction to mk-qa without changing it. If behavior differs, prepare reproduction and evidence for mk-fix; do not assign BUG IDs unilaterally.
