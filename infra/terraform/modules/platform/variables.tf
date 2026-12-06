variable "name" {
  description = "Resource name prefix"
  type        = string
}

variable "environment" {
  description = "Environment name"
  type        = string
}

variable "cluster_version" {
  description = "EKS Kubernetes version"
  type        = string
}

variable "private_subnet_ids" {
  description = "Private subnet IDs for the EKS control plane and nodes"
  type        = list(string)
}

variable "node_instance_types" {
  description = "Node instance types"
  type        = list(string)
}

variable "node_min_size" {
  description = "Minimum node count"
  type        = number
}

variable "node_desired_size" {
  description = "Desired node count"
  type        = number
}

variable "node_max_size" {
  description = "Maximum node count"
  type        = number
}

variable "endpoint_public_access" {
  description = "Expose the Kubernetes API endpoint publicly with restricted CIDRs"
  type        = bool
}

variable "admin_cidrs" {
  description = "CIDRs allowed to reach the public Kubernetes endpoint"
  type        = list(string)

  validation {
    condition     = !contains(var.admin_cidrs, "0.0.0.0/0")
    error_message = "Do not expose the Kubernetes endpoint to the whole internet."
  }
}

variable "enable_pod_identity" {
  description = "Install the EKS Pod Identity Agent add-on"
  type        = bool
  default     = false
}

variable "tags" {
  description = "Common resource tags"
  type        = map(string)
}
