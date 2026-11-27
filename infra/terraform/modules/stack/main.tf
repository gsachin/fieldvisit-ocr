module "network" {
  source = "../network"

  name                    = var.name
  environment             = var.environment
  vpc_cidr                = var.vpc_cidr
  availability_zone_count = var.availability_zone_count
  single_nat_gateway      = var.single_nat_gateway
  enable_flow_logs        = var.enable_flow_logs
  flow_log_retention_days = var.log_retention_days
  tags                    = var.tags
}

module "data" {
  source = "../data"

  name                     = var.name
  environment              = var.environment
  private_subnet_ids       = module.network.private_subnet_ids
  db_security_group_id     = module.network.db_security_group_id
  db_instance_class        = var.db_instance_class
  db_allocated_storage     = var.db_allocated_storage
  db_max_allocated_storage = var.db_max_allocated_storage
  db_engine_version        = var.db_engine_version
  db_name                  = var.db_name
  db_username              = var.db_username
  multi_az                 = var.multi_az
  backup_retention_days    = var.backup_retention_days
  point_in_time_recovery   = var.point_in_time_recovery
  deletion_protection      = var.deletion_protection
  skip_final_snapshot      = var.skip_final_snapshot
  performance_insights     = var.performance_insights
  evidence_retention_days  = var.evidence_retention_days
  object_lock_enabled      = var.object_lock_enabled
  tags                     = var.tags
}

module "platform" {
  source = "../platform"

  name                   = var.name
  environment            = var.environment
  cluster_version        = var.cluster_version
  private_subnet_ids     = module.network.private_subnet_ids
  node_instance_types    = var.node_instance_types
  node_min_size          = var.node_min_size
  node_desired_size      = var.node_desired_size
  node_max_size          = var.node_max_size
  endpoint_public_access = var.endpoint_public_access
  admin_cidrs            = var.admin_cidrs
  tags                   = var.tags
}

module "observability" {
  source = "../observability"

  name                        = var.name
  environment                 = var.environment
  log_retention_days          = var.log_retention_days
  security_log_retention_days = var.security_log_retention_days
  tags                        = var.tags
}
