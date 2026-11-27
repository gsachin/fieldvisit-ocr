# Commercial Incident Runbook

## Overview
Owner: Finance / Backend. Covers quotation, PO and release operations.

## First actions
Stop approvals/releases if price, discount or release authority is uncertain.

## Diagnostics
Check quote success, PDF generation, approval state, GST snapshots and duplicate releases.

## Recovery
Restore approved commercial records and regenerate documents from the signed snapshot.

## Rollback or replay
Rollback the deployment or import. Replay a commercial event only with an unchanged idempotency key and approver.

## Escalation
Escalate financial mismatch or unauthorized approval to finance and security.

## Communications
Use approved finance/business channels and status page only for broad service impact.

## Evidence
Capture quote/PO ID, approver ID, version, signed snapshot hash and request ID.
