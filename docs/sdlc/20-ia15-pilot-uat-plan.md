> **Lens:** PO + QA + TPO · **Decided by:** PO (pilot acceptance), QA (UAT evidence), TPO (readiness) · **Inputs:** BRD §13, `architecture/pilot_plan.json`, `docs/build-brds/delta/44_Pilot_Plan_and_Device_Matrix_v1.0.md`, `15-r1.2-backlog.md`, `10-delivery-plan.md` · **Status:** DRAFT FOR APPROVAL · **Date:** 2026-12-05

# IA-15 — R1.2 Pilot and UAT Plan

**This plan extends the existing P0-30 pilot plan; it does not replace it.** The cohort, device matrix, exit metrics and stop rules come from `architecture/pilot_plan.json`. The R1.2 additions are the inventory, quotation/GST, customer PO/release and service-report scenarios.

## 1. Pilot outcome

Prove R1.2 in a real field workflow before production rollout: 10 engineers, at least 200 tickets over 10 working days, on 5 device profiles, with zero data loss, inventory variance < 3%, service-report compliance ≥ 98%, and no SEV1/SEV2 defect.

## 2. Scope

### In scope

| Area | R1.2 capability | UAT |
|---|---|---|
| Inventory | Part master, availability, barcode, material ledger/approval, negative-stock block | UAT-08, UAT-21, UAT-22 |
| Commercial | Quotation at site, GST split, PDF/email, register | UAT-23 |
| Commercial | Customer PO, parts release, exception path | UAT-24 |
| Completion | Close Job gate, service report, customer-held code | UAT-09, UAT-10, UAT-25, UAT-26 |
| Regression | Idempotency, role visibility, offline sync, ticket lifecycle | UAT-12, UAT-28, UAT-29 |
| Dashboard | Commercial register, inventory view, report download | UAT-30 (partial) |

### Out of scope for this pilot

- Website catalogue/privacy (UAT-11) — R3.
- Voice input (UAT-27) — R1.1/R2.
- Full reports/export/audit viewer (UAT-30) — R2; only the R1.2 register/report download is exercised.
- Billing/invoice/payment (FR-061) — D-06.
- Real customer PII; the pilot uses synthetic or approved test data only.

## 3. Entry gates

| Gate | Requirement | Owner | Evidence |
|---|---|---|---|
| G0 | Gate 0 GO (staging deploy + managed-cloud restore + re-score) | TPO/SRE | Gate 0 re-entry pack |
| D-03 | GST quotation/PO/service-report templates approved | Finance/service | Signed template |
| D-04 | Customer-code delivery channel confirmed (attempt/expiry policy already fixed: 5 attempts, 15 min, ADR-013; `DR-20` resolved) | Service ops/security | Decision record |
| D-05 | Part master, barcode, price/GST/HSN data approved | Stores/finance | Signed extract |
| OQ-08 | System-of-record split signed | PO/Finance | `13-m0-decision-pack.md` |
| Build | R1.2 modules deployed to staging; migrations applied | Backend | Deploy log |
| Clients | Android build with quote/barcode/availability/offline queue; dashboard pages | Android/dashboard | Build + smoke |
| NTF | Quotation/report/verification delivery works | Platform | Delivery log |
| Data | Synthetic seed or approved import dry-run with 0 unexplained rows | BA/TPO | Import report |
| Support | Incident bridge, rollback owner and on-call named | TPO | Rota |
| Devices | 5 device profiles provisioned; privacy notice accepted | QA/IT | Device matrix |

**No gate, no pilot.** A failed gate becomes a named blocker with owner/date; it is not waived silently.

## 4. Cohort and device matrix

| Item | Plan |
|---|---:|
| Engineers | 10 |
| Tickets | 200 (at least) |
| Duration | 10 working days |
| Devices | 5, rotated across engineers |
| Environment | Staging with synthetic/approved data |
| Gate | Gate A — pilot exit |

Device profiles from `architecture/pilot_plan.json`: Android 15/API 35, Android 14/34, Android 13/33, Android 12/31, Android 8/26 minimum. Named manufacturer/camera/storage variants must be recorded before provisioning; minimum API 26.

## 5. UAT scenario mapping

