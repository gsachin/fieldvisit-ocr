output "db_endpoint" {
  value = aws_db_instance.main.endpoint
}

output "db_name" {
  value = aws_db_instance.main.db_name
}

output "db_master_user_secret_arn" {
  value     = try(aws_db_instance.main.master_user_secret[0].secret_arn, null)
  sensitive = true
}

output "db_kms_key_arn" {
  value = aws_kms_key.db.arn
}

output "evidence_bucket" {
  value = aws_s3_bucket.evidence.bucket
}

output "evidence_bucket_arn" {
  value = aws_s3_bucket.evidence.arn
}

output "evidence_kms_key_arn" {
  value = aws_kms_key.evidence.arn
}

output "backend_evidence_role_arn" {
  description = "Pod Identity role ARN for backend evidence access, when enabled"
  value       = try(aws_iam_role.backend_evidence[0].arn, null)
}

output "msk_bootstrap_brokers_sasl_iam" {
  description = "MSK Serverless IAM SASL bootstrap brokers, when eventing is enabled"
  value       = try(aws_msk_serverless_cluster.events[0].bootstrap_brokers_sasl_iam, null)
}

output "schema_registry_arn" {
  description = "Glue Schema Registry ARN, when eventing is enabled"
  value       = try(aws_glue_registry.events[0].arn, null)
}

output "redis_primary_endpoint" {
  description = "Redis primary endpoint, when cache is enabled"
  value       = try(aws_elasticache_replication_group.cache[0].primary_endpoint_address, null)
}

output "redis_port" {
  description = "Redis port, when cache is enabled"
  value       = try(aws_elasticache_replication_group.cache[0].port, null)
}
