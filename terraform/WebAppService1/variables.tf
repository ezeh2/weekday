variable "subscription_id" {
  description = "Azure subscription containing WebAppService1."
  type        = string
  default     = "b5757762-97c0-4d79-998f-2bc5ee4044e0"
}

variable "resource_group_name" {
  description = "Existing resource group. Terraform reads it but does not manage it."
  type        = string
  default     = "WebAppService1"
}

variable "web_app_name" {
  description = "Existing Windows App Service name."
  type        = string
  default     = "weekday"
}

variable "service_plan_name" {
  description = "Existing App Service plan excluded from Terraform management."
  type        = string
  default     = "ASP-WebAppService1-a0c3"
}

variable "sensitive_app_settings" {
  description = "Additional sensitive App Service settings. Values stay outside committed configuration."
  type        = map(string)
  sensitive   = true
  default     = {}
}
