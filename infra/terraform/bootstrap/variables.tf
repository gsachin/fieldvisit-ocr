variable "region" {
  description = "AWS India region for Terraform state"
  type        = string
  default     = "ap-south-1"

  validation {
    condition     = contains(["ap-south-1", "ap-south-2"], var.region)
    error_message = "Use an India region: ap-south-1 or ap-south-2."
  }
}

variable "state_bucket_name" {
  description = "Globally unique S3 bucket for Terraform state"
  type        = string
}

variable "lock_table_name" {
  description = "DynamoDB table for Terraform state locking"
  type        = string
  default     = "anita-tfstate-lock"
}

variable "tags" {
  description = "Common resource tags"
  type        = map(string)
  default = {
    service     = "anita-platform"
    environment = "bootstrap"
    owner       = "platform"
    cost_centre = "ANITA-PLATFORM"
  }
}
