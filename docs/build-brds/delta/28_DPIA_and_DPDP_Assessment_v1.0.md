---
title: "DPIA and DPDP Assessment"
subtitle: "Anita Field Service Platform — data flows, purposes, retention, rights and privacy risks"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Data Protection Impact Assessment and DPDP readiness assessment"
keywords: "DPIA, DPDP, privacy, data protection, retention, DSR, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-28-DPIA |
| Document version | 1.0 |
| Status | **Assessment complete — DPO/legal sign-off pending** |
| Date | 26 November 2026 |
| Owner | Security / DPO |
| Scope | Customer/centre contacts, equipment, visits, evidence, commercial records, users, voice/GPS and website |
| Registers | [`privacy/data_processing_register_v1.0.csv`](privacy/data_processing_register_v1.0.csv), [`privacy/dpia_risk_register_v1.0.csv`](privacy/dpia_risk_register_v1.0.csv) |
| Checksums | Processing: `8228c17b5df8ab83990a7d875769b404dbe4ec8200cc58011efa681ae533da47`; DPIA: `6d4602a3f3b43cff31944d9e702a29b72f6e0e49e80e3bfbf6d6c1b22659109d` |
| Related | [Threat Model](27_Threat_Model_v1.0.md), [Security and Legal Review](13_ADR_Security_Legal_Review_v1.0.md), [Control Book](06_Production_Readiness_Control_Book_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | 14 processing activities, 14 privacy risks, data flows, DSR/breach/retention assessment |

---

# 1. Outcome

The DPIA is complete as an **assessment**, not a legal approval.

| Measure | Result |
|---|---:|
| Processing activities | 14 |
| Privacy risks | 14 |
| High | 8 |
| Medium | 6 |
| Critical | 0 |
| Open risks | 14 |
| Accepted high risks | **0** |

**Key position:**

- **T-01 / DP-05** — customer verification code must be customer-held; the current engineer-issued code path is not privacy-compliant for proof of acceptance.
- **DP-06 / DP-11** — marketing, voice and optional GPS need separate, withdrawable consent; service messages need a contract/notice basis.
- **DP-01 / DP-04 / DP-06** — OCR/LLM, SMS/WhatsApp and PDF providers require DPA, residency, no-training and exit terms before pilot.
- **DP-10 / DP-13** — audit/import logs can contain customer identifiers; access must be role-scoped and retained under the audit schedule.
- **DP-12** — the website/enquiry/analytics flow is R3 and requires a separate privacy review.

No high risk is accepted. DPO/legal sign-off is required before pilot.

---

# 2. Roles and scope

| Role | Position (to confirm with counsel) |
|---|---|
| **Anita** | Data fiduciary for customer, centre, equipment, visit and employee data |
| **OCR/LLM, geocoder, SMS, email, WhatsApp, push, hosting/observability** | Data processors/subprocessors under DPA |
| **Field engineer / manager / master data / inventory / finance / admin** | Authorised users; access limited by role and record |
| **Customer/centre contact** | Data principal; receives the verification code and service documents |
| **Website visitor** | Data principal for enquiry/analytics data (R3) |

**Out of scope:** children's data (not intentionally collected), employee HR records beyond platform access, and inbound WhatsApp conversations (withdrawn).

---

# 3. Data-flow map

```text
Customer / field engineer
        │  capture, OCR text, photos, GPS, voice
        ▼
Android + Keystore ──TLS──► Gateway ──► SUB / MST / TKT / INV / COM / CMP
        │                                      │
        │                                      ├─ DOC + object storage (evidence, reports)
        │                                      ├─ OCR/LLM + geocoder providers
        │                                      └─ NTF ──► SMS / email / WhatsApp / push
        │
Dashboard user ──TLS──► Next.js BFF ──► Gateway ──► services
        │
Customer ◄── SMS/email/WhatsApp ── NTF (code, quotation, report link)
        │
Website visitor ──TLS──► CDN/CMS ──► RPT catalogue projection (public fields only)
```

Every arrow is a transfer boundary. The receiving system must have a purpose, access role, retention class and processor/DPA status.

---

# 4. Processing activities

The full 14-row register is in the CSV. Summary:

| ID | Activity | Personal data | Purpose | Retention |
|---|---|---|---|---|
| DP-01 | Field capture + OCR/LLM | Contact, address, equipment, OCR text, photos | Create/validate records | Evidence 7y; transcript 90d; audio 30d |
| DP-02 | GPS/location | Coordinates, accuracy, time | Service proof/routing | 1y |
| DP-03 | Ticket/visit | Contact, site, equipment, job status | Service delivery | 8y |
| DP-04 | Service report/evidence | IDs, photos, signature/stamp, PDF | Completion proof | Report 8y; evidence 7y |
| DP-05 | Verification code | Phone/email, hashed code, delivery | Customer acceptance | Code 15m; delivery 90d |
| DP-06 | Notifications | Phone/email, ticket, delivery status | Service updates | Payload 90d; logs 90/180d |
| DP-07 | Quotation/PO | Contact, GSTIN, PAN, lines, PO | Commercial/tax | 8y |
| DP-08 | Inventory | Part, serial, ticket, price | Stock/warranty | 8y |
| DP-09 | Dashboard users | Name, phone, role, team, sign-in | Access control | Employment + 1y; security 180d |
| DP-10 | Audit/security logs | Actor, request ID, IP, action | Security/non-repudiation | Audit 8y; security 180d; app 90d |
| DP-11 | Voice/transcript | Audio, transcript, speaker/time | Observations | Transcript 90d; audio 30d |
| DP-12 | Website/enquiry | Contact, message, analytics | Enquiry/marketing | Enquiry 1y; analytics 90d |
| DP-13 | Master-data import/export | Centre, address, equipment, contact | Migration | Per record; import log 8y |
| DP-14 | Address master | Address, PIN, locality, coordinates | Dispatch/records | 8y |

**Minimisation position:** capture only fields needed for the visit, document or statutory record. Voice is default off. Marketing is separate from service messages. GPS is optional where the service can be proven another way.

---

# 5. DPDP principles assessment

| Principle | Current position | Gap / action | Status |
|---|---|---|---|
| Lawful basis and notice | Service contract/consent; notice text not signed | DPO/legal notice; purpose-specific consent; UI copy | **Open** |
| Purpose limitation | Purposes recorded per activity | Enforce purpose tags; no marketing reuse | **Open** |
| Data minimisation | Field list; voice optional | Remove unused fields; default off for voice/analytics | **Partial** |
| Accuracy | Correction request and duplicate matching | Merge workflow; DSR correction | **Partial** |
| Storage limitation | Retention table in control book | Deletion across DB/object/backup/event | **Open** |
| Security safeguards | TLS, RBAC, audit, Keystore, encryption plan | AV/CDR, log redaction, DLP, key rotation | **Partial** |
| Breach notification | CERT-In 6h/DPB process specified | Runbook, tabletop, contacts | **Open** |
| Data-principal rights | DSR workflow specified (30 days) | Identity verification, request log, exceptions | **Open** |
| Grievance/DPO | DPO not named/published | Appoint and publish; grievance channel | **Open** |
| Consent withdrawal | Voice/marketing withdrawal specified | UI and provider opt-out tested | **Open** |
| Cross-border | India primary/backup | Provider/subprocessor map and approval | **Open** |
| Children's data | Not intentionally collected | Age gate/notice if a centre contact is a minor | **N/A** |
| Consent manager | Not assessed | Legal decision if required | **Open** |

---

# 6. Processors and transfers

| Processor | Data | Requirement | Status |
|---|---|---|---|
| OCR/LLM | OCR text, document images | DPA, India residency, no training, output validation, exit | Not selected |
| Geocoder | Address/location | DPA, residency, attribution/terms | Not selected |
| SMS/email/WhatsApp | Phone/email, code, document links | DPA, DLT/template, delivery receipt, opt-out | Not selected |
| Push | Device token, ticket ID | DPA, FCM terms | Not selected |
| Hosting/observability | Logs, traces, metadata | India region, no PII, retention | Not selected |
| PDF/report service | Customer/document data | DPA, residency, no retention | Not selected |

No production data may be sent to a provider sandbox. A subprocessor register and exit/deletion plan are required before pilot.

---

# 7. DPIA risks

The full 14-row register is in the CSV. High risks:

| ID | Risk | Score | Treatment |
|---|---|---:|---|
| P-01 | Over-collection of photos, GPS and voice | 12 High | Field-level data map; optional capture; voice default off |
| P-03 | Notice/consent not specific or withdrawable | 12 High | Layered notice; consent UI; withdrawal tests |
| P-06 | Provider trains on or retains customer data | 15 High | DPA/no-training/residency; redaction test |
| P-08 | Mass export/download | 10 High | Role gate, DLP, export limits, audit |
| P-09 | Breach detected/notified late | 10 High | CERT-In 6h runbook; tabletop |
| P-10 | Cross-border processing without approval | 10 High | Residency map; DPA; subprocessor list |
| P-11 | PII in logs/errors/analytics/URLs | 12 High | Redaction; PII scan; URL lint |
| P-14 | Insider access beyond need | 10 High | RBAC/ABAC; access review; export alert |

Medium risks: purpose creep, DSR delay, retention/backups, wrong code recipient, consent fatigue, duplicate/inaccurate data.

---

# 8. Data-principal rights

| Right | Workflow | Target |
|---|---|---|
| Access | Verify identity; collect records from services; provide copy | 30 days |
| Correction | Correct centre/contact/equipment; audit | 30 days |
| Erasure | Delete unless legal/audit hold; propagate to backups/events | 30 days or documented exception |
| Grievance | DPO channel; acknowledgement and resolution | Per policy |
| Nomination | Legal decision and process | Before pilot |
| Consent withdrawal | Stop optional processing; delete optional data unless held | Promptly |

DSR requests must be logged with requester, scope, decision, exception and completion. No customer data in the request URL.

---

# 9. Breach and incident

1. Detect and contain; preserve logs (180-day security logs).
2. Assess personal-data impact and affected data principals.
3. Notify DPB/DPDP as required and CERT-In within **6 hours**.
4. Notify affected customers where required; provide clear guidance.
5. Remediate; update the DPIA/threat model; tabletop annually.

The incident runbook is P0-27; the first tabletop is a Gate 0/pilot prerequisite.

---

# 10. Retention summary

| Data | Retention |
|---|---|
| Tickets, service reports, quotes/POs | 8 years |
| Evidence photos/material slips | 7 years |
| Voice transcripts | 90 days |
| Audio recordings | 30 days (opt-in; default off) |
| GPS/location | 1 year |
| Notification payloads | 90 days |
| Application logs | 90 days |
| Security/audit logs | 180 days security; audit 8 years |
| Backups | 35 days operational; 1 year monthly |

Legal must confirm statutory exceptions and legal hold before pilot.

---

# 11. Open legal decisions

| Decision | Owner | Blocks |
|---|---|---|
| DPO appointment and publication | Anita | Pilot |
| Notice/consent wording | Legal/DPO | Pilot |
| DPDP role map and DPA templates | Legal | Pilot |
| Cross-border/subprocessor approval | Legal/IT | Provider onboarding |
| Consent manager/nomination requirement | Legal | Pilot |
| Retention/legal-hold exceptions | Legal/Finance | Deletion build |
| Website/enquiry/analytics notice | Legal/Marketing | R3 |
| Children's-data position | Legal | Pilot |

These overlap the legal issues in Doc 13; the DPIA does not replace counsel sign-off.

---

# 12. Sign-off and residual risk

- No high privacy risk is accepted.
- The DPIA is **not approved** until the DPO/legal sign-off is recorded.
- Residual risk after the named treatments is expected to be Medium or lower; the register must be re-scored after Gate 0 and provider selection.
- Review triggers: new provider, new data field, new jurisdiction, breach, DPDP rule change, R3 website launch.

| Role | Sign-off |
|---|---|
| DPO / Legal |  |
| Security lead |  |
| Service head |  |
| Product Owner |  |

---

# 13. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-15 DPIA and DPDP assessment | **Done** | This assessment + 14 processing rows + 14 privacy risks |

P0-15 is complete as an assessment. DPO/legal approval remains an external gate.
