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

variable "tags" {
  type = map(string)
}
