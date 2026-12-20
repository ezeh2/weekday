output "web_app_default_hostname" {
  description = "Default hostname of the imported web app."
  value       = azurerm_windows_web_app.weekday.default_hostname
}

output "managed_resource_ids" {
  description = "Resource IDs managed after the import plan is applied."
  value = {
    web_app              = azurerm_windows_web_app.weekday.id
    application_insights = azurerm_application_insights.weekday.id
    log_analytics        = azurerm_log_analytics_workspace.log_analytics_ws1.id
  }
}

output "excluded_service_plan_id" {
  description = "Existing App Service plan read through a data source."
  value       = data.azurerm_service_plan.existing.id
}
