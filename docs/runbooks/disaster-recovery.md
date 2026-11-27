# Disaster Recovery Runbook

## Overview
Primary India region is `ap-south-1`; production backup region is `ap-south-2`. Tier 1 targets RPO 5 minutes/RTO 2 hours, Tier 2 1 hour/8 hours and Tier 3 15 minutes/4 hours.

## Activation
1. Declare the incident and name an incident commander.
2. Confirm region/database/object-store scope and current recovery point.
3. Obtain two-person approval for production failover or restore.
4. Open a timeline, freeze destructive writes and preserve evidence.

## Tier 1 restore
Restore IAM, GW, SUB, DOC, MST, TKT, INV, CMP, NTF and AUD from cross-region PITR/backup. Promote only after row counts, checksums, migration state and application smoke pass.

## Tier 2 restore
Restore COM and RPT from their cross-region backup, then replay approved outbox or projection steps. Deduplication must cover backup RPO plus outbox retention.

## Tier 3 restore
Restore DOC evidence from versioned, replicated object storage with object lock. Verify object hashes and deny public access before service availability.

## Failback
Keep the restored region isolated until data reconciliation completes. Validate DNS/TLS, credentials, queues and idempotency, then execute controlled traffic return and monitor 30-minute stability.

## Evidence
Record backup ID, recovery target, restore duration, RPO/RTO, row counts/checksums, approvers, failed checks and cleanup. Retain security logs for 180 days.
