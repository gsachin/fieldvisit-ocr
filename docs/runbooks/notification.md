# Notification Incident Runbook

## Overview
Owner: Platform / Notifications.

## First actions
Pause dispatch, page platform notifications, and identify provider/outbox scope.

## Diagnostics
Check delivery success, oldest pending age, provider health, DLQ and template version.

## Recovery
Resume dispatch with bounded concurrency after retry policy and recipient scope are validated.

## Rollback or replay
Replay only deduplicated outbox rows. Suppress verification-code or PII-bearing payloads in debug logs.

## Escalation
Escalate wrong-recipient, provider breach or bulk leakage to security and privacy owners.

## Communications
Update operations and affected business owner; avoid recipient-specific details on status page.

## Evidence
Record outbox ID, template ID, provider status, recipient reference and delivery receipt; not phone/code/address values.
