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

## Application Insights workspace

Application Insights is configured to use `LogAnalyticsWS1` in `WebAppService1`. The workspace reference uses the managed workspace resource ID. Azure currently has a different, stale workspace ID on the Application Insights component, so the import plan will show an in-place workspace-link update. Applying that plan reconnects Application Insights to `LogAnalyticsWS1`.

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

The first plan includes three imports. Review every proposed change. Running `terraform plan` is read-only and does not place the resources into Terraform state. An approved `terraform apply` performs the imports and any planned changes.

With AzureRM 4.81.0, the initial plan reported `3 to import, 0 to add, 1 to change, 0 to destroy`. The one in-place item marked the unchanged `APPINSIGHTS_INSTRUMENTATIONKEY` value as sensitive in Terraform state. The next plan also includes the requested in-place Application Insights workspace reconnection. No resource replacement or deletion is intended.

Do not apply this configuration merely to test it. The generated files intentionally preserve the current values, including `https_only = false`, HTTP/2 disabled, SCM minimum TLS 1.0, and FTP/FTPS allowed. Security improvements should be reviewed and applied as a separate change.