| UAT | Scenario | Priority | R1.2 relevance | Evidence |
|---|---|---|---|---|
| UAT-01…07 | Centre/equipment/ticket/approval regression | Must | Regression only | Existing automated coverage + pilot sample |
| UAT-08 | Material consumption and approval | Must | INV ledger | Ticket ID, transaction, balance |
| UAT-09 | Invalid/expired code | Must | CMP verification | Attempt log, lock state, reissue |
| UAT-10 | Successful completion | Must | CMP close/report | Ticket, report number, notifications |
| UAT-12 | Retry/idempotency | Must | All writes | Replay response, no duplicate |
| UAT-21 | Part availability and image | Must | INV availability | Screenshot, on-hand/proposed values |
| UAT-22 | Barcode scan | Must | INV barcode | Scan result, unknown-barcode state |
| UAT-23 | Quotation with GST | Must | COM quote/GST/PDF | Quote, GST split, PDF, delivery log |
| UAT-24 | PO and parts release | Must | COM release/INV | PO, release, blocked no-PO case |
| UAT-25 | Service report and photographs | Must | CMP report | PDF fields, photos, signatures/stamp |
| UAT-26 | Customer-held code | Must | CMP delivery | Delivery log, engineer view, verify/lock |
| UAT-28 | Role-based visibility | Must | Security | Role matrix screenshots |
| UAT-29 | Offline capture and sync | Must | Android | Offline queue, restart, sync, conflict |
| UAT-30 | Register/export/audit (partial) | Should | Dashboard | Register filter/export, audit sample |

## 6. R1.2 acceptance detail

### UAT-21 — Part availability and image
1. Engineer opens the material list for their location.
2. The list shows **New for replacement** and **Used/Collected** views, on-hand/proposed quantities and the part image.
3. Selecting a part auto-populates description, unit, price, GST and image.
**Pass:** values match the approved ledger; no free-text stock item is possible.

### UAT-22 — Barcode scan
1. Scan a valid part barcode; the correct part and availability appear in < 1 s p95.
2. Scan an unknown barcode; the app shows a not-found state with search/request-master-data and creates no stock item.
**Pass:** both paths work; duplicate barcode cannot exist in the master.

### UAT-23 — Quotation with GST
1. Create a quotation from the ticket with service/part lines.
2. Use an intra-state centre/GSTIN pair → CGST+SGST; an inter-state pair → IGST.
3. Issue the quote, generate the PDF and send it to the customer contact.
**Pass:** server totals in paise equal line values minus discount plus GST; PDF contains logo, GSTIN, HSN/SAC, tax split, amount in words, validity and signatory; the register shows the status and delivery log.

### UAT-24 — Customer PO and parts release
1. Record the customer PO number/date/value/GSTIN/PAN/lines/image against the issued quote.
2. Approve the quote and PO; release the quoted parts.
3. Repeat with no PO; release must be blocked unless an approved warranty/AMC exception with reason/approver exists.
**Pass:** release creates exactly one INV movement per line; no-PO release is blocked; the exception is audited.

### UAT-25 — Service report and photographs
1. Complete the visit with the service report and replacement photographs.
2. Close Job; verify the Service Report No., Ticket ID, CRM IDs, customer/equipment/contract/SW details, observations, parts/serials, status/reason, times and signatures/stamp.
**Pass:** one report number per completed ticket; PDF matches the approved template; reissue adds a version without changing the number.

### UAT-26 — Customer-held code
1. Request the code; the customer receives it through the agreed channel.
2. Confirm the engineer cannot see the code before entry.
3. Enter a wrong code to the configured limit; verify lock/reissue.
**Pass:** code is HMAC-only, delivery is logged, attempts/lock/reissue behave per BR-19/D-04, no raw code in logs/events.

## 7. Test data

| Data | Volume | Notes |
|---|---:|---|
| Centres | 20 | Synthetic; at least one intra-state and one inter-state GSTIN pair |
| Equipment | 30 | Mixed warranty/AMC/out-of-warranty; one unknown model |
| Materials | 30 | Barcode, price, GST, HSN, image, min level, serialised subset |
| Tickets | 40 | Breakdown, PMS, AMC, Survey, Installation; some without equipment |
| Quotations | 20 | Draft/Issued/Accepted/Rejected/Expired; discount thresholds |
| Customer POs | 10 | Valid, duplicate, mismatch, no-PO exception |
| Service reports | 20 | Complete/incomplete/under observation/parts awaited |
| Offline actions | 1,000 | Replay/restart/conflict |

No real customer PII, production contacts or live verification codes in staging or git. Use synthetic phone numbers in the reserved test range and mask evidence where needed.

## 8. Schedule

| Phase | Dates (indicative) | Activity |
|---|---|---|
| Entry review | 2027-04-16 | Gate review; device/account/training readiness |
| Training | 2027-04-19 → 04-23 | 10 engineers; R1.2 flows, GST, PO/release, report, offline |
| Pilot wave 1 | 2027-04-19 → 04-23 | 4 engineers, ≥80 tickets, inventory/quote/barcode |
| Pilot wave 2 | 2027-04-26 → 04-30 | 6 engineers, ≥120 tickets, PO/release/report/verification |
| Daily triage | Each day 17:00 IST | Defects, blockers, data-quality issues |
| Midpoint | 2027-04-23 | Stop/go check; fix or narrow scope |
| Exit review | 2027-04-30 | Metrics, evidence, Gate A decision |

