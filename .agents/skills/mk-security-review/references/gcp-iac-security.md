# Google Cloud local IaC security review

## Detect
- Identify Terraform `google`/`google-beta` providers, Google Cloud Infrastructure Manager configuration, modules, project/service account declarations, and legacy Deployment Manager YAML/Jinja/Python templates.
- Treat Deployment Manager as legacy: flag migration/support risk rather than recommending new use. Confirm current lifecycle from official docs only with external lookup approval.

## Security checklist
- Project/folder/org IAM bindings, `allUsers`/`allAuthenticatedUsers`, service-account impersonation, workload identity federation, least privilege, organization policy assumptions, VPC/firewall rules, public endpoints, Cloud Run/Functions ingress, Cloud Storage bucket access, Cloud SQL exposure, Secret Manager/KMS, encryption, Cloud Audit Logs and data retention.
- Assess cross-project trust, service account keys, CI identity, remote Terraform state storage, and privilege escalation paths.
- For Infrastructure Manager, review local Terraform modules and configuration; never create previews/deployments or query service APIs.

## Critical exclusion
- `gcloud beta terraform vet` uses Google Cloud APIs to retrieve project metadata, even when checking a Terraform plan. Do NOT run it in this local-only skill. Likewise do not run gcloud asset/iam/config commands or Terraform plan against live providers.
- Offline static analysis of `.tf` and already-present sanitized artifacts is allowed. If remote context is required, mark it unverified and propose a future authorized cloud review.

## References
- Official: https://docs.cloud.google.com/docs/terraform/policy-validation
- Official: https://docs.cloud.google.com/deployment-manager/docs/deprecations
