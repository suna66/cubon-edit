# Terraform and OpenTofu local security review

## Detect and scope
- Identify `.tf`, `.tf.json`, `.terraform.lock.hcl`, `terraform.tfvars` and `.tfvars.json` (names only when sensitive), modules, provider declarations, workspaces, backend configuration, `.terraform/` and existing plan artifacts.
- Infer AWS/Azure/GCP providers from actual `required_providers` and resources. A single repo may use several clouds.
- Examine version constraints, module sources, provider configuration, resource identities, outputs, public ingress, encryption, logging, storage and key access.

## Critical state and command boundaries
- Treat `.tfstate`, `.tfstate.backup`, saved plans and plan JSON as sensitive. Terraform may persist sensitive values in state/plan, including values marked `sensitive`; never display or upload them. Review backend encryption, access control and state locking configuration without accessing remote state.
- `terraform fmt -check` and offline source inspection are preferred when available. `terraform validate` requires initialized providers/modules; `terraform init -backend=false` can still download plugins/modules. Check before execution and obtain permission for downloads or writes.
- Do NOT execute `terraform plan` (even `-refresh=false`), `terraform refresh`, `terraform import`, `terraform apply`, `terraform destroy`, state commands, or any remote provider/data-source operation in this local-only skill. Do not assume plan is cloud-independent.
- Use installed static tools such as Checkov, Trivy config or tfsec only after checking whether they contact services or transmit source. Avoid auto-installation and auto-fix.

## Security checks
- IAM/role bindings and trust policies; public IPs, firewall and ingress/egress; private endpoints; database/public bucket exposure; encryption at rest/in transit; KMS/key vault/secret manager access; service accounts; audit logging; backups; module/provider pinning and supply-chain trust.
- Validate whether variables/outputs and state handling expose secrets. Review `sensitive` and ephemeral/write-only mechanisms only when supported by the configured Terraform/provider versions.
- Differentiate confirmed insecure configuration from provider defaults, unknown variables and unexpanded modules. Report incomplete evidence rather than inventing resolved values.

## Reference notes
- Official: https://developer.hashicorp.com/terraform/cli/commands/validate
- Official: https://developer.hashicorp.com/terraform/language/manage-sensitive-data
