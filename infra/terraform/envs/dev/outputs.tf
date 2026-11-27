output "vpc_id" {
  value = module.stack.vpc_id
}

output "db_endpoint" {
  value = module.stack.db_endpoint
}

output "db_master_user_secret_arn" {
  value     = module.stack.db_master_user_secret_arn
  sensitive = true
}

output "evidence_bucket" {
  value = module.stack.evidence_bucket
}

output "cluster_name" {
  value = module.stack.cluster_name
}

output "cluster_endpoint" {
  value = module.stack.cluster_endpoint
}

output "alert_topic_arn" {
  value = module.stack.alert_topic_arn
}
