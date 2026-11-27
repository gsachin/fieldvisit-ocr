# Inventory Incident Runbook

## Overview
Owner: Inventory lead / Backend.

## First actions
Disable affected stock movement, page inventory and backend owners, and freeze adjustments.

## Diagnostics
Check movement success, duplicate balances, ledger entries, approval state and reconciliation.

## Recovery
Restore the ledger snapshot and apply signed correction or approved adjustment after reconciliation.

## Rollback or replay
Replay movements only if the idempotency key and actor scope are unchanged.

## Escalation
Escalate unexplained negative stock or cost mismatch to finance and security.

## Communications
Notify inventory and finance owners; do not publish quantities to a public status page.

## Evidence
Record movement ID, material ID, before/after balance, approval ID and audit request ID.
