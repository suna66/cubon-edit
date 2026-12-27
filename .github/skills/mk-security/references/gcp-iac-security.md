# Google Cloud Local IaC Security Review (`mk-security`)

## Detect & Scope
- Identify Terraform `google` / `google-beta` providers, Google Cloud Infrastructure Manager configs, modules, project/service-account declarations, and legacy Deployment Manager YAML/Jinja/Python templates.
- Treat Google Cloud Deployment Manager as legacy: flag migration/support risk rather than recommending new adoption.

## Critical Command Exclusions
- **`gcloud beta terraform vet` contacts Google Cloud APIs** to fetch project metadata even when checking a Terraform plan. **Do NOT run** `gcloud beta terraform vet`, `gcloud infra-manager ...`, `gcloud asset/iam/config ...`, or Terraform plan against live providers.
- Perform offline static inspection of `.tf` and already-present sanitized artifacts only. If remote org-policy or project metadata is needed, mark it `Needs Verification` and propose a separately authorized cloud review.

## Security Checklist
- **Network & Unnecessary Open Ports (Priority):**
  - `google_compute_firewall` rules with `source_ranges = ["0.0.0.0/0"]` or `["::/0"]` exposing SSH (`22`), RDP (`3389`), databases (`3306`, `5432`, `6379`, `27017`), Kubernetes/admin ports, or `allow { protocol = "all" }`.
  - Cloud Run / Cloud Functions configured with overly open `ingress` (`INGRESS_TRAFFIC_ALL`) and unauthenticated `roles/run.invoker` for `allUsers` where internal-only access is intended.
  - Cloud SQL with public IP (`ipv4_enabled = true`) and wide `authorized_networks` (`0.0.0.0/0`), or missing `require_ssl` / private VPC networking.
- **IAM, Service Accounts & Escalation Paths:**
  - Project/folder/organization IAM bindings granting `roles/owner`, `roles/editor`, `allUsers`, or `allAuthenticatedUsers`.
  - Overly broad service account impersonation (`roles/iam.serviceAccountTokenCreator`, `roles/iam.serviceAccountUser`, `actAs`), user-managed static service account keys (`google_service_account_key`) instead of Workload Identity Federation, and risky cross-project trust or CI identity scopes.
- **Storage, Encryption, Secrets & Logging:**
  - Cloud Storage (`google_storage_bucket`) missing `uniform_bucket_level_access = true`, public access prevention (`public_access_prevention = "enforced"`), or granting public IAM bindings.
  - Secret Manager / Cloud KMS access and rotation, CMEK/encryption at rest, remote Terraform state bucket access control & versioning, Cloud Audit Logs (Data Access logs where needed), VPC Flow Logs, and data retention.

## Official References
- Terraform Policy Validation (`gcloud beta terraform vet`): https://docs.cloud.google.com/docs/terraform/policy-validation
- Deployment Manager Deprecations: https://docs.cloud.google.com/deployment-manager/docs/deprecations
