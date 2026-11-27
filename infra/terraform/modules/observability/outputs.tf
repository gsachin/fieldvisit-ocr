output "application_log_group" {
  value = aws_cloudwatch_log_group.application.name
}

output "security_log_group" {
  value = aws_cloudwatch_log_group.security.name
}

output "alert_topic_arn" {
  value = aws_sns_topic.alerts.arn
}

output "logs_kms_key_arn" {
  value = aws_kms_key.logs.arn
}
