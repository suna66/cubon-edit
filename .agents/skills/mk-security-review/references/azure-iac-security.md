# Azure Bicep and ARM local security review

## Detect
- Find `.bicep`, `.bicepparam`, `bicepconfig.json`, ARM template JSON, modules, deployment scripts, parameters, and any Terraform `azurerm`/`azuread` resources. Review Azure-specific Terraform with the Terraform guide too.

## Security checklist
- Entra ID identities and Azure RBAC scope; managed identities; role assignments; Key Vault permissions; public network access; NSG rules; private endpoints; App Service/Functions/Container Apps authentication; Storage account public access; SQL/Cosmos encryption and exposure; TLS; diagnostics/logging; data retention; backup and recovery.
- Inspect Bicep secure parameters, outputs, secret references, hardcoded credentials and overbroad role assignments. Do not emit parameter values.
- Use local Bicep linter/build only if installed and after checking module resolution, side effects and network. Bicep linter is not a full security certification; review rules and suppressions.

## Important exclusion
- Azure deployment `what-if` contacts Azure Resource Manager and requires cloud access/permissions even though it does not apply changes. It is NOT allowed in this local-only skill. Do not execute `az deployment ...`, `New-Az...Deployment`, or other Azure API commands. Review existing templates and local compilation only.

## References
- Official: https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/linter
- Official: https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-what-if
