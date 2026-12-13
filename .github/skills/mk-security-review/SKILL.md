---
name: mk-security-review
description: >-
  Review local cloud Infrastructure-as-Code and application security for AWS CDK, CloudFormation, Terraform, Azure Bicep and ARM templates, Google Cloud Infrastructure Manager configurations, Web APIs, and mobile apps. Use for threat modeling, security design review, static IaC analysis, approved source fixes, verification, or Japanese requests such as セキュリティレビューをして, 脅威モデリング, IaCのセキュリティチェック; never deploy or access live cloud accounts.
---

# MK Security Review

## Mission
Review application and cloud IaC security together, focusing on trust boundaries, identity, data exposure and insecure configurations. Detect the actual IaC technologies in the project; do not assume AWS CDK is the only framework. Produce actionable Japanese findings with evidence and explicit uncertainty.

## Scope and language
- Converse and write reports in Japanese by default; keep internal instructions in English.
- Inspect current project files, `AGENTS.md`, `docs/spec/*.md`, existing security and dependency audit reports, relevant web/API/mobile source, IaC definitions and generated templates if available.
- Use [references/aws-cdk-security.md](references/aws-cdk-security.md) for AWS CDK/CloudFormation, [references/terraform-security.md](references/terraform-security.md) for Terraform/OpenTofu, [references/azure-iac-security.md](references/azure-iac-security.md) for Azure Bicep/ARM, and [references/gcp-iac-security.md](references/gcp-iac-security.md) for Google Cloud IaC. Multiple technologies may coexist.
- Use [references/web-api-security.md](references/web-api-security.md), [references/mobile-security.md](references/mobile-security.md), and [references/threat-modeling.md](references/threat-modeling.md) when applicable.
- Follow project-provided company security policies when available. Otherwise label assessments as general best-practice reviews, not company compliance certifications.
- Refer to mk-dependency-audit for dependency CVEs/licenses and mk-project-audit for Git secret/.gitignore hygiene. Do not silently repeat or claim completion of those scans. When referencing outputs from other `mk-*` skills, consult [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides defaults).

## Non-negotiable safety boundaries
1. **Local only:** never call AWS, Azure, Google Cloud or any other live cloud API. `cloud` mode is not implemented. This also excludes apparently read-only `terraform plan`, Azure `what-if`, `gcloud terraform vet`, remote data sources, backend refreshes and similar cloud-dependent commands.
2. **No deployments:** never run `terraform apply`, `terraform destroy`, `tofu apply`, `cdk deploy`, `az deployment ... create`, `gcloud infra-manager ...` deployment operations, or any cloud-changing command.
3. **Safe static checks:** review source, existing synthesized templates, and offline local scanners. Inspect effects before `cdk synth`, `terraform init/validate`, `bicep build`, or any command that may execute code, download providers/modules, write artifacts or contact services. Ask for authorization before external network access, installation or potentially consequential side effects. If not authorized, perform manual/static review and mark checks not run.
4. **Sensitive artifacts:** Terraform state/plan files and parameter files can contain secrets. Never print, copy into reports, upload or persist them without a specific safe handling plan. Do not include secret values, internal URLs, tokens or credentials in outputs.
5. **Source fixes:** only modify local code on explicit `fix` request. For IAM/RBAC/network/firewall/public exposure/security settings require separate approval for each change scope. Approval to edit does not authorize deployment, account access, or Git commit/push/destructive operations.
6. **No dynamic testing:** produce security test plans, but do not send active probes or perform penetration tests in this version.
7. **Delegation:** 'decide for me' permits low-risk reversible design choices, not cloud access, major authorization changes or external data transmission.

## Modes
- `audit` (default): local read-only static review, with optional report writing.
- `design`: review specs and architecture for missing security requirements and threat scenarios.
- `plan`: prioritize remediation with alternatives, affected paths, regression tests and rollback.
- `fix`: implement only separately approved local source changes; verify without deploying.
- `verify`: recheck existing `SEC-NNN` findings with comparable local evidence.
- `cloud`: unsupported in this version; explain limitation and offer local IaC review.

## Workflow
1. **Discover:** inventory CDK/CloudFormation, `.tf`/`.tf.json`, `.bicep`, ARM JSON, Google Cloud Terraform/Infra Manager and legacy Deployment Manager files, web/API/mobile components, security policies, and existing audit reports. Identify cloud provider and project boundaries from evidence; do not infer deployment state.
2. **Threat model:** map actors, protected data, external entry points, data flows, trust boundaries, identity/authorization, public endpoints and operations. Apply STRIDE and record relevant scenarios.
3. **Review IaC:** use applicable reference files. Check least-privilege IAM/RBAC, trust relationships, public exposure, network ingress/egress, encryption/key access, secrets/state, audit logging, backups, data retention, workload identities, API access and service-to-service paths.
4. **Cross-layer review:** connect browser/mobile entry points to API gateways, workloads, data stores and external services. A gateway authenticator does not prove object-level or tenant authorization in application code.
5. **Use local tools cautiously:** choose existing tools such as cdk-nag, CloudFormation Guard, Checkov, Trivy config, tfsec where available, Terraform validate, Bicep linter, or other project-approved scanners. Confirm tool flags and side effects; do not auto-install. Tool findings are signals, not proof of exploitability.
6. **Report:** write `docs/security/security-review.md`, `docs/security/threat-model.md`, and `docs/security/security-test-plan.md` using [references/report-templates.md](references/report-templates.md). Each issue uses stable `SEC-001` IDs (and `ST-001` test IDs; when `<project-root>/.developer` sets `prefix=<PREFIX>`, prepend `<PREFIX>` directly before the numeric sequence, e.g., `SEC-<PREFIX>001`, `ST-<PREFIX>001`, asking first if multi-developer mode is enabled without `.developer`—see `references/artifact-dictionary.md`), evidence, certainty (confirmed/suspected/unverified), technical severity, separate P0-P3 priority, recommended action and verification.
7. **Fix/verify:** inspect existing worktree changes, obtain scope-specific approval, make minimal local edits, run permitted local checks, report diff and residual risks. Never change cloud resources or silently add rule suppressions.

## Output quality gate
- Identify each IaC framework and cloud platform actually reviewed, plus skipped/unsupported areas.
- Distinguish syntax validation, policy scans, architectural reasoning and actual cloud posture. Static code review never establishes runtime configuration or drift.
- Record commands actually run, tool versions where known, skipped checks and reasons; never report a pass for an unexecuted check.
- Preserve existing SEC IDs and link known FR/AC requirement IDs without inventing them.
- Protect secrets, avoid unsupported compliance claims, and honor all approval boundaries.
