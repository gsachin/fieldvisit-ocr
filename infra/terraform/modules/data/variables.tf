variable "name" {
  description = "Resource name prefix"
  type        = string
}

variable "environment" {
  description = "Environment name"
  type        = string
}

variable "private_subnet_ids" {
  description = "Private subnet IDs for RDS"
  type        = list(string)
}

variable "db_security_group_id" {
  description = "Security group that may reach PostgreSQL"
  type        = string
}

variable "db_instance_class" {
  description = "RDS instance class"
  type        = string
}

variable "db_allocated_storage" {
  description = "Initial RDS storage in GiB"
  type        = number
}

variable "db_max_allocated_storage" {
  description = "Maximum RDS storage in GiB"
  type        = number
}

variable "db_engine_version" {
  description = "PostgreSQL major version"
  type        = string
}

variable "db_name" {
  description = "Application database name"
  type        = string
}

variable "db_username" {
  description = "RDS master username"
  type        = string
}

variable "multi_az" {
  description = "Enable RDS Multi-AZ"
  type        = bool
}

variable "backup_retention_days" {
  description = "RDS backup retention in days"
  type        = number
}

variable "point_in_time_recovery" {
  description = "Documented PITR requirement; backups are always enabled"
  type        = bool
}

variable "deletion_protection" {
  description = "Enable RDS deletion protection"
  type        = bool
}

variable "skip_final_snapshot" {
  description = "Skip the final RDS snapshot on destroy"
  type        = bool
}

variable "performance_insights" {
  description = "Enable RDS Performance Insights"
  type        = bool
}

variable "evidence_retention_days" {
  description = "Evidence object retention in days"
  type        = number
}

variable "object_lock_enabled" {
  description = "Enable S3 object lock for evidence"
  type        = bool
}

variable "tags" {
  description = "Common resource tags"
  type        = map(string)
}
