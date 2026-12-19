# Terraform: Azure Resource Group `rg-2025`

This configuration defines the resource group `rg-2025`, a Linux App Service plan and the .NET 10 web app `weekday-2025`. The separate `deploy.sh` script targets `weekday`.

Files:
- `main.tf` defines the resources and requires AzureRM 4.54 or newer in the 4.x series for .NET 10 support.
- `variables.tf` defines `location` (defaults to `switzerlandnorth`).

Quick start

1. Install Terraform (>= 1.0.0).
2. Authenticate to Azure (e.g., `az login`) and set `ARM_SUBSCRIPTION_ID` to the intended subscription ID for AzureRM 4.x.
3. From this directory run:

```bash
terraform init -upgrade
terraform plan
```

You can override location with:

```bash
terraform plan -var="location=westeurope"
```

Notes

- This configuration assumes you want the resource group named exactly `rg-2025` in Azure.
- Review the plan before applying changes, especially after upgrading from AzureRM 3.x.
