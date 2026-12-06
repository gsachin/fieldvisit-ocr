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

variable "vpc_id" {
  description = "VPC for MSK and ElastiCache security groups"
  type        = string
}

variable "app_security_group_id" {
  description = "Application security group allowed to reach MSK and Redis"
  type        = string
}

variable "enable_eventing" {
  description = "Create the MSK Serverless cluster and Glue schema registry"
  type        = bool
  default     = false
}

variable "enable_cache" {
  description = "Create the ElastiCache Redis replication group"
  type        = bool
  default     = false
}

variable "redis_node_type" {
  description = "ElastiCache node type"
  type        = string
  default     = "cache.t4g.micro"
}

variable "redis_num_cache_clusters" {
  description = "Redis cache clusters (2+ enables Multi-AZ and failover)"
  type        = number
  default     = 2

  validation {
    condition     = var.redis_num_cache_clusters >= 1 && var.redis_num_cache_clusters <= 6
    error_message = "Redis cache clusters must be between 1 and 6."
  }
}

variable "redis_engine_version" {
  description = "Redis engine version"
  type        = string
  default     = "7.1"
}

variable "enable_evidence_access" {
  description = "Create the backend Pod Identity role and association for the evidence bucket"
  type        = bool
  default     = false
}

variable "eks_cluster_name" {
  description = "EKS cluster name for the backend Pod Identity association"
  type        = string
  default     = ""
}

variable "backend_namespace" {
  description = "Kubernetes namespace of the backend service account"
  type        = string
  default     = "anita"
}

variable "backend_service_account" {
  description = "Kubernetes service account used by the backend"
  type        = string
  default     = "anita"
}

variable "evidence_key_prefix" {
  description = "S3 key prefix the backend may access (must match S3_PREFIX)"
  type        = string
  default     = "evidence"

  validation {
    condition     = can(regex("^[a-zA-Z0-9][a-zA-Z0-9/_-]*$", var.evidence_key_prefix))
    error_message = "Use a relative key prefix without leading or trailing slashes."
  }
}

variable "tags" {
  description = "Common resource tags"
  type        = map(string)
}
