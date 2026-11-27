# Completion Incident Runbook

## Overview
Owner: Service operations / Backend. Covers verification, completion and report generation.

## First actions
Disable completion if verification or report integrity is uncertain. Page service operations and security.

## Diagnostics
Check completion success, code-verification latency, report failures, verification key state and audit writes.

## Recovery
Issue a new code only through the approved delivery flow after key rotation or expiry. Restore report state from the snapshot/outbox.

## Rollback or replay
Rollback code/report deploys. Never replay or log a plaintext verification code.

## Escalation
Escalate suspected customer-code bypass or service-report tampering immediately.

## Communications
Notify affected field and operations teams without code or customer details.

## Evidence
Capture ticket ID, key ID, attempt/result, report/version ID and request ID. Exclude code values.
