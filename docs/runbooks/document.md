# Document Incident Runbook

## Overview
Owner: Document lead / Security. Covers evidence upload, AV/CDR, storage and retrieval.

## First actions
Quarantine new uploads and stop signed or public delivery if malware or access leakage is suspected.

## Diagnostics
Check AV/CDR health, upload/retrieval success, storage errors, object versions and authorization denials.

## Recovery
Restore clean objects from known-good versions, rotate compromised credentials and reapply private ACL/policy.

## Rollback or replay
Rollback storage policy or pipeline release. Reprocess pending uploads only through AV/CDR and idempotent attachment IDs.

## Escalation
Escalate any infected evidence or cross-record access to Security and the incident commander.

## Communications
Limit detail to approved incident channel and status updates; never share evidence contents.

## Evidence
Preserve hashes, scan verdict, quarantine ID, policy revision and chain-of-custody owner.
