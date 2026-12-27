# Terraform & OpenTofu Local Security Review (`mk-security`)

## Detect & Scope
- Identify `.tf`, `.tf.json`, `.terraform.lock.hcl`, `terraform.tfvars` / `*.tfvars.json` (inspect names/structure only when sensitive—never copy values into reports), local/remote modules, `required_providers`, workspaces, backend configs, `.terraform/`, and any existing plan files.
- Infer actual cloud providers (`aws`, `azurerm`, `azuread`, `google`, `kubernetes`, etc.) from `required_providers` and resources; a single repo may target multiple clouds—load each matching cloud reference.

## Critical State & Command Boundaries
- **Sensitive state/plan protection:** Treat `.tfstate`, `.tfstate.backup`, saved plan binaries, and plan JSON as highly sensitive. Terraform may persist secrets in state/plan even when marked `sensitive = true`—never display, copy into reports, or upload them. Review backend encryption, access control, and state locking configuration statically without accessing remote state.
- **Prohibited live/state commands:** Do **NOT** run `terraform plan` (even with `-refresh=false`), `terraform refresh`, `terraform import`, `terraform apply`, `terraform destroy`, state manipulation commands, or any remote provider/data-source operation. Never assume `plan` is cloud-independent.
- **Safe local commands (check side effects first):** `terraform fmt -check` and offline source reading are safe. `terraform validate` requires initialized providers/modules; `terraform init -backend=false` may still download providers/modules from the network—request explicit permission before any download or write.
- **Static scanners:** Use already-installed Checkov, Trivy config, or `tfsec` only after confirming they do not transmit source externally; never auto-install or auto-fix.

## Security Checklist
- **Network Exposure & Unnecessary Open Ports (Priority):**
  - Security groups / firewalls / NACLs allowing `0.0.0.0/0` or `::/0` ingress on non-80/443 ports (especially `22`, `3389`, `3306`, `5432`, `1433`, `6379`, `27017`, `9200`) or broad port ranges (`from_port = 0, to_port = 0 / 65535`).
  - Publicly accessible DBs/caches (`publicly_accessible = true`), public subnets for private tiers, missing private endpoints, or unrestricted egress in sensitive environments.
- **IAM, Identities & Supply Chain:**
  - Wildcard IAM policies/role bindings, broad trust policies, static access keys instead of workload identities/OIDC.
  - Module and provider pinning: unpinned Git module refs (`?ref=main` instead of commit SHA/tag), missing `.terraform.lock.hcl`, untrusted third-party module sources.
- **Secrets, Encryption, Backups & Logging:**
  - Plaintext secrets in `.tfvars`, `locals`, `resource` attributes, or `output` blocks; check `sensitive = true` and ephemeral/write-only attributes (only when supported by the configured Terraform/provider versions).
  - Backend encryption/locking, encryption at rest/in transit, KMS key rotation, audit/flow/access logging, deletion protection, and backup retention.
- **Evidence Precision:** Distinguish **confirmed insecure configuration** from implicit provider defaults, unresolved variables, or unexpanded remote modules. Report incomplete evidence as `Needs Verification` rather than inventing resolved values.

## Official References
- Terraform `validate`: https://developer.hashicorp.com/terraform/cli/commands/validate
- Managing Sensitive Data in Terraform: https://developer.hashicorp.com/terraform/language/manage-sensitive-data
