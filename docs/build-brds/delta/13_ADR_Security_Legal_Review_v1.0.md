---
title: "ADR Security and Legal Review"
subtitle: "Anita Field Service Platform — security conditions, DPDP and legal issues for PD-01–PD-14"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Security and legal review of the production decision ADRs"
keywords: "security review, DPDP, legal review, threat model, ADR, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-13-SLR |
| Document version | 1.0 |
| Status | **Security review complete — legal review pending client counsel** |
| Date | 26 November 2026 |
| Review scope | ADR-001–ADR-014, threat model, DPDP, evidence, verification, providers and retention |
| Reviewed against | Control Book v1.0 §2–§5; Architecture Addendum; ADR Technical Review (Doc 12); BRD v2.2 |
| Reviewer | Security architecture review (internal) |
| Legal owner | Client legal / DPO; this document is an issue list, not legal advice |
| Related | [ADR Pack](08_Production_Decision_ADR_Pack_v1.0.md), [Technical Review](12_ADR_Technical_Review_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Security review of 14 ADRs; 14 findings; 10 legal issues for counsel |

---

# 1. Outcome

**Security verdict: conditional pass.** No ADR is rejected. Five high findings must be closed with evidence before Gate 0; seven medium and two low findings are tracked. None is critical.

**Legal verdict: pending.** Ten issues require client counsel/DPO sign-off before pilot or R3. They are listed as questions and evidence requirements, not legal conclusions.

| Area | Findings | Closed | Open | Gate |
|---|---:|---:|---:|---|
| Security | 14 | 1 | 13 | Gate 0 evidence for SEC-01–SEC-12; SEC-14 closed |
| Legal | 10 | 0 | 10 | Before pilot; LEG-09 before R3 |
| **Total** | **24** | **1** | **23** | |

**Severity (security):** 0 Critical, 5 High, 7 Medium, 2 Low.

---

# 2. Method

1. Each ADR was checked against the Control Book threat model (T-01–T-10), identity/access/secrets controls (§3), DPDP and evidence controls (§4) and verification controls (§5).
2. The current code baseline was used as context: static service key, plaintext Android token store, code displayed to the engineer, write-only outbox. The ADRs propose the target; this review tests whether the target is complete enough to build and verify.
3. A finding is **High** if it could cause unauthorized access, customer-code bypass, malware exposure or unapproved data transfer. **Medium** if it weakens defence in depth or evidence. **Low** if it is a scope/transition guard.
4. No customer data, credential or unredacted evidence was used.

---

# 3. Security findings

| ID | Severity | ADR | Finding | Required evidence / condition | Threat | Owner | Status |
|---|---|---|---|---|---|---|---|
| SEC-01 | **High** | ADR-001/003/007 | Object-level authorisation is not explicit. Single-tenant does not prevent IDOR on tickets, attachments, reports, quotes or exports. Page role checks are not enough. | Per-object authorisation in service and BFF; attachment proxy checks session + record; cross-record tests; audit denied access. | T-03 | Backend / Dashboard | Open |
| SEC-02 | **High** | ADR-003 | Admin MFA, refresh rotation and session revocation are stated but not tied to IdP events. A role change or deactivation must invalidate access quickly. | MFA for admin/finance/master-data; revocation ≤60 s; refresh rotation; role-change test; break-glass audit. | STRIDE Spoofing/Elevation | IAM / Security | Open |
| SEC-03 | **High** | ADR-004/006 | Service identity lacks a named trust domain, certificate lifecycle and caller-authorisation policy. A static key must fail closed in production. | SPIFFE trust domain; cert rotation; audience check; caller authorisation; production config test rejects static key. | T-05 | Platform / IAM | Open |
| SEC-04 | **High** | ADR-005 | Event payloads can leak customer contact data or verification codes, and a compromised producer can publish a malicious schema. | Schema allow-list; no code/PII in events; producer authentication; registry compatibility; consumer idempotency; DLQ/replay test. | T-08 / T-05 | Backend / Security | Open |
| SEC-05 | **High** | ADR-007/010 | Evidence upload security is not an ADR decision. MIME/size checks alone do not stop malware, polyglots, EXIF/GPS leakage or active PDF content. | AV + CDR before availability; quarantine; image re-encode/EXIF strip; PDF sanitise; signed URL ≤5 min or proxy; malware corpus test. | T-06 / T-03 | DOC / Security | Open |
| SEC-06 | Medium | ADR-008 | HMAC key rotation is stated, but the verification window and dual-key behaviour are not. Rotating the key could invalidate active codes or leave old codes valid too long. | Key ID with code; old key valid only for active TTL; rotation drill; no plaintext code. | T-02 | Security / Backend | Open |
| SEC-07 | Medium | ADR-009 | Telemetry may capture PII or tokens in URLs, headers, SQL or error messages; the observability backend's region is not specified. | Attribute allow-list and redaction; no token/code/PII; India region or approved; access control; retention. | T-03 | SRE / Security | Open |
| SEC-08 | Medium | ADR-011 | Provider security assessment, webhook authenticity and subprocessor change control are not acceptance criteria. | DPA, security assessment, residency, no training on data, webhook signature, subprocessor notice, failover and exit test. | T-08 | IT / Security | Open |
| SEC-09 | Medium | ADR-012 | Retention/deletion does not explicitly cover backups, event store, derived caches and search indexes. | Deletion propagation across stores; legal hold; backup expiry; event retention; deletion audit. | T-03 | Legal / Backend | Open |
| SEC-10 | Medium | ADR-013 | Code delivery to a phone number is exposed to SIM swap, number recycling or an incorrect contact. | Verified customer contact; contact-change control; reissue reason; delivery receipt; per-ticket/IP limits; fraud alert. | T-01 / T-02 | Service / Security | Open |
| SEC-11 | Medium | ADR-002/009 | Residency map does not name telemetry, backups, provider sandboxes or support access. | Data-flow map and subprocessor register; no production data in non-approved sandboxes; residency test. | T-08 | Security / Legal | Open |
| SEC-12 | Medium | ADR-007 | Per-service database backup encryption, credential isolation and restore testing are not explicit. | No shared DB credentials; encryption; PITR; restore test; cross-service access denied. | T-05 / T-03 | SRE / DBA | Open |
| SEC-13 | Low | ADR-010 | During extraction, the monolith and a new service may use different actor/audit conventions. | Same actor ID, request ID and audit contract across monolith and service; parity test. | T-05 | Backend / Audit | Open |
| SEC-14 | Low | ADR-014 | Billing is deferred; payment-card or UPI data could enter scope by stealth. | Scope guard: no card/UPI data; new ADR, finance and PCI review if billing is funded. | T-03 | Business owner | **Closed** |

## 3.1 High findings — Gate 0 conditions

| ID | Gate 0 evidence | Phase 0 task |
|---|---|---|
| SEC-01 | IDOR test suite across ticket, attachment, report, quote and export; service-layer scope test | P0-12, P0-14 |
| SEC-02 | IdP policy export; MFA enforcement test; revocation ≤60 s test; refresh rotation test | P0-12, P0-14 |
| SEC-03 | SPIFFE/mTLS configuration; static-key production guard test; certificate rotation drill | P0-05, P0-19 |
| SEC-04 | Event schema allow-list; PII/code scan; schema compatibility test; DLQ replay | P0-03, P0-14 |
| SEC-05 | AV/CDR spike with malware corpus; quarantine test; signed URL/proxy test; EXIF/PDF sanitise test | P0-16 |

---

# 4. Legal review issues

These are questions for client counsel and the DPO. They are not legal conclusions. Each needs a written decision, contract clause or policy reference before the named gate.

| ID | Issue | Why it matters | Decision / evidence needed | Owner | Due |
|---|---|---|---|---|---|
| LEG-01 | DPDP role map | Is Anita the data fiduciary, and are the OCR/LLM, SMS, email, WhatsApp, push and hosting vendors processors? | Role map; DPA/subprocessor list; notice wording; grievance/DPO contact. | Legal / DPO | Before pilot |
| LEG-02 | Notice and consent | Photos, GPS, voice/transcript, signatures and analytics need a lawful basis and withdrawable consent. | Purpose-specific notice; consent capture/withdrawal; field-level data map; no bundled consent. | Legal / Service | Before pilot |
| LEG-03 | Data-principal rights | Access, correction and erasure requests must be handled within the stated period. | DSR workflow, identity verification, 30-day clock, audit; deletion exceptions. | Legal / IT | Before pilot |
| LEG-04 | Breach notification | DPB/DPDP and CERT-In obligations have short clocks. | Notification matrix, 6-hour CERT-In process, tabletop, contact list, log retention. | Legal / Security | Before pilot |
| LEG-05 | Cross-border and subprocessors | OCR/LLM, analytics, support and backups may process data outside India. | Residency approval; DPA clauses; subprocessor notice; transfer impact assessment; exit/deletion. | Legal / IT | Before pilot |
| LEG-06 | Retention and legal hold | Tickets/reports 8 years, evidence 7 years, transcripts 90 days, audio 30 days; GST/records law may impose other periods. | Signed retention schedule; legal hold; backup expiry; deletion audit; statutory exception list. | Legal / Finance | Before pilot |
| LEG-07 | Verification code and signature | Does a six-digit code prove customer acceptance, or is a signature/stamp required? What is the evidentiary value? | Signed policy; service-report sign-off block; e-signature validity if used; dispute procedure. | Legal / Service | Before R1.1 |
| LEG-08 | SMS/WhatsApp consent and templates | DLT registration, template approval, opt-in/opt-out and TRAI/WhatsApp policy apply. | Consent wording; DLT IDs; template library; opt-out handling; delivery log. | Legal / IT | Before R1.2 |
| LEG-09 | Website privacy and analytics | Public catalogue, enquiry forms and analytics collect personal data. | Privacy notice; cookie/consent; analytics allow-list; retention; no form contents in analytics. | Legal / Marketing | Before R3 |
| LEG-10 | Vendor contracts | DPA, security assessment, audit rights, SLA, subprocessor changes, exit and deletion are needed. | Contract checklist per provider; security questionnaire; exit test; data-deletion certificate. | Legal / Procurement | Before pilot |

---

# 5. Security control matrix

| Control | ADR | Required evidence | Gate 0 task |
|---|---|---|---|
| User authentication and MFA | ADR-003 | IdP config; MFA test; refresh/revocation test | P0-12 |
| Service identity and mTLS | ADR-004/006 | SPIFFE trust domain; cert rotation; static-key guard | P0-05, P0-19 |
| Object-level authorisation | ADR-001/003/007 | IDOR tests; attachment proxy test; export scope test | P0-12, P0-14 |
| Data residency | ADR-002 | Data-flow map; subprocessor register; residency test | P0-15 |
| Evidence upload and storage | ADR-007/010 | AV/CDR; quarantine; signed URL/proxy; EXIF/PDF sanitise | P0-16 |
| Verification code | ADR-013 | No code to engineer/log; TTL/attempt/lock; reissue/fraud test | P0-19 |
| Event security | ADR-005 | Schema allow-list; PII/code scan; producer auth; DLQ/replay | P0-03 |
| Secrets and keys | ADR-008 | KMS/Vault; rotation drill; no secret in repo/image/log | P0-18 |
| Observability | ADR-009 | Redaction; no PII/token; India region; access control | P0-07 |
| Retention and deletion | ADR-012 | Retention schedule; deletion across stores; legal hold | P0-15, P0-20 |
| Provider security | ADR-011 | DPA; security assessment; webhook signature; exit | P0-15 |
| Backup and restore | ADR-007/012 | Encryption; PITR; restore test; credential isolation | P0-26 |
| Audit and transition | ADR-009/010 | Actor/request ID parity; audit coverage; immutable store | P0-14, P0-27 |

---

# 6. Gate and sign-off

## 6.1 Security sign-off

- Security review of the ADRs is **complete**.
- Gate 0 requires evidence for SEC-01–SEC-12; SEC-13 is a transition check; SEC-14 is closed as a scope guard.
- The Security lead signs the Gate 0 scorecard only when the five high findings have test evidence.

## 6.2 Legal sign-off

- Legal review is **not complete**. LEG-01–LEG-08 and LEG-10 are required before pilot; LEG-09 before R3.
- The client DPO/legal counsel owns the decisions and contract clauses.
- A DPIA without legal sign-off is a draft, not an approval.

## 6.3 WIP status split

W1-03 is split so the completed security work is not hidden behind the external legal dependency:

| Task | Status | Evidence |
|---|---|---|
| W1-03A Security review of ADRs | **Done** | This document; 14 findings |
| W1-03B Legal review of ADRs | **Todo — client counsel** | §4; 10 issues |

---

# 7. Recommendation

1. **Accept the security review as a conditional pass.** Do not reject an ADR; add the 13 open findings as Gate 0 conditions.
2. **Start P0-14 (threat model), P0-15 (DPIA), P0-16 (AV/CDR), P0-18 (secrets) and P0-19 (verification)** now; they do not depend on the legal review.
3. **Do not start the provider integrations or pilot** until LEG-01–LEG-08 and LEG-10 have written decisions.
4. **Carry SEC-01–SEC-12 into the ADR sign-off record.** An ADR accepted without its security condition is incomplete.
5. **Re-review after the decision workshop** if an ADR changes; otherwise this document is the security baseline for Gate 0.

**No customer data, credential or unredacted evidence was used in this review.**
