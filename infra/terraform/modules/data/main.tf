terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

resource "aws_kms_key" "db" {
  description             = "${var.name} PostgreSQL encryption"
  deletion_window_in_days = 30
  enable_key_rotation     = true

  tags = merge(var.tags, { Name = "${var.name}-db" })
}

resource "aws_kms_alias" "db" {
  name          = "alias/${var.name}-db"
  target_key_id = aws_kms_key.db.key_id
}

resource "aws_kms_key" "evidence" {
  description             = "${var.name} evidence object encryption"
  deletion_window_in_days = 30
  enable_key_rotation     = true

  tags = merge(var.tags, { Name = "${var.name}-evidence" })
}

resource "aws_kms_alias" "evidence" {
  name          = "alias/${var.name}-evidence"
  target_key_id = aws_kms_key.evidence.key_id
}

resource "aws_db_subnet_group" "main" {
  name       = "${var.name}-db"
  subnet_ids = var.private_subnet_ids

  tags = merge(var.tags, { Name = "${var.name}-db" })
}

resource "aws_db_instance" "main" {
  identifier = "${var.name}-db"

  engine         = "postgres"
  engine_version = var.db_engine_version
  instance_class = var.db_instance_class

  allocated_storage     = var.db_allocated_storage
  max_allocated_storage = var.db_max_allocated_storage
  storage_type          = "gp3"
  storage_encrypted     = true
  kms_key_id            = aws_kms_key.db.arn

  db_name  = var.db_name
  username = var.db_username

  manage_master_user_password = true

  multi_az                = var.multi_az
  backup_retention_period = var.backup_retention_days
  backup_window           = "18:00-19:00"
  maintenance_window      = "Sun:19:00-Sun:20:00"

  auto_minor_version_upgrade = true
  deletion_protection        = var.deletion_protection
  skip_final_snapshot        = var.skip_final_snapshot
  final_snapshot_identifier  = var.skip_final_snapshot ? null : "${var.name}-db-final"
  copy_tags_to_snapshot      = true
  apply_immediately          = false

  performance_insights_enabled    = var.performance_insights
  performance_insights_kms_key_id = var.performance_insights ? aws_kms_key.db.arn : null

  vpc_security_group_ids = [var.db_security_group_id]
  db_subnet_group_name   = aws_db_subnet_group.main.name
  publicly_accessible    = false

  tags = merge(var.tags, { Name = "${var.name}-db" })
}

resource "aws_s3_bucket" "evidence" {
  bucket_prefix       = "${var.name}-evidence-"
  object_lock_enabled = var.object_lock_enabled
  force_destroy       = false

  tags = merge(var.tags, { Name = "${var.name}-evidence" })
}

