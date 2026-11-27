---
title: "Incident Response and Disaster Recovery Runbooks"
subtitle: "Anita Field Service Platform — severity, escalation, failover, restore, communications and evidence"
author: "SRE / Security"
date: "Version 1.0 · 26 November 2026"
subject: "P0-27 incident response and tiered disaster recovery"
keywords: "incident, SEV1, SEV2, on-call, DR, failover, restore, CERT-In, DPDP"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-41-IRDR |
| Document version | 1.0 |
| Status | Implemented — runbook baseline and checker; live on-call and regional failover remain external activation |
| Date | 26 November 2026 |
| Owner | SRE / Security |
| Scope | Severity, incident roles, communications, forensics, service runbooks, tiered restore and evidence |
| Manifest | `architecture/incident_response.json` |
| Checker | `scripts/check_incident_runbooks.py` |
| Runbooks | `docs/runbooks/*.md` |
| Related | Docs 27, 36, 37, 39, 40; Control Book §6.7, §9.2 |

# 1. Outcome

P0-27 adds executable incident policy and reviewable service/DR procedures:

```text
SLO/alert -> acknowledge -> declare severity -> incident commander
          -> diagnose -> contain -> recover -> reconcile -> communicate
          -> preserve evidence -> PIR within 5 business days
```

The assets do not claim live on-call, DNS, regional traffic or cloud restore has been activated. Those actions require client accounts and approved cloud decisions.

# 2. Severity and acknowledgement

| Severity | Definition | Acknowledgement |
|---|---|---:|
| SEV1 | Customer/data outage or severe safety, financial or regulatory impact | 15 minutes |
| SEV2 | Major degradation affecting multiple users/workflows | 60 minutes |
| SEV3 | Limited impact with workaround | 240 minutes |
| SEV4 | Minor issue without material operational impact | 1440 minutes |

SEV1 uses immediate incident-commander, security and business-owner participation. SEV2 uses service owner, platform on-call and communications. SEV3/SEV4 use normal service and follow-up processes.

# 3. Incident roles

| Role | Responsibility |
|---|---|
| Incident commander | Declare severity, set command, approve containment and drive timeline |
| Service owner | Diagnose and recover the affected service |
| Platform on-call | Infrastructure, ingress, cluster, database and deployment actions |
| Security | Forensics, credential/key isolation, breach/regulatory assessment |
| Communications | Status page, customer/business updates and approved wording |
| Business owner | Operational priority, customer impact and release risk acceptance |

# 4. Communications

- Incident channel: `#anita-incidents`.
- Status page: approved public URL or explicit external placeholder until DNS exists.
- On-call bridge: approved incident bridge or placeholder until vendor selection.
- Cadence: SEV1 15 minutes, SEV2 60 minutes, SEV3 daily, SEV4 weekly.
- No secrets, verification codes, customer PII or evidence contents in incident channels or status pages.

# 5. Regulatory and forensics

- CERT-In: initial legally directed notification review within 6 hours.
- DPDP: counsel/DPO determines notification scope and timing; no unsupported public claim is made.
- Security logs: retain for 180 days as the Control Book baseline.
- Preserve request IDs, actor IDs, entity IDs, event IDs, backups, release revisions and chain of custody.
- Post-incident review occurs within five business days with owner and due date for each action.

# 6. Service runbooks

Runbooks exist for IAM, gateway, submissions, documents, master data, tickets, inventory, commercial, completion, notifications, reporting and audit. Each runbook has overview, first actions, diagnostics, recovery, rollback/replay, escalation, communications and evidence sections.

`docs/runbooks/disaster-recovery.md` defines tier activation, restore, failback and evidence. Alert labels map to service runbooks in the SLO manifest and Prometheus rules.

# 7. Tiered disaster recovery

| Tier | Services/data | RPO | RTO |
|---|---|---:|---:|
| 1 | IAM, GW, SUB, DOC, MST, TKT, INV, CMP, NTF, AUD | 5 min | 2 h |
| 2 | COM, RPT | 1 h | 8 h |
| 3 | DOC evidence | 15 min | 4 h |

Tier 1 restore uses cross-region PITR/backup after managed services exist. Tier 2 restores commercial/reporting with outbox/projection replay. Tier 3 restores versioned, locked evidence objects and hashes.

# 8. Failover and failback

1. Declare incident and obtain two-person production approval.
2. Freeze writes and identify the recovery target.
3. Restore backup/PITR/object versions in the recovery region.
4. Validate migrations, row counts, checksums and application smoke.
5. Switch DNS/TLS/ingress credentials only after Security/Platform approval.
6. Monitor for 30 minutes and reconcile queues/outbox/idempotency.
7. Fail back under controlled traffic return and record reconciliation and evidence.

This runbook deliberately excludes DNS and cloud commands: no provider-specific action may claim execution without the client environment.

# 9. Rollback and replay

Rollback Helm/chart/application revisions for code defects. For database restore, no replay can precede reconciliation. Reproduce side effects only with unchanged idempotency key, actor scope and deduplication window. Notification, report and commercial events require service-specific approval and audit evidence.

# 10. Quarterly exercise

Run a tabletop every quarter covering at least:

- SEV1 database outage and PITR;
- object/evidence loss and cross-region restore;
- credential compromise and break-glass;
- notification or queue replay;
- CERT-In/DPDP/legal escalation;
- DNS/TLS/ingress failover and failback.

Capture participants, decisions, actual RPO/RTO, gaps, actions and sign-off.

# 11. Verification

P0-27 evidence includes:

- a checked incident manifest;
- 11 service runbooks plus one DR runbook;
- severity, role, communication and regulatory targets;
- tier RPO/RTO targets;
- 5 runbook/checker tests;
- CI validation of the runbook manifest and required sections.

**Status:** P0-27 completes the incident and DR procedure baseline. Managed-cloud activation, live on-call and a managed restore tabletop remain external activation work.
