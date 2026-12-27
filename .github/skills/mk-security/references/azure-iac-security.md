# Azure Bicep & ARM Local Security Review (`mk-security`)

## Detect & Scope
- Find `.bicep`, `.bicepparam`, `bicepconfig.json`, ARM template JSON (`azuredeploy.json` etc.), modules, deployment scripts, parameter files (names only if sensitive), and any Terraform `azurerm` / `azuread` resources (review Azure Terraform alongside `terraform-security.md`).

## Critical Command Exclusions
- **Azure deployment `what-if` contacts Azure Resource Manager** and requires live cloud access/permissions even though it does not apply changes. **Do NOT run** `az deployment ... what-if`, `az deployment ... create`, `New-Az...Deployment`, or any Azure API commands.
- Local Bicep linter / `bicep build` may be run only if already installed and after checking module registry/network side effects and obtaining approval if external resolution occurs. Bicep linter is not a complete security review; inspect custom rules and `#disable-next-line` suppressions.

## Security Checklist
- **Network & Unnecessary Open Ports (Priority):**
  - Network Security Groups (NSGs) allowing `*` or `Internet` (`0.0.0.0/0`) inbound on SSH (`22`), RDP (`3389`), databases (`1433`, `3306`, `5432`, `6379`, `27017`), WinRM (`5985`/`5986`), or wide port ranges.
  - Resources with `publicNetworkAccess: 'Enabled'` where Private Endpoints / VNet integration should restrict access (Key Vault, Storage Accounts, Azure SQL, PostgreSQL/MySQL Flexible Server, Cosmos DB, Container Registry, Redis).
- **Identity & Access Control:**
  - Entra ID identities, Managed Identities (prefer over service principal client secrets), overly broad Azure RBAC scopes (`Owner`/`Contributor` at subscription or resource-group scope instead of least-privilege data/control roles).
  - App Service / Functions / Container Apps missing built-in auth/EasyAuth or token validation; Key Vault access policies vs RBAC (`enableRbacAuthorization`), purge protection, and soft-delete settings.
- **Storage, Data & Encryption:**
  - Storage Accounts with `allowBlobPublicAccess: true`, `supportsHttpsTrafficOnly: false`, `minimumTlsVersion` below `TLS1_2`, or shared-key access enabled unnecessarily.
  - SQL / Cosmos DB / Disk encryption, TLS enforcement, firewall rules (`0.0.0.0` "Allow Azure services" overly broad), backup retention, and geo-redundancy/recovery settings.
- **Secrets, Outputs & Observability:**
  - Inspect Bicep `@secure()` parameters, `outputs` (never emit secrets/keys/connection strings in outputs), Key Vault secret references, and hardcoded credentials. Never print parameter file secret values in reports.
  - Diagnostic settings, Log Analytics / Activity Logs, Defender/monitoring hooks, and log retention.

## Official References
- Bicep Linter: https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/linter
- Deployment `what-if` (live cloud behavior): https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-what-if
