terraform {
  required_version = ">= 1.5"

  backend "azurerm" {
    resource_group_name  = "common"
    storage_account_name = "weekdaytfstateb5757762"
    container_name       = "tfstate"
    key                  = "WebAppService1/terraform.tfstate"
    subscription_id      = "b5757762-97c0-4d79-998f-2bc5ee4044e0"
    use_azuread_auth     = true
    use_cli              = true
  }

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.54"
    }
  }
}

provider "azurerm" {
  features {}

  subscription_id = var.subscription_id
}
