output "region" {
  value = var.region
}

output "vpc_id" {
  value = module.network.vpc_id
}

output "private_subnet_ids" {
  value = module.network.private_subnet_ids
}

output "app_security_group_id" {
  value = module.network.app_security_group_id
}

output "db_endpoint" {
  value = module.data.db_endpoint
}

output "db_master_user_secret_arn" {
  value     = module.data.db_master_user_secret_arn
  sensitive = true
}

output "evidence_bucket" {
  value = module.data.evidence_bucket
}

output "cluster_name" {
  value = module.platform.cluster_name
}

output "cluster_endpoint" {
  value = module.platform.cluster_endpoint
}

output "cluster_certificate_authority_data" {
  value     = module.platform.cluster_certificate_authority_data
  sensitive = true
}

output "alert_topic_arn" {
  value = module.observability.alert_topic_arn
}

output "application_log_group" {
  value = module.observability.application_log_group
}
