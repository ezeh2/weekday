# Terraform snapshot for WebAppService1

This configuration represents the Azure resources observed in `WebAppService1` on 2026-12-20.

Terraform manages these existing resources through declarative import blocks.

- Windows web app `weekday`
- Application Insights component `weekday`
- Log Analytics workspace `LogAnalyticsWS1`

Terraform reads these existing resources without managing them.

- Resource group `WebAppService1`
- F1 App Service plan `ASP-WebAppService1-a0c3`

The configuration does not create a resource group or App Service plan.

## Remote state

Terraform state is stored in the private Azure Blob container `tfstate` in the
`common` resource group. The `azurerm` backend uses Azure CLI authentication
with Microsoft Entra ID. The signed-in identity needs `Storage Blob Data
Contributor` on the container. Do not store a local state file in the repository.

The storage account and container can be created with
`common/setup-azure-state.sh`. To upload a copy of an existing state file, pass
its path as the script's optional argument. The script refuses to overwrite an
existing state blob. After the backend is configured, use
`terraform init -reconfigure` after uploading a state file to the blob, or
`terraform init -migrate-state` to let Terraform copy a local state file.

## Application Insights workspace

Application Insights is configured to use `LogAnalyticsWS1` in `WebAppService1`. The workspace reference uses the managed workspace resource ID.

## Sensitive settings

The only value treated as sensitive in the current web app settings is the Application Insights instrumentation key. Terraform obtains it from the managed Application Insights resource. Add future secrets through `sensitive_app_settings` in an uncommitted `terraform.tfvars` file or through `TF_VAR_sensitive_app_settings`.

No connection strings existed when this snapshot was generated.

## Validate and review

Authenticate to Azure, then run the following commands from this directory.

```bash
az login
terraform init
terraform fmt -check
terraform validate
terraform plan
```

Terraform currently manages the existing web app, Application Insights
component, and Log Analytics workspace. The resource group and App Service plan
are data sources only. Plans are read-only; review any proposed changes before
applying them.
