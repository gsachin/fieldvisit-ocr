---
title: "Pilot Plan and Device Matrix"
subtitle: "Anita Field Service Platform — 10 engineers, 200 tickets and exit metrics"
author: "QA / Android"
date: "Version 1.0 · 27 November 2026"
subject: "P0-30 pilot readiness plan"
keywords: "pilot, UAT, device matrix, Android, tickets, exit metrics"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-44-PILOT |
| Document version | 1.0 |
| Status | **Plan complete — pilot not executed** |
| Date | 27 November 2026 |
| Owner | QA / Android lead |
| Plan | `architecture/pilot_plan.json` |
| Checker | `scripts/check_pilot_plan.py` |
| Scope | 10 engineers, 200 tickets, 5 devices, 10-day plan, exit metrics and stop rules |
| Related | Docs 22–23, 27–29, 42–43; Gate A/R11-11 |

# 1. Outcome

P0-30 produces an executable pilot readiness plan. It does not claim that devices were purchased, a staging environment exists or the 200-ticket pilot ran.

```text
entry gates -> provision 5 devices -> train 10 engineers
            -> execute 200 tickets -> collect evidence
            -> apply exit metrics -> Gate A decision
```

Gate 0 remains NO-GO until external decisions and staging/managed-cloud evidence are closed.

# 2. Pilot cohort

| Item | Plan |
|---|---:|
| Engineers | 10 |
| Tickets | 200 |
| Duration | 10 working days |
| Devices | 5, with rotation/account coverage |
| Environment | Staging |
| Gate | Gate A — R1.1 process parity |

# 3. Device matrix

| ID | Profile | API | RAM | Network | Role |
|---|---|---:|---:|---|---|
| DEV-01 | Mid-range Android 15 | 35 | 8 GB | 4G | Primary capture/sync |
| DEV-02 | Mid-range Android 14 | 34 | 6 GB | 4G/Wi-Fi | Camera/OCR/evidence |
| DEV-03 | Mid-range Android 13 | 33 | 6 GB | 4G | Offline queue/retry |
| DEV-04 | Mid-range Android 12 | 31 | 4 GB | 4G/Wi-Fi | Low-storage/degraded network |
| DEV-05 | Minimum supported Android 8 profile | 26 | 3 GB | Wi-Fi/4G | Minimum SDK/compatibility/recovery |

The profiles are planning targets. Named manufacturer, camera and storage variants must be captured before procurement; no specific brand is assumed.

# 4. Pilot scenarios

1. Centre capture, OCR and duplicate check.
2. Equipment capture and nameplate OCR.
3. Ticket creation, assignment and start visit.
4. Offline queue pause, retry and conflict.
5. Material proposal and approval.
6. Completion evidence and customer-held code.
7. Service report and feedback.
8. Permission denial, low storage, camera failure and network loss.
9. Session expiry, 401 clear and re-login.

# 5. Entry gates

- Gate 0 re-entry criteria remain open until external decisions and staging activation close.
- D-01, D-02, D-04 and D-07 are signed.
- Staging deploy and smoke pass.
- Managed RDS/S3 restore evidence or a dated accepted remediation exists.
- Customer-held verification delivery is implemented.
- Device profiles are provisioned and privacy notices/consent are accepted.
- Support, incident bridge and rollback owner are named.

# 6. Exit metrics

| Metric | Exit target | Rule |
|---|---:|---|
| Completed tickets | 200 | At least |
| Service-report compliance | 98% | At least |
| Data-loss tickets | 0 | Exactly |
| Crash-free sessions | 99.5% | At least |
| Offline sync success | 99% | At least |
| P95 ticket-start latency | 2,000 ms | At most |
| Open SEV1/SEV2 defects | 0 | Exactly |
| Owner-code fraud test | Pass | Exactly true |
| PII findings | 0 | Exactly |

Pilot evidence must include ticket IDs, device ID, scenario, timestamp, outcome, defect link and synthetic or approved test data. No real customer PII is required for the plan and no real PII should enter git.

# 7. Stop rules

- Any PII or verification-code leak.
- Any unapproved engineer self-verification path.
- Any data loss or untraceable ticket/evidence mutation.
- Open SEV1 or SEV2 defect.
- Pilot environment cannot be restored or rolled back.

# 8. Evidence and governance

At close, QA owns the pilot report and the Product Owner owns the Gate A decision. Android, Backend, Security and SRE provide scenario evidence and defects. A failed exit metric is not waived silently; it becomes a named blocker with owner and due date.

# 9. Verification

P0-30 evidence includes:

- a checked JSON pilot plan;
- a five-device matrix with minimum API 26;
- 10 engineers and 200 tickets;
- nine exit/scenario metrics;
- entry gates and stop rules;
- five checker tests.

**Status:** P0-30 completes the Phase 0 pilot planning task. Execution, hardware procurement and an executed ticket cohort remain external and must be completed after Gate 0 re-entry.
