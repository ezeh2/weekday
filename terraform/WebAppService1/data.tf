data "azurerm_resource_group" "web_app_service" {
  name = var.resource_group_name
}

data "azurerm_service_plan" "existing" {
  name                = var.service_plan_name
  resource_group_name = data.azurerm_resource_group.web_app_service.name
}