The window aligns with the `10-delivery-plan.md` M4 pilot (2027-04-30). If Gate 0 or a decision slips, the window moves; it is not run on an unapproved environment.

## 9. Exit metrics

| Metric | Target | Source |
|---|---:|---|
| Completed tickets | ≥200 | Ticket events |
| Service-report compliance | ≥98% | Reports/tickets |
| Data-loss tickets | 0 | Sync/audit |
| Crash-free sessions | ≥99.5% | Android telemetry |
| Offline sync success | ≥99% | Sync log |
| P95 ticket-start latency | ≤2,000 ms | Client/API metrics |
| Open SEV1/SEV2 defects | 0 | Defect tracker |
| Owner-code fraud test | Pass | Security test |
| PII findings | 0 | PII scan/review |
| Inventory variance | <3% | Ledger vs count |
| Part-master hit rate | ≥95% | Material lines |
| Quotation GST accuracy | 100% sampled | Finance review |
| No-PO release block | 100% | COM/INV audit |

A missed metric is a named blocker with owner/date; it cannot be waived silently.

## 10. Roles and RACI

| Activity | PO | QA | Service Ops | Finance | Backend | Android | SRE | Security |
|---|---|---|---|---|---|---|---|---|
| Pilot scope/acceptance | A | R | C | C | I | I | I | C |
| Entry gates | C | R | C | C | C | C | R | C |
| UAT execution | C | A/R | R | C | C | C | I | C |
| Defect triage | C | A/R | C | C | R | R | C | C |
| Data/seed/import | C | C | R | C | R | I | I | I |
| Environment/rollback | I | C | I | I | C | I | A/R | C |
| Gate A decision | A | R | C | C | C | C | C | C |

## 11. Defect severity and stop rules

| Severity | Definition | Action |
|---|---|---|
| SEV1 | PII/code leak, data loss, wrong GST/PDF, unauthorized release, ledger corruption | Stop the pilot; fix; re-run the affected scenario |
| SEV2 | Must scenario blocked; workaround unsafe or lossy | Stop the scenario; fix before exit |
| SEV3 | Non-critical defect with a safe workaround | Fix before production; track |
| SEV4 | Cosmetic | Backlog |

Stop rules (from `pilot_plan.json`): any PII/verification-code leak; unapproved engineer self-verification; data loss/untraceable ticket or evidence mutation; open SEV1/SEV2; environment cannot be restored/rolled back. R1.2 adds wrong GST/PDF and unauthorized parts release.

## 12. Exit evidence package

- [ ] 200+ ticket IDs with device, scenario, timestamp and outcome.
- [ ] UAT-08/09/10/12/21…26/28/29 evidence attached.
- [ ] Inventory reconciliation and variance report.
- [ ] GST/PDF samples approved by Finance.
- [ ] PO/release and no-PO block evidence.
- [ ] Service-report compliance report.
- [ ] Offline replay/restart/conflict report.
- [ ] Defect list with severity/status.
- [ ] PII scan and security sign-off.
- [ ] Gate A decision record (GO/NO-GO, conditions, owner, date).

## 13. Risks and dependencies

| Risk / dependency | Impact | Mitigation | Owner |
|---|---|---|---|
| Gate 0 slips | Pilot cannot start | Close staging/restore; re-baseline | TPO/SRE |
| D-03/D-05/D-04 not signed | GST/part/verification tests blocked | Decision deadlines; escalate | PO/Finance |
| Android offline queue not ready | UAT-29 fails | R1.1 dependency; device build gate | Android lead |
| NTF delivery not ready | Quotation/code delivery fails | Platform delivery; service-desk fallback | Platform |
| Data quality/import | Wrong centres/materials | Dry-run + reconciliation | BA/TPO |
| Device availability | Cohort short | Provision 5 profiles early | QA/IT |
| Holiday/capacity | Schedule slip | Front-load training/entry review | TPO |
| Real PII in test data | Compliance breach | Synthetic data only; PII scan | Security |

## 14. Approval

| Approval | Name | Signature | Date |
|---|---|---|---|
| PO / scope and acceptance | | | |
| QA / UAT plan | | | |
| Service operations / pilot cohort | | | |
| Finance / GST templates | | | |
| TPO / readiness and dates | | | |
| Security / data and code policy | | | |

**Approval means:** the R1.2 pilot scope, cohort, schedule, UAT scenarios and exit metrics are accepted. It does not approve Gate 0, the ADRs or the M0 business decisions.
