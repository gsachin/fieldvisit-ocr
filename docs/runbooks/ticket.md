# Ticket Incident Runbook

## Overview
Owner: Backend / Service operations.

## First actions
Page on-call and stop new state transitions if audit or status integrity is uncertain.

## Diagnostics
Check ticket request success, transition failures, event ordering, idempotency conflicts and audit writes.

## Recovery
Restore the last consistent snapshot and replay only deduplicated ticket events.

## Rollback or replay
Use deployment rollback for code faults; replay outbox/event records once and verify aggregate state.

## Escalation
Escalate malicious status change or evidence fraud to security and service operations.

## Communications
Update affected field teams and managers without exposing customer or verification data.

## Evidence
Preserve ticket ID, state, actor ID, request ID, event ID and checksum.
