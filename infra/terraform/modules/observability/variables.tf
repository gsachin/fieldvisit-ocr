variable "name" {
  description = "Resource name prefix"
  type        = string
}

variable "environment" {
  description = "Environment name"
  type        = string
}

variable "log_retention_days" {
  description = "Application log retention in days"
  type        = number
}

variable "security_log_retention_days" {
  description = "Security log retention in days"
  type        = number
}

variable "tags" {
  description = "Common resource tags"
  type        = map(string)
}
