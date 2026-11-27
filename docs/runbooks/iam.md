# IAM Incident Runbook

## Overview
Owner: IAM lead / Security. Protect login, role and session integrity.

## First actions
Page on-call, disable affected login or role path, and preserve the incident timeline.

## Diagnostics
Check login success SLO, auth logs, 401/403 ratio and recent role or revocation changes.

## Recovery
Rotate exposed signing/session credentials, revoke sessions and restore the last known-good identity policy. Never log a token or password.

## Rollback or replay
Rollback the identity deploy or policy in the release system. Replay no authentication mutation; reissue sessions only after validation.

## Escalation
Escalate to security and data/privacy owners for account takeover or credential exposure.

## Communications
Update the incident channel every 15 minutes for SEV1 or hourly for SEV2.

## Evidence
Keep request IDs, actor IDs, role changes, revoke counts and approver IDs; exclude PII and secret values.
