# Reporting Incident Runbook

## Overview
Owner: Reporting / Backend. Covers reports, exports and catalogue projections.

## First actions
Pause exports/publication if data leakage or stale projection is suspected.

## Diagnostics
Check report success, generation time, catalogue sync age, export queue and authorization denials.

## Recovery
Regenerate reports from signed source data and rebuild the catalogue projection from a known snapshot.

## Rollback or replay
Rollback publication/deploy. Replay exports only once, scoped to the approved actor and idempotency key.

## Escalation
Escalate cross-tenant or cross-record disclosure to Security and DPO.

## Communications
Publish broad service impact only; notify customers through approved privacy/comms channels if required.

## Evidence
Capture report/export ID, source snapshot, actor ID, checksum, request ID and approval.