resource "aws_s3_bucket_versioning" "evidence" {
  bucket = aws_s3_bucket.evidence.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "evidence" {
  bucket = aws_s3_bucket.evidence.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.evidence.arn
    }
    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_public_access_block" "evidence" {
  bucket = aws_s3_bucket.evidence.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "evidence" {
  bucket = aws_s3_bucket.evidence.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "evidence" {
  bucket = aws_s3_bucket.evidence.id

  rule {
    id     = "evidence-retention"
    status = "Enabled"

    filter {}

    expiration {
      days = var.evidence_retention_days
    }

    noncurrent_version_expiration {
      noncurrent_days = 90
    }
  }
}

data "aws_iam_policy_document" "evidence" {
  statement {
    sid    = "DenyInsecureTransport"
    effect = "Deny"

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    actions = ["s3:*"]

    resources = [
      aws_s3_bucket.evidence.arn,
      "${aws_s3_bucket.evidence.arn}/*"
    ]

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "evidence" {
  bucket = aws_s3_bucket.evidence.id
  policy = data.aws_iam_policy_document.evidence.json
}

# --- Backend S3 access: EKS Pod Identity (IA14-02) ---

data "aws_iam_policy_document" "backend_evidence_assume" {
  count = var.enable_evidence_access ? 1 : 0

  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole", "sts:TagSession"]

    principals {
      type        = "Service"
      identifiers = ["pods.eks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "backend_evidence" {
  count              = var.enable_evidence_access ? 1 : 0
  name               = "${var.name}-backend-evidence"
  assume_role_policy = data.aws_iam_policy_document.backend_evidence_assume[0].json

  tags = merge(var.tags, { Name = "${var.name}-backend-evidence" })
}

data "aws_iam_policy_document" "backend_evidence" {
  count = var.enable_evidence_access ? 1 : 0

  statement {
    sid    = "ListEvidenceBucket"
    effect = "Allow"

    actions = ["s3:ListBucket"]

    resources = [aws_s3_bucket.evidence.arn]

    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["${var.evidence_key_prefix}/*"]
    }
  }

  statement {
    sid    = "ReadWriteEvidenceObjects"
    effect = "Allow"

    actions = [
      "s3:GetObject",
      "s3:PutObject",
      "s3:DeleteObject",
      "s3:AbortMultipartUpload",
      "s3:ListMultipartUploadParts"
    ]

    resources = ["${aws_s3_bucket.evidence.arn}/${var.evidence_key_prefix}/*"]
  }

  statement {
    sid    = "UseEvidenceKey"
    effect = "Allow"

    actions = [
      "kms:Decrypt",
      "kms:Encrypt",
      "kms:GenerateDataKey",
      "kms:DescribeKey"
    ]

    resources = [aws_kms_key.evidence.arn]
  }
}

resource "aws_iam_role_policy" "backend_evidence" {
  count  = var.enable_evidence_access ? 1 : 0
  name   = "${var.name}-backend-evidence"
  role   = aws_iam_role.backend_evidence[0].id
  policy = data.aws_iam_policy_document.backend_evidence[0].json
}

resource "aws_eks_pod_identity_association" "backend_evidence" {
  count           = var.enable_evidence_access ? 1 : 0
  cluster_name    = var.eks_cluster_name
  namespace       = var.backend_namespace
  service_account = var.backend_service_account
  role_arn        = aws_iam_role.backend_evidence[0].arn
}

# --- Eventing: MSK Serverless + Glue Schema Registry (ADR-017) ---

resource "aws_security_group" "eventing" {
  count       = var.enable_eventing ? 1 : 0
  name_prefix = "${var.name}-msk-"
  description = "MSK Serverless IAM SASL from the application"
  vpc_id      = var.vpc_id

  ingress {
    description     = "IAM SASL from application"
    from_port       = 9098
    to_port         = 9098
    protocol        = "tcp"
    security_groups = [var.app_security_group_id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = merge(var.tags, { Name = "${var.name}-msk" })
}

resource "aws_msk_serverless_cluster" "events" {
  count        = var.enable_eventing ? 1 : 0
  cluster_name = "${var.name}-events"

  vpc_config {
    subnet_ids         = var.private_subnet_ids
    security_group_ids = [aws_security_group.eventing[0].id]
  }

  client_authentication {
    sasl {
      iam {
        enabled = true
      }
    }
  }

  tags = merge(var.tags, { Name = "${var.name}-events" })
}

resource "aws_glue_registry" "events" {
  count         = var.enable_eventing ? 1 : 0
  registry_name = "${var.name}-events"
  description   = "Anita CloudEvents schemas"
  tags          = var.tags
}

# --- Cache: ElastiCache Redis for cache, quotas and realtime presence ---

resource "aws_security_group" "cache" {
  count       = var.enable_cache ? 1 : 0
  name_prefix = "${var.name}-cache-"
  description = "Redis from the application security group"
  vpc_id      = var.vpc_id

  ingress {
    description     = "Redis from application"
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [var.app_security_group_id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = merge(var.tags, { Name = "${var.name}-cache" })
}

resource "aws_elasticache_subnet_group" "cache" {
  count      = var.enable_cache ? 1 : 0
  name       = "${var.name}-cache"
  subnet_ids = var.private_subnet_ids
  tags       = merge(var.tags, { Name = "${var.name}-cache" })
}

resource "aws_elasticache_replication_group" "cache" {
  count                      = var.enable_cache ? 1 : 0
  replication_group_id       = "${var.name}-cache"
  description                = "Anita Redis for cache, quotas and realtime presence"
  engine                     = "redis"
  engine_version             = var.redis_engine_version
  node_type                  = var.redis_node_type
  num_cache_clusters         = var.redis_num_cache_clusters
  automatic_failover_enabled = var.redis_num_cache_clusters > 1
  multi_az_enabled           = var.redis_num_cache_clusters > 1
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  subnet_group_name          = aws_elasticache_subnet_group.cache[0].name
  security_group_ids         = [aws_security_group.cache[0].id]
  maintenance_window         = "sun:19:00-sun:20:00"
  snapshot_retention_limit   = 1
  apply_immediately          = false

  tags = merge(var.tags, { Name = "${var.name}-cache" })
}
