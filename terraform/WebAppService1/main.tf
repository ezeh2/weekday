locals {
  non_sensitive_app_settings = {
    ApplicationInsightsAgent_EXTENSION_VERSION      = "~2"
    XDT_MicrosoftApplicationInsights_Mode           = "default"
    DiagnosticServices_EXTENSION_VERSION            = "disabled"
    APPINSIGHTS_PROFILERFEATURE_VERSION             = "disabled"
    APPINSIGHTS_SNAPSHOTFEATURE_VERSION             = "disabled"
    InstrumentationEngine_EXTENSION_VERSION         = "disabled"
    SnapshotDebugger_EXTENSION_VERSION              = "disabled"
    XDT_MicrosoftApplicationInsights_BaseExtensions = "disabled"
    ANCM_ADDITIONAL_ERROR_PAGE_LINK                 = "https://weekday.scm.azurewebsites.net/detectors"
  }
}

resource "azurerm_log_analytics_workspace" "log_analytics_ws1" {
  name                = "LogAnalyticsWS1"
  location            = "switzerlandnorth"
  resource_group_name = data.azurerm_resource_group.web_app_service.name

  sku                             = "PerGB2018"
  retention_in_days               = 30
  daily_quota_gb                  = -1
  internet_ingestion_enabled      = true
  internet_query_enabled          = true
  allow_resource_only_permissions = true

  lifecycle {
    # Azure reports this property as unset, while AzureRM defaults it to true.
    # Ignore provider normalization so importing remains read-only.
    ignore_changes = [local_authentication_enabled]
  }
}

resource "azurerm_application_insights" "weekday" {
  name                = var.web_app_name
  location            = "centralus"
  resource_group_name = data.azurerm_resource_group.web_app_service.name
  application_type    = "web"

  workspace_id               = azurerm_log_analytics_workspace.log_analytics_ws1.id
  retention_in_days          = 90
  sampling_percentage        = 0
  internet_ingestion_enabled = true
  internet_query_enabled     = true
}

resource "azurerm_windows_web_app" "weekday" {
  name                = var.web_app_name
  location            = "centralus"
  resource_group_name = data.azurerm_resource_group.web_app_service.name
  service_plan_id     = data.azurerm_service_plan.existing.id

  https_only                    = false
  client_affinity_enabled       = true
  client_certificate_enabled    = false
  client_certificate_mode       = "Required"
  public_network_access_enabled = true

  app_settings = merge(
    local.non_sensitive_app_settings,
    {
      APPINSIGHTS_INSTRUMENTATIONKEY = azurerm_application_insights.weekday.instrumentation_key
    },
    var.sensitive_app_settings
  )

  site_config {
    always_on                = false
    ftps_state               = "AllAllowed"
    http2_enabled            = false
    minimum_tls_version      = "1.2"
    remote_debugging_enabled = false
    scm_minimum_tls_version  = "1.0"
    use_32_bit_worker        = true
    websockets_enabled       = false
  }

  tags = {
    # Preserve Azure's existing resource-ID casing exactly.
    "hidden-link: /app-insights-resource-id" = "/subscriptions/${var.subscription_id}/resourceGroups/${var.resource_group_name}/providers/microsoft.insights/components/${var.web_app_name}"
  }

  lifecycle {
    # The service returns null for these defaults, while AzureRM normalizes
    # both values to Allow. Ignore that representation-only difference.
    ignore_changes = [
      site_config[0].ip_restriction_default_action,
      site_config[0].scm_ip_restriction_default_action,
    ]
  }
}
