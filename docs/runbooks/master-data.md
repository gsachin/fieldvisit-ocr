# Master Data Incident Runbook

## Overview
Owner: Master-data lead / Backend.

## First actions
Freeze conflicting writes and page the service owner.

## Diagnostics
Check reads, proposal queues, approval failures, duplicate detections and migration state.

## Recovery
Restore approved master-data snapshots and replay validated proposals in idempotent order.

## Rollback or replay
Rollback the deploy or import batch by recorded batch ID; do not replay unreviewed changes.

## Escalation
Escalate data divergence to architect, data owner and security.

## Communications
Notify master-data/operations owners and customer-facing teams for stale or wrong records.

## Evidence
Capture entity IDs, batch IDs, approval IDs, checksums and decision outcome.
