# Audit Incident Runbook

## Overview
Owner: Security / Audit. Protect tamper-evidence and review records.

## First actions
Stop audit retention or pipeline changes only as two-person authorized. Preserve immutable copies and the incident timeline.

## Diagnostics
Check audit success, query success, storage lag, actor/request coverage and integrity checks.

## Recovery
Restore audit storage, rotate write identity and replay only verified append-only events.

## Rollback or replay
Rollback the collector, not the audit source. Never rewrite or delete rows to hide an incident.

## Escalation
Escalate missing/tampered audit evidence to the incident commander and legal/security.

## Communications
Share only high-level impact externally; keep exact records restricted.

## Evidence
Record audit write/query IDs, storage checksum, actor/request IDs and approver identities.
