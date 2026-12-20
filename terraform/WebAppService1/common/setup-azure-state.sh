#!/usr/bin/env bash
set -euo pipefail

# Create a private Azure Blob container for Terraform state. If a state path is
# supplied, upload a copy to the configured blob key. This script does not
# change the Terraform backend or remove the local state file.

readonly subscription_id="${AZURE_SUBSCRIPTION_ID:-b5757762-97c0-4d79-998f-2bc5ee4044e0}"
readonly subscription_suffix="${subscription_id//-/}"
readonly resource_group="common"
readonly location="${AZURE_LOCATION:-switzerlandnorth}"
readonly storage_account="${TF_STATE_STORAGE_ACCOUNT:-weekdaytfstate${subscription_suffix:0:8}}"
readonly container="${TF_STATE_CONTAINER:-tfstate}"
readonly blob_name="${TF_STATE_BLOB:-WebAppService1/terraform.tfstate}"

if [[ $# -gt 1 ]]; then
    echo "Usage: $0 [existing-local.tfstate]" >&2
    exit 2
fi

if [[ ! "$storage_account" =~ ^[a-z0-9]{3,24}$ ]]; then
    echo "Storage account name must contain 3-24 lowercase letters or digits: $storage_account" >&2
    echo "Set TF_STATE_STORAGE_ACCOUNT to a globally unique valid name and retry." >&2
    exit 2
fi

state_file=""
state_uploaded=false
if [[ $# -eq 1 ]]; then
    if [[ ! -f "$1" ]]; then
        echo "Terraform state file not found: $1" >&2
        exit 2
    fi
    state_file="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
    if [[ ! -s "$state_file" ]]; then
        echo "Terraform state file is empty: $state_file" >&2
        exit 2
    fi
fi

az account show --subscription "$subscription_id" --query id --output tsv >/dev/null

az group create \
    --name "$resource_group" \
    --location "$location" \
    --subscription "$subscription_id" \
    --output none

if ! az storage account show \
    --name "$storage_account" \
    --resource-group "$resource_group" \
    --subscription "$subscription_id" \
    --output none 2>/dev/null; then
    az storage account create \
        --name "$storage_account" \
        --resource-group "$resource_group" \
        --location "$location" \
        --subscription "$subscription_id" \
        --sku Standard_LRS \
        --kind StorageV2 \
        --https-only true \
        --min-tls-version TLS1_2 \
        --allow-blob-public-access false \
        --allow-shared-key-access false \
        --output none
fi

az storage container create \
    --name "$container" \
    --account-name "$storage_account" \
    --auth-mode login \
    --public-access off \
    --subscription "$subscription_id" \
    --output none

if [[ -n "$state_file" ]]; then
    blob_exists="$(az storage blob exists \
        --container-name "$container" \
        --name "$blob_name" \
        --account-name "$storage_account" \
        --auth-mode login \
        --subscription "$subscription_id" \
        --query exists \
        --output tsv)"

    if [[ "$blob_exists" == "true" ]]; then
        echo "Refusing to overwrite existing state blob: $container/$blob_name" >&2
        echo "Choose another TF_STATE_BLOB or inspect the remote state first." >&2
        exit 1
    fi

    az storage blob upload \
        --container-name "$container" \
        --name "$blob_name" \
        --file "$state_file" \
        --account-name "$storage_account" \
        --auth-mode login \
        --subscription "$subscription_id" \
        --output none
    echo "Uploaded the supplied state file to $storage_account/$container/$blob_name."
    state_uploaded=true
else
    echo "Azure Blob state storage is ready. No local state file was uploaded."
fi

cat <<EOF

Backend settings to use in the Terraform root configuration:
  resource_group_name  = "$resource_group"
  storage_account_name = "$storage_account"
  container_name       = "$container"
  key                  = "$blob_name"
  subscription_id      = "$subscription_id"
  use_azuread_auth     = true

EOF

if [[ "$state_uploaded" == "true" ]]; then
    cat <<'EOF'
The state blob was preloaded from the supplied local file. After adding the
matching azurerm backend block, connect Terraform to that blob with:
  terraform init -reconfigure
EOF
else
    cat <<'EOF'
After adding the azurerm backend block, move the existing local state with:
  terraform init -migrate-state
EOF
fi

cat <<'EOF'

The local state file is intentionally left in place until backend migration and
remote-state verification are complete. The signed-in identity needs permission
to manage the resource group/storage account and Storage Blob Data Contributor
access on the container.
EOF
