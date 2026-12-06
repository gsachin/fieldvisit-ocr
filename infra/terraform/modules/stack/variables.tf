variable "name" {
  description = "Resource name prefix"
  type        = string
}

variable "environment" {
  description = "Environment name"
  type        = string
}

variable "region" {
  description = "AWS India region"
  type        = string

  validation {
    condition     = contains(["ap-south-1", "ap-south-2"], var.region)
    error_message = "Use an India region: ap-south-1 or ap-south-2."
  }
}

variable "vpc_cidr" {
  type = string
}

variable "availability_zone_count" {
  type = number

  validation {
    condition     = var.availability_zone_count >= 2 && var.availability_zone_count <= 3
    error_message = "Use two or three availability zones."
  }
}

variable "single_nat_gateway" {
  type = bool
}

variable "enable_flow_logs" {
  type = bool
}

variable "db_instance_class" {
  type = string
}

variable "db_allocated_storage" {
  type = number
}

variable "db_max_allocated_storage" {
  type = number

  validation {
    condition     = var.db_max_allocated_storage >= var.db_allocated_storage
    error_message = "Maximum storage must be at least the allocated storage."
  }
}

variable "db_engine_version" {
  type = string
}

variable "db_name" {
  type = string
}

variable "db_username" {
  type = string
}

variable "multi_az" {
  type = bool
}

variable "backup_retention_days" {
  type = number

  validation {
    condition     = var.backup_retention_days >= 1
    error_message = "Backup retention must be at least one day."
  }
}

variable "point_in_time_recovery" {
  type = bool
}

variable "deletion_protection" {
  type = bool
}

variable "skip_final_snapshot" {
  type = bool
}

variable "performance_insights" {
  type = bool
}

variable "evidence_retention_days" {
  type = number

  validation {
    condition     = var.evidence_retention_days > 0
    error_message = "Evidence retention must be positive."
  }
}

variable "object_lock_enabled" {
  type = bool
}

variable "cluster_version" {
  type = string
}

variable "node_instance_types" {
  type = list(string)
}

variable "node_min_size" {
  type = number
}

variable "node_desired_size" {
  type = number
}

variable "node_max_size" {
  type = number

  validation {
    condition     = var.node_min_size <= var.node_desired_size && var.node_desired_size <= var.node_max_size
    error_message = "Node sizes must satisfy min <= desired <= max."
  }
}

variable "endpoint_public_access" {
  type = bool
}

variable "admin_cidrs" {
  type = list(string)

  validation {
    condition     = !contains(var.admin_cidrs, "0.0.0.0/0")
    error_message = "Do not allow the whole internet to reach the Kubernetes endpoint."
  }
}

variable "log_retention_days" {
  type = number
}

variable "security_log_retention_days" {
  type = number
}

variable "enable_eventing" {
  description = "Create MSK Serverless and the Glue schema registry"
  type        = bool
  default     = false
}

variable "enable_cache" {
  description = "Create ElastiCache Redis"
  type        = bool
  default     = false
}

variable "enable_pod_identity" {
  description = "Install the EKS Pod Identity Agent and grant the backend access to the evidence bucket"
  type        = bool
  default     = false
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
}

variable "redis_node_type" {
  description = "ElastiCache node type"
  type        = string
  default     = "cache.t4g.micro"
}

variable "redis_num_cache_clusters" {
  description = "Redis cache clusters (2+ enables Multi-AZ)"
  type        = number
  default     = 2
}

variable "tags" {
  type = map(string)
}
