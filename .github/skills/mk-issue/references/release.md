# release

Template for a release tracking issue. Preserve the exact intent and order of release steps; do not claim execution.

Title: <ENV> Release on <yyyy-mm-dd> (v<x.y.z>)

## Release Notes / Runbook Updates
<changes to documentation/runbook, or Needs confirmation>

## Preconditions
- Target environment: <env, e.g., staging / production>
- Downtime: <Yes (reason) / No / Needs confirmation>

## Release Runbook
- <link to project release runbook, or Needs confirmation>
- Escalate / double-check when applicable (e.g., production release, new service, new environment, or new tenant).

## Checklist
- [ ] Update API / schema version (if applicable)
- [ ] Create release PR
- [ ] Note and update any temporary feature flags / environment overrides (if applicable)
- [ ] Merge release PR and deploy
- [ ] Run post-deploy smoke / E2E checks
- [ ] Restore any temporary overrides changed for testing (if applicable)
- [ ] Publish release notes

If the source specifies a different environment, flag the mismatch and confirm applicable steps rather than applying them silently. Do not execute release steps.
