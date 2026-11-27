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
