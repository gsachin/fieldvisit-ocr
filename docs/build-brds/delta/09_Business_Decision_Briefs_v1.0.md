---
title: "Business Decision Briefs"
subtitle: "Anita Field Service Platform — D-01 to D-08, recommendations and sign-off"
author: "Business Analysis / Product Owner"
date: "Version 1.3 · 27 November 2026"
subject: "Business decisions required before R1.1, R1.2 and R3 build"
keywords: "decision brief, identifiers, GST, service report, job status, customer code, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-09-DB |
| Document version | 1.3 |
| Status | **Signed — all eight decisions conditionally accepted; D-06 is catalogue-only, billing excluded** |
| Date | 27 November 2026 |
| Source | BRD v2.2 Chapter 17; build BRDs; delta LLDs |
| Owner | Product Owner |
| Decision owners | Service head, finance, IT, business owner (per brief) |
| Related | [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md), [ADR Pack](08_Production_Decision_ADR_Pack_v1.0.md), [Delivery Backlog](10_Delivery_Backlog_v1.0.md), [Decision Log](48_Decision_Log_and_ADR_Signoff_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Eight decision briefs with recommendations, impact and acceptance criteria |
| 1.1 | 27 Nov 2026 | Anita business owner | D-01/D-02/D-04/D-07 conditionally accepted; sign-off recorded in Doc 48 |
| 1.2 | 27 Nov 2026 | Anita business owner | D-03/D-05/D-08 conditionally accepted; D-06 deferred to R2; all eight dispositioned |
| 1.3 | 27 Nov 2026 | Anita business owner | D-06 re-decided: catalogue funded only; billing out of scope under ADR-014 |

---

# 1. How to use this document

Each brief follows the same structure: **decision, why now, options, recommendation, impact, acceptance, owner and date**. A recommendation is the author's professional view; it becomes binding only when the named owner signs the record in §10.

## 1.1 Decision sequence

| Order | Decision | Needed by | Why |
|---:|---|---|---|
| 1 | **D-01** ticket-type catalogue | Before R1.1 build | Wrong seeds cannot be migrated safely |
| 2 | **D-02** identifier hierarchy and formats | Before R1.1 build | Changes schema, APIs, screens and documents |
| 3 | **D-04** customer code generation and delivery | Before R1.1 completion work | Removes engineer self-verification |
| 4 | **D-07** job-status and incompletion labels | Before R1.1 completion work | Labels appear in app, report and gate |
| 5 | **D-03** GST quotation, PO and service-report templates | Before R1.1 report and R1.2 commercial | Prevents non-compliant documents |
| 6 | **D-05** part master, prices, barcode and image | Before R1.2 inventory | Prevents a bad catalogue import |
| 7 | **D-08** WhatsApp outbound delivery | Before R1.2 delivery | Consent, templates and provider |
| 8 | **D-06** catalogue and billing funding | Before R3 | Optional scope |

**Cross-decision rules:**

- D-02 must be signed before D-03, because every document carries the CRM IDs, Ticket ID and Service Report No.
- D-04 and D-07 must be signed before the completion gate is built.
- D-01 and D-02 must be signed before the Android creation paths are built.
- D-03 and D-05 must be signed before quotation/PO/inventory build.
- No decision may be resolved inside a build BRD or a code comment.

---

# 2. D-01 — Ticket-type catalogue and PMS/AMC mapping

| Field | Detail |
|---|---|
| Decision owner | Service head |
| Needed by | Before R1.1 build |
| Blocks | TKT-01, AND-11, AND-12, DB-26 content |
| Current state | Six seeded types: AMC, preventive, ad-hoc, breakdown, business development, other. They do not match the client's working visit types. |

## 2.1 Decision

Confirm the ticket-type catalogue, the distinction between PMS, AMC and preventive service, and the per-type rules for centre, equipment, approval, customer code, service report and checklist.

## 2.2 Options

| Option | Description | Assessment |
|---|---|---|
| **A** | Adopt the nine-type catalogue in BRD §6.5: Breakdown, PMS / Preventive maintenance, AMC visit, New Installation, Sales visit, Survey, Ad-hoc service, Business development, Other. Per-type rules are configuration. | **Recommended.** Matches the reference app and demo; covers contract and non-contract work. |
| **B** | Keep the six current seeds and add PMS, Survey, New Installation and Sales. | Faster migration, but leaves overlapping types (AMC vs preventive) and unclear rules. |
| **C** | Use only Breakdown, PMS and Installation. | Simple, but loses survey, sales, AMC and ad-hoc reporting. |

## 2.3 Recommendation

Adopt **A**, with these confirmations:

1. **PMS** means scheduled preventive maintenance, with or without a specific machine.
2. **AMC visit** is a contracted maintenance visit; approval is configurable by contract.
3. **Preventive** is not a separate type; it maps to PMS unless the client uses it for a distinct workflow.
4. **Sales** and **Business development** do not require a service report by default; they require visit notes.
5. **Survey** uses a survey form and photos, not the service report, unless the client says otherwise.
6. **New Installation** creates or links an equipment record and captures serial/model.
7. Every type defines: centre required, equipment required, approval default, customer code, service report, checklist and SLA.

## 2.4 Impact

- Backend: replace the seed, extend `service_types` with rule flags, migrate historical tickets with a type snapshot.
- Android: type chips, specialised forms and creation paths.
- Dashboard: configuration screen; type filters.
- Reporting: type-based counts and approval rules.

## 2.5 Acceptance criteria

- Signed nine-row type matrix with every column filled.
- Historical ticket types mapped to the new catalogue, with unmapped tickets listed.
- UAT: each type can be created with the correct required fields; a Sales visit does not demand a service report; a Breakdown demands equipment.
- No type name is a free-text field in the app.

**Target:** 10 December 2026.

---

# 3. D-02 — Identifier hierarchy, formats and display

| Field | Detail |
|---|---|
| Decision owner | Service head / IT |
| Needed by | Before R1.1 build |
| Blocks | TKT-02, MST-02, MST-04, CMP-02, DB-09, AND-09/11, all documents |
| Current state | `tickets.code = TKT-2026-XXXXXXXX`; no Centre CRM ID, Equipment CRM ID or Service Report No. The current code is an internal ticket code, not the client's CRM identifier. |

## 3.1 Decision

Confirm the four-identifier model, the format and generation rules, the display rules, the import/backfill approach and the search behaviour.

## 3.2 Options

| Option | Description | Assessment |
|---|---|---|
| **A** | **Four identifiers.** Centre/Customer CRM ID and Equipment CRM ID are imported, immutable business keys. Internal UUID is the database key. Ticket ID and Service Report No. are system-generated, immutable and never reused. Ticket ID is the primary operational identifier; CRM IDs display alongside. | **Recommended.** Separates customer/asset identity from the visit; supports documents, search and history. |
| **B** | Use the Centre CRM ID as the ticket identifier. | Rejected: one centre has many visits; the identifier would not identify a job. |
| **C** | Keep the current `TKT-` code as the primary identifier and add CRM IDs as optional fields. | Rejected: does not meet the client's hierarchy or document format; keeps an internal code on customer documents. |
| **D** | Use the Equipment CRM ID as the ticket identifier. | Rejected: one asset has many visits and may have no asset (PMS without equipment). |

## 3.3 Recommendation

Adopt **A**. Proposed formats for confirmation:

| Identifier | Proposed format | Example | Rule |
|---|---|---|---|
| Centre/Customer CRM ID | Existing client alphanumeric | `PR1102` | Imported; unique per centre; immutable; never reused |
| Equipment CRM ID | Existing client alphanumeric | `INJ-00482` | Imported from sticker/CRM; unique per asset; immutable |
| Ticket ID / Job ID | `TKT-{FY}-{6-digit sequence}` | `TKT-26-000417` | System-generated; unique; immutable; no CRM/city embedded; never reused |
| Service Report No. | `SR-{FY}-{6-digit sequence}` | `SR-26-000093` | Generated at completion; one per ticket; reissue keeps number and adds version |
| Internal UUID | UUIDv7 or UUIDv4 | — | Database key; never displayed |

**Why not embed CRM/city/equipment in the Ticket ID:** those values can be corrected, merged or reclassified. An identifier must not change when business data changes. The CRM IDs are displayed alongside the Ticket ID, so the user still sees the context.

If the client insists on a CRM-derived pattern, use it only as a **display alias**, not as the stored key. The accepted pattern must be a fixed regex and must not exceed 32 characters.

## 3.4 Display and search rules

1. Ticket ID is the primary label in the app, dashboard, queue, quotation and service report.
2. CRM ID and Equipment CRM ID are shown next to it; the UI must never label one as the other.
3. Service Report No. is a document number, not a job key; it must not replace the Ticket ID in lists or reports.
4. Search accepts all four identifiers and shows which one matched.
5. Legacy `TKT-` codes are retained only for migration history; they do not appear on customer documents.
6. Cancelled tickets retire their numbers; numbers are never reissued.

## 3.5 Migration

1. Import centre and equipment CRM IDs from the client extract; report missing and duplicate values.
2. Backfill `centres.crm_id` and `equipment.crm_id`; enforce uniqueness only after the backfill is clean.
3. Map every open ticket's legacy `code` to a new Ticket ID; keep the legacy code in an internal alias column.
4. Assign Service Report Nos. only to completed tickets; do not invent numbers for historical reports unless the client provides them.
5. Rehearse on a production-like extract; measure unmatched rows and rollback time.

## 3.6 Acceptance criteria

- Signed data dictionary with format regex, uniqueness, nullability and display rules.
- 100% of open centres/equipment have a CRM ID or an approved exception list.
- Ticket ID and Service Report No. generators are concurrency-safe and never reuse a number.
- UAT-13: create a ticket by CRM ID and by Ticket ID; the correct record is found and the identifier shown is correct.
- Security/privacy: no identifier is used as a public URL that exposes customer data.

**Target:** 10 December 2026.

---

# 4. D-03 — GST quotation, PO and service-report templates

| Field | Detail |
|---|---|
| Decision owner | Finance / service head |
| Needed by | Before R1.1 report and R1.2 commercial build |
| Blocks | CMP-02/03, COM-01/02/03/04, DB-17/18/20/21, AND-18/20 |
| Current state | The v2.1 quotation sample uses Service Tax @18% and lacks GSTIN, HSN/SAC, tax split and amount in words. The PO sample has no PO number and blank PAN/GSTIN/contact fields. There is no clean service-report template. |

## 4.1 Decision

Approve the quotation, purchase-order and service-report content and templates, including GST treatment, mandatory fields, numbering, signatures and delivery.

## 4.2 Options

| Option | Description | Assessment |
|---|---|---|
| **A** | Adopt BRD §6.9.2 content and have finance/legal produce clean GST-compliant quotation, PO and service-report templates. | **Recommended.** Meets GST and audit needs; replaces legacy samples. |
| **B** | Keep the v2.1 samples and add fields later. | Rejected: Service Tax is obsolete; PO has no number; report is a phone screenshot. |
| **C** | Use the client's current ERP templates and integrate. | Possible, but requires an integration decision and is not funded in R1.1. |

## 4.3 Required content

**Quotation:** quotation number, date, customer name/address, Centre CRM ID, Ticket ID, line items (service/part, description, HSN/SAC, quantity, rate, discount, GST rate, amount), basic amount, CGST/SGST or IGST, total, amount in words, terms, validity, authorised signatory and delivery status.

**Purchase Order:** PO number (mandatory), PO date, customer name and billing/delivery address, PAN, GSTIN, contact person, email, line items, total inclusive of GST, amount in words, warranty/payment terms, PO document image, approval and release status.

**Service Report:** Service Report No., date, Ticket ID, Centre CRM ID, Equipment CRM ID, equipment serial/model, job status, observations/checklist, parts used with serials, replacement photos, engineer and customer sign-off/stamp, next-visit or observation date.

## 4.4 Recommendation

Adopt **A**:

1. Finance confirms GST place-of-supply rules (CGST/SGST vs IGST), HSN/SAC and rounding.
2. Legal confirms terms, warranty and signature/stamp requirements.
3. Service head confirms the service-report fields and whether a customer signature is mandatory in addition to the code.
4. The template is versioned; a completed report stores the template version.
5. The PDF is generated server-side; the app displays and downloads it, never edits the final PDF.
6. The quotation is sent by email; WhatsApp only under D-08.
7. The PO document is uploaded and linked to the quotation/ticket.

## 4.5 Acceptance criteria

- Signed clean PDF/Word templates with sample data (no real customer data).
- Finance sign-off on GST calculation and amount in words.
- Service head sign-off on report fields and sign-off block.
- UAT: quotation totals reconcile to lines; PO cannot be saved without a number/PAN/GSTIN; report cannot be generated without a report number and required fields.
- The legacy Service Tax sample is marked “not for production” in the repository.

**Target:** 10 December 2026 for templates; finance validation before R1.2 Gate B.

---

# 5. D-04 — Customer code generation and delivery

| Field | Detail |
|---|---|
| Decision owner | Service operations |
| Needed by | Before R1.1 completion build |
| Blocks | CMP-01, NTF-04, AND-21 |
| Current state | The engineer's app issues the code, displays it, then asks the engineer to verify it. The engineer can self-verify. |

## 5.1 Decision

Confirm who generates the six-digit code, who holds it, how it reaches the customer, and what happens when delivery fails or the customer is unavailable.

## 5.2 Options

| Option | Description | Assessment |
|---|---|---|
| **A** | Backend generates a random code; sends it to the verified customer contact by SMS/email (WhatsApp optional under D-08); the engineer only enters the code the customer reads out. | **Recommended.** Proves customer involvement; no code on the engineer's screen. |
| **B** | Customer generates a code in a customer app and reads it to the engineer. | Strong proof, but requires a customer app/login that is not funded. |
| **C** | Engineer generates the code and the customer receives it directly. | Better than today, but the engineer still knows the code and can self-verify. |
| **D** | Customer signature on the device instead of a code. | Acceptable alternative, but weaker for remote verification and harder to audit. |

## 5.3 Recommendation

Adopt **A** with these controls:

1. Code is 6 digits, generated with a cryptographically secure RNG, stored only as an HMAC hash with a key ID.
2. One active code per ticket; 15-minute TTL; 5 attempts; lockout; manager reissue resets attempts and invalidates the old code.
3. Delivery is to the customer contact on the ticket; the engineer cannot edit the contact at completion.
4. Delivery receipt is recorded; the engineer sees only status, expiry and attempts.
5. If delivery fails, the engineer can request a reissue or use a manager-approved exception with reason; the exception is audited.
6. Offline completion waits for verification; the app may queue the completion but must not mark it complete until the code is verified.
7. No code in logs, audit payloads, notification persistence, screenshots or crash reports.

## 5.4 Acceptance criteria

- Security test: engineer API response contains no code; logs/outbox/audit contain no code; customer channel receives the code.
- UAT: correct code completes; wrong code fails; expired/locked code shows the right message; reissue works.
- Fraud test: engineer cannot verify without a customer-provided code; replaying an old code fails.
- Consent and DLT/template registration are in place for SMS.

**Target:** 10 December 2026.

---

# 6. D-07 — Job-status and incompletion-reason labels

| Field | Detail |
|---|---|
| Decision owner | Service head |
| Needed by | Before R1.1 completion build |
| Blocks | TKT-03/06, CMP-03/06, DB-13/21, AND-14/22 |
| Current state | The app uses Parts Request / Incomplete / Complete. The v2.1 Service Report uses Completed / Incomplete / Under Observation. The labels conflict. |

## 6.1 Decision

Confirm one job-status model and the incompletion reasons, and confirm how the labels appear in the app, dashboard and service report.

## 6.2 Options

| Option | Description | Assessment |
|---|---|---|
| **A** | Four statuses: **Parts Awaited**, **Incomplete**, **Under Observation**, **Complete**. The app may show “Parts Request” only as helper text under “Parts Awaited”. | **Recommended.** Reconciles app and report; covers the real field outcomes. |
| **B** | Keep separate app and report labels. | Rejected: same job would have two status names; reporting and UAT become ambiguous. |
| **C** | Add more statuses (e.g. Cancelled, Rescheduled, Awaiting Approval). | Rejected for v1: cancellation is a lifecycle state, not a job outcome; reschedule is a follow-up date. |

## 6.3 Recommendation

Adopt **A**:

| Status | Required fields | Effect |
|---|---|---|
| Parts Awaited | Part lines, reason, expected date, quote/PO where chargeable | Ticket stays open; ageing alert |
| Incomplete | Reason, follow-up date, next action | Ticket stays open; manager alert |
| Under Observation | Observation period, next check date, notes | Ticket stays open; follow-up task |
| Complete | Completion notes, service report, replacement photos | Enables Close Job after the gate |

**Incompletion reasons:** Parts Awaited, Purchase Order Awaited, Approval for Parts Awaited, Customer Not Available, Site Not Ready, Other (free text mandatory).

## 6.4 Acceptance criteria

- Signed label matrix showing app, dashboard and service-report wording.
- A parts request cannot close the job.
- Complete is blocked until the service report, replacement photos, materials decisions, approval and code are present.
- UAT-19 and UAT-25 pass; reports and dashboard use the same labels.

**Target:** 10 December 2026.

---

# 7. D-05 — Part master, prices, barcode and image source

| Field | Detail |
|---|---|
| Decision owner | Stores / finance |
| Needed by | Before R1.2 inventory build |
| Blocks | INV-01/02, DB-15, AND-16/29 |
| Current state | Material master has code/name/unit/location only; no part number, price, GST, HSN, image or barcode. |

## 7.1 Decision

Confirm the authoritative item master, part-number standard, barcode symbology, sale price/GST source, image source and opening stock.

## 7.2 Recommendation

1. Use the client's item master as the source of truth; import part number, description, unit, category, HSN/SAC, GST rate, sale price and barcode.
2. Use Code 128 unless the client's existing labels require another symbology; validate with a scanner test.
3. Prices are effective-dated; a quotation stores the price snapshot used.
4. Images are client-supplied or captured during pilot; no stock images presented as real parts.
5. Opening stock is imported with location and value; reconciliation is signed by stores.
6. Missing barcodes are generated and printed only after the item master is clean.

## 7.3 Acceptance criteria

- Item master extract with ≥95% of active parts having part number, unit, GST, HSN and price.
- Barcode scan test on at least 20 real labels.
- Opening stock reconciles to the stores' physical count within 3%.
- UAT-21–UAT-24 pass.

**Target:** before R1.2 build.

---

# 8. D-06 — Website catalogue and billing funding

| Field | Detail |
|---|---|
| Decision owner | Business owner |
| Needed by | Before R3 |
| Blocks | All R3 and billing items |
| Current state | No public portal; backend has publication flags only; billing is not built. |

## 8.1 Decision

Confirm whether the website/catalogue and billing module are funded and in scope.

## 8.2 Options

| Option | Description | Assessment |
|---|---|---|
| **A** | Defer both until R1.1/R1.2 are stable. | **Recommended.** Protects the core field-service delivery; avoids unfunded scope. |
| **B** | Fund the catalogue only. | Reasonable if marketing has an approved model/field list; needs D-06 and OQ-13. |
| **C** | Fund catalogue and billing. | Requires finance/accounting integration and reconciliation; high scope. |

## 8.3 Recommendation

Adopt **A** now, with a re-decision at the R2 gate. If the catalogue is funded, use an approved projection and a headless/static site; no operational data is exposed. If billing is funded, integrate an accounting package rather than building a ledger.

**Target:** R3 decision, after R1.1 pilot.

---

# 9. D-08 — WhatsApp outbound delivery

| Field | Detail |
|---|---|
| Decision owner | Business owner / IT |
| Needed by | Before R1.2 delivery build |
| Blocks | COM-03, NTF-02 |
| Current state | No outbound WhatsApp; inbound WhatsApp intake is withdrawn. |

## 9.1 Decision

Confirm whether quotations and service reports are delivered by WhatsApp as well as email, and under what consent and template rules.

## 9.2 Recommendation

1. Email is the primary channel for quotations and service reports.
2. WhatsApp is optional, only with customer opt-in, an approved template, a DPA with the provider and a delivery log.
3. No inbound WhatsApp intake; no free-text customer conversation in scope.
4. The message contains a link or a document, not customer data in the message body.
5. Opt-out is honoured immediately; delivery failure falls back to email.
6. If WhatsApp cannot meet these controls, defer it.

**Target:** before R1.2 build.

---

# 10. Sign-off record

| Decision | Decision owner | Outcome (approve / reject / condition) | Date | Conditions / reason |
|---|---|---|---|---|
| D-01 ticket types | Service head | Accept with conditions | 2026-11-27 | Doc 09 §2.5 acceptance criteria; Doc 48 chat attestation |
| D-02 identifiers | Service head / IT | Accept with conditions | 2026-11-27 | Doc 09 §3.6 acceptance criteria; Doc 48 chat attestation |
| D-03 templates | Finance / service head | Accept with conditions | 2026-11-27 | Doc 09 §4.5 acceptance criteria; Doc 48 chat attestation |
| D-04 customer code | Service operations | Accept with conditions | 2026-11-27 | Doc 09 §5.4 acceptance criteria; Doc 48 chat attestation |
| D-05 part master | Stores / finance | Accept with conditions | 2026-11-27 | Doc 09 §7.3 acceptance criteria; Doc 48 chat attestation |
| D-06 catalogue/billing | Business owner | Accept with conditions | 2026-11-27 | Catalogue funded only; approved projection/no operational data; billing excluded under ADR-014; R2 attestation |
| D-07 job status | Service head | Accept with conditions | 2026-11-27 | Doc 09 §6.4 acceptance criteria; Doc 48 chat attestation |
| D-08 WhatsApp | Business owner / IT | Accept with conditions | 2026-11-27 | Doc 09 §9.2 controls: opt-in, template, DPA, delivery log, email fallback |

**Signature record (27 Nov 2026):** all eight decisions were conditionally accepted by the Anita business owner. D-06 was re-decided at R2: the catalogue is funded only and billing remains out of committed scope under ADR-014, recorded as `chat-attestation-2026-11-27-r2`. The machine-readable record is `architecture/decision_log.json`; see Doc 48.

**Recording rule:** the signed outcome updates BRD v2.2 (or creates v2.3), the build BRD, the WIP tracker and the backlog on the same day. A rejected recommendation must name the chosen alternative; a conditional approval must name the condition and the owner who will close it.

---

# 11. What does not change

- Ticket ID remains distinct from the centre and equipment CRM IDs.
- The customer code is never displayed to the engineer before verification.
- The service report is mandatory for completion where configured.
- Job status is separate from the approval lifecycle.
- The legacy Service Tax sample is not a production template.
- No customer data, signature or unredacted screenshot enters git or a test fixture.
