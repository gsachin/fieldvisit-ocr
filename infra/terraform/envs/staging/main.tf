terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  backend "s3" {}
}

provider "aws" {
  region = var.region

  default_tags {
    tags = var.tags
  }
}

module "stack" {
  source = "../../modules/stack"

  name                        = var.name
  environment                 = var.environment
  region                      = var.region
  vpc_cidr                    = var.vpc_cidr
  availability_zone_count     = var.availability_zone_count
  single_nat_gateway          = var.single_nat_gateway
  enable_flow_logs            = var.enable_flow_logs
  db_instance_class           = var.db_instance_class
  db_allocated_storage        = var.db_allocated_storage
  db_max_allocated_storage    = var.db_max_allocated_storage
  db_engine_version           = var.db_engine_version
  db_name                     = var.db_name
  db_username                 = var.db_username
  multi_az                    = var.multi_az
  backup_retention_days       = var.backup_retention_days
  point_in_time_recovery      = var.point_in_time_recovery
  deletion_protection         = var.deletion_protection
  skip_final_snapshot         = var.skip_final_snapshot
  performance_insights        = var.performance_insights
  evidence_retention_days     = var.evidence_retention_days
  object_lock_enabled         = var.object_lock_enabled
  cluster_version             = var.cluster_version
  node_instance_types         = var.node_instance_types
  node_min_size               = var.node_min_size
  node_desired_size           = var.node_desired_size
  node_max_size               = var.node_max_size
  endpoint_public_access      = var.endpoint_public_access
  admin_cidrs                 = var.admin_cidrs
  log_retention_days          = var.log_retention_days
  security_log_retention_days = var.security_log_retention_days
  enable_pod_identity         = var.enable_pod_identity
  tags                        = var.tags
}
