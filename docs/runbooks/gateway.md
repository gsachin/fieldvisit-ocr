# Gateway Incident Runbook

## Overview
Owner: Platform lead. Covers ingress, WAF, routing and workload traffic.

## First actions
Acknowledge the page and compare edge availability, 5xx, latency and upstream health.

## Diagnostics
Check ingress logs, pod readiness, upstream targets, TLS/certificate expiry and WAF blocks.

## Recovery
Drain affected targets, roll back the gateway/Helm revision and restore known-good route policy.

## Rollback or replay
Use the release rollback action; replay only idempotent requests and preserve `Idempotency-Key` scope.

## Escalation
Page security for auth bypass or traffic spoofing; page service owner for upstream failure.

## Communications
Post start, impact, mitigation and next update in the incident channel/status page.

## Evidence
Capture route, status, request ID, WAF rule ID and rollback revision. Never capture authorization headers or cookies.
