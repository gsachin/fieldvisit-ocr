# Submissions Incident Runbook

## Overview
Owner: Backend / Extraction. Covers submission intake and OCR/LLM extraction.

## First actions
Page on-call, stop provider routing if unsafe, and preserve accepted submission IDs.

## Diagnostics
Check submit/extraction success, queue age, provider health and validation repair rates.

## Recovery
Switch to a safe provider/manual entry, reduce concurrency and restore last-known extraction model/policy.

## Rollback or replay
Replay only de-duplicated submissions through the idempotency scope. Do not resend customer PII or credentials.

## Escalation
Security for prompt/data leakage; document/privacy owner for evidence exposure.

## Communications
State customer impact and ETA; update until extraction backlog is below objective.

## Evidence
Store submission ID, provider status, prompt/model version, repair count and request ID; not OCR text or secrets.
