---
title: "Android App Build BRD"
subtitle: "Anita Field Service Platform — field engineer application"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Build requirements for the Anita Medical Android field application"
keywords: "Android, field service, offline, CameraX, ML Kit, tickets, materials, completion"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | BUILD-03-AND |
| Document title | Android App Build BRD — Field Engineer Application |
| Document version | 1.0 |
| Status | For build planning and estimation |
| Date | 26 November 2026 |
| Source baseline | `Anita_Medical_Field_Service_BRD_v2.2.docx` (consolidated BRD) |
| Build owner | Mobile lead |
| Related | `00_Program_Index_v1.0.md`, `01_Dashboard_BRD_v1.0.md`, `02_Backend_Microservices_BRD_v1.0.md` |
| Current app | 0.9.0; Kotlin/Compose, CameraX, ML Kit, FusedLocation, DataStore, Room/WorkManager (legacy flow) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Initial Android build BRD derived from consolidated v2.2 |

---

# 1. Purpose and scope

The Android app is the **field engineer's primary working surface**. It must let an engineer capture a centre, equipment and visit; work through a ticket; record observations, parts and a quotation; obtain the customer code; close the job with a service report; and capture feedback — reliably, on site, with intermittent connectivity.

## 1.1 In scope

- Sign-in, session restore, sign-out and role-aware field home.
- Centre capture with CameraX, on-device ML Kit OCR, gallery import, manual fallback.
- Submission upload, extraction, review/correction, address prefill/voice, duplicate check, proposal and status.
- Equipment nameplate/serial/Equipment CRM ID capture, model lookup, equipment save and history.
- Ticket creation by CRM ID, follow-up Ticket ID, city → hospital → machine, centre/equipment, PMS, Survey, New Installation and Sales paths.
- Ticket list, search, detail, start visit, job status, parts request.
- Observations in text/voice/checklist; material search/availability/scan/line item/evidence.
- Quotation creation at site; delivery status and PO view.
- Completion: service report capture/generation, replacement photos, customer code entry, Close Job.
- Feedback and equipment history.
- Offline queue and sync; push/in-app notifications.
- Session/device security and role-based visibility.

## 1.2 Out of scope

- Master-data approval, inventory approval, financial approval, reporting, user administration and configuration — dashboard.
- Public catalogue — website portal.
- iOS, tablet-specific layouts and MDM rollout.
- Customer login.
- Billing.

---

# 2. Surface context

## 2.1 Platform

- Kotlin + Jetpack Compose; Navigation Compose; minSdk 26 (Android 8.0), targetSdk 36.
- CameraX for capture; ML Kit Latin + Devanagari OCR; gallery import.
- FusedLocation for device location; Android Geocoder for a readable label.
- DataStore for settings/session; Room/SQLite for the offline queue; WorkManager for sync.
- Retrofit/OkHttp with a per-user JWT; **no service key**.
- The base URL is configurable for the pilot and validated (HTTPS; localhost allowed only in debug).

## 2.2 Users and access

| Role | Mobile use |
|---|---|
| Field service engineer | Full field workflow |
| Reporting manager / supervisor | Field home, ticket queue, urgent approve/reject/return; full queue and reporting remain in the dashboard |
| Master-data / inventory / admin | Optional read-only lookup; no field capture |
| Customer / owner | No app access; receives the verification code |

A field engineer sees tickets they created or are assigned. A manager sees the team queue. The app must not cache another engineer's data on the device.

## 2.3 Navigation map

```text
Login
  └─ Field home
       ├─ Capture centre → Centre review → My proposals
       ├─ Service centres → Centre detail → Equipment list
       │                                   ├─ Nameplate capture → Equipment review
       │                                   └─ New ticket (centre/equipment)
       ├─ Create ticket → By CRM ID / By city / Follow-up / PMS / Survey / Installation / Sales
       ├─ My tickets / Team queue → Ticket detail
       │                              ├─ Start visit → Observations → Materials
       │                              ├─ Quotation
       │                              └─ Completion → Customer code → Close Job → Feedback
       └─ Settings
```

---

# 3. Functional requirements

| ID | Build requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| AND-01 | Sign in with phone/password, store the JWT and profile securely, restore the session, sign out, and return to login on expiry or 401. | FR-002 | Must | R1.1 · Partial |
| AND-02 | Show a role-aware field home with capture, start ticket, my tickets, my proposals, assignment queue and sync status. | FR-022, FR-037, FR-039 | Must | R1.1 · Partial |
| AND-03 | Capture a centre photo from CameraX or gallery, run ML Kit OCR, create a submission with message ID, phone, capture time and optional location, and upload the original. | FR-001, FR-004, FR-006 | Must | R1 · Implemented |
| AND-04 | Present extracted centre/address fields with warnings, auto-fixes and missing fields; allow correction and PATCH before submission. | FR-007, FR-008 | Must | R1 · Implemented |
| AND-05 | Pre-fill address/contact from an approved centre; enrich district, locality, post office and PIN from device location or PIN; mark suggestions unverified. | FR-005, FR-040 | Must | R1.1 · Partial |
| AND-06 | Support voice-to-text for address and other text fields, show the transcript for review and allow correction before save. | FR-041 | Must | R1.1 · Planned |
| AND-07 | Run a duplicate check, show scored candidates with reasons, and let the engineer abandon or request an update. | FR-009, FR-010 | Must | R1 · Partial |
| AND-08 | Show "My proposals" with status and reviewer comment; allow an update proposal when the API supports it. | FR-010 | Should | R1.1 · Partial |
| AND-09 | Capture a nameplate/serial/Equipment CRM ID photo, extract make/model/serial, record contract status/software version where visible, and link the evidence to the equipment. | FR-013, FR-014 | Must | R1.1 · Partial |
| AND-10 | Search approved models, select or enter model text, and save equipment at the approved centre with duplicate-serial handling. | FR-015, FR-016 | Must | R1 · Implemented |
| AND-11 | Create a Ticket ID by CRM ID, follow-up Ticket ID, city → hospital → machine, or centre/equipment; pre-fill known data and require a reason. | FR-018, FR-043 | Must | R1.1 · Partial |
| AND-12 | Offer the ticket-type catalogue and the PMS-without-equipment, Survey, New Installation and Sales paths with type-specific fields. | FR-017, FR-044, FR-045, FR-046 | Must | R1.1 · Partial |
| AND-13 | List and search tickets by Ticket ID, CRM ID, centre, machine, type, status and job status; open detail with history. | FR-022, FR-049 | Must | R1.1 · Partial |
| AND-14 | Start a visit; set job status Parts Awaited, Incomplete, Under Observation or Complete; capture reason, follow-up/observation date and parts list. | FR-022, FR-047 | Must | R1.1 · Planned |
| AND-15 | Capture observations as text, configurable checklist responses and optional voice/transcript; show them in the service report and history. | FR-048 | Must | R1.1 · Partial |
| AND-16 | Search/scan materials, show availability by location and the New for replacement / Used-Collected views, and display part image, price and GST. | FR-050, FR-051, FR-052, FR-053 | Must | R1.2 · Partial |
| AND-17 | Add a material line with part, serial number where applicable, quantity, unit, status, reason, evidence and stock location; upload the slip. | FR-023, FR-024, FR-025 | Must | R1.1–R1.2 · Partial |
| AND-18 | Create a quotation at site from the Ticket ID with service/part lines, HSN/SAC, quantity, rate, discount and GST; submit for approval. | FR-055 | Must | R1.2 · Planned |
| AND-19 | Show quotation approval/delivery status and the PO status; allow resend where permitted. | FR-056, FR-057, FR-059 | Should | R1.2 · Planned |
| AND-20 | Capture/upload the service report and replacement photos; view the generated report number and download/share a copy. | FR-062, FR-063 | Must | R1.1 · Partial |
| AND-21 | Enter the customer-held six-digit code; show expiry/attempt/lock feedback; never display the code before entry. | FR-027 | Must | R1.1 · Partial |
| AND-22 | Provide an explicit Close Job action that runs the completion gate, shows missing items, records the outcome and notifies. | FR-028, FR-064 | Must | R1.1 · Partial |
| AND-23 | Record feedback (rating and comment) once after completion. | FR-029 | Must | R1 · Implemented |
| AND-24 | Show equipment service history for the selected asset, including visits, materials and completion. | FR-026 | Should | R1.1 · Partial |
| AND-25 | Receive push/in-app notifications for approval, rejection, correction, parts, code and completion; deep-link to the ticket. | FR-021, FR-067 | Must | R2 · Planned |
| AND-26 | Queue captures, material lines, observations, quotations and completion actions offline; persist across restarts; sync idempotently with conflict visibility. | FR-066 | Must | R2 · Planned |
| AND-27 | Store the JWT encrypted, clear it on sign-out/401, and prevent screenshots or data exposure on a lost device where configured. | FR-002, NFR-01 | Must | R1.1 · Partial |
| AND-28 | Enforce role visibility: engineers see own/assigned tickets; managers see the team; no cross-team cache leakage. | FR-037 | Must | R1.1 · Partial |
| AND-29 | Scan a barcode/QR with the camera and resolve the part; show not-found and offer search/master-data request. | FR-053 | Must | R1.2 · Planned |
| AND-30 | Manage evidence attachments: camera/gallery, MIME/size checks, upload progress, retry, preview and linkage to the correct record. | FR-003, FR-013, FR-023, FR-062 | Must | R1.1 · Partial |

## 3.1 Field rules

- **Ticket ID** is the primary job identifier on every screen. Show Customer/Centre CRM ID and Equipment CRM ID alongside it.
- The app must not label a Ticket ID as CRM ID or vice versa.
- The engineer must never see the customer verification code before entry.
- Completion cannot be triggered by a background sync; Close Job is an explicit user action.
- The app must show the server's missing-field list for completion and for extraction; it must not invent values.

---

# 4. Screen inventory

| Screen | Purpose | Key actions | Principal APIs | Offline |
|---|---|---|---|---|
| Login | Sign in/session restore | Phone/password, server URL, sign in | `POST /v1/auth/login` | No |
| Field home | Start work | Capture centre, start ticket, my tickets, proposals, sync status | — | Yes |
| Capture centre | Photograph the centre | Camera, gallery, torch, manual fallback | `POST /v1/submissions`, `POST /v1/submissions/{id}/attachments`, `POST /v1/submissions/{id}/extract` | Queue capture |
| Centre review | Correct extracted fields | Edit, location, voice, duplicate check, submit proposal | `PATCH /v1/submissions/{id}`, `POST /v1/address/resolve`, `POST /v1/centres/match`, `POST /v1/centres/proposals` | Queue |
| My proposals | Track approval | Refresh, open status/comment | `GET /v1/change-requests` | Read cache |
| Service centres | Find an approved centre | Search by name/phone/town | `GET /v1/centres` | Read cache |
| Centre detail | Select equipment/start ticket | Equipment list, add equipment, ticket without equipment | `GET /v1/centres/{id}`, `GET /v1/equipment` | Read cache |
| Nameplate capture | Capture asset identity | Camera/gallery, OCR, manual fallback | `POST /v1/submissions`, attachment, extract | Queue capture |
| Equipment review | Confirm and save asset | Model search, serial, Equipment CRM ID, contract/SW, save | `GET /v1/models`, `POST /v1/equipment` | Queue |
| Create ticket | Raise a Ticket ID | By CRM ID, follow-up, city, centre, PMS, Survey, Installation, Sales; type, reason | `POST /v1/tickets`, `GET /v1/service-types` | Queue |
| My tickets / Team queue | Find work | Search/filter, open | `GET /v1/tickets` | Read cache |
| Ticket detail | Execute the visit | Start, approve/reject/return (manager), job status, observations, materials, quotation, complete, feedback, history | `GET /v1/tickets/{id}`, status/decision/material/verification/complete/feedback | Read cache + queue |
| Observations | Capture visit evidence | Text, checklist, voice, photos | Ticket observation API (new) | Queue |
| Material | Add a part | Search/scan, availability, quantity, serial, status, reason, slip | `GET /v1/materials`, ticket materials, attachments | Queue |
| Quotation | Quote at site | Lines, price/GST, terms, submit/send status | Commercial APIs (new) | Queue draft |
| Completion | Close the visit | Notes, service report, replacement photos, code, Close Job | Verification, attachments, complete, service report | Queue |
| Feedback | Rate the visit | 1–5, comment | `POST /v1/tickets/{id}/feedback` | Queue |
| Settings | Session/device | Server URL, test connection, sign out, version | `GET /health` | Yes |

All screens must show loading, empty, error, retry and offline states. A failed network call must not discard the user's work.

---

# 5. Key field flows

## 5.1 Centre capture and proposal

1. Engineer opens Capture, takes a photo or picks a gallery image.
2. ML Kit OCR runs on-device (Latin first, Devanagari fallback).
3. App creates a submission with a client message ID, phone, capture time and optional location.
4. Original image uploads; API extracts centre/address fields.
5. Review screen shows fields, warnings, auto-fixes and missing fields; engineer corrects, uses location or voice, and checks duplicates.
6. Engineer submits a proposal; the app shows the request status and later the reviewer decision.

## 5.2 Equipment and ticket

1. From an approved centre, the engineer selects an existing asset or captures a nameplate.
2. Extraction proposes make/model/serial/Equipment CRM ID; the engineer confirms and records contract status/software version where visible.
3. Model lookup offers approved models or manual text; the equipment is saved.
4. The engineer chooses a creation path, ticket type and reason; the app creates a Ticket ID and shows the approval state.

## 5.3 Visit execution

1. Start visit records start time and location.
2. Capture observations, checklist and optional voice.
3. If parts are needed, set Parts Awaited and record the parts list; optionally prepare a quotation.
4. Add material lines from availability/search/scan with quantity, serial number, status and evidence.
5. Show quotation approval/delivery and PO status; release updates are visible.

## 5.4 Completion and Close Job

1. Enter completion notes; upload/generate the service report and replacement photos.
2. The server issues the customer code to the customer; the engineer enters it.
3. Close Job shows the completion gate: job status, notes, report, photos, material approvals, manager approval, verification.
4. On success, the ticket completes and the Service Report No. is displayed; feedback is requested.

## 5.5 Offline

- Captures, edits, material lines, observations and completion drafts are written to the local queue with a client ID and idempotency key.
- Attachments queue separately with upload progress and retry; the original file remains until acknowledged.
- WorkManager syncs in order, respects connectivity, and never duplicates records.
- Conflicts (for example, a ticket already completed or a part price changed) are shown to the engineer; the app must not silently overwrite.
- A persistent sync indicator shows pending, syncing, failed and last-sync time.

---

# 6. Data and API contracts

## 6.1 Session and security

- The app uses a per-user JWT; it never holds the service key.
- The token is stored in encrypted storage (Keystore/EncryptedSharedPreferences) before production.
- A 401 clears the session and returns to login; a 403 shows a role error without data.
- The app must not log phone numbers, OCR text, tokens, codes or attachment contents.
- Attachments are uploaded with MIME and size checks; the server validates again.

## 6.2 API expectations

- `/v1` REST/JSON; problem+JSON errors with `code`, `detail`, `fields`, `allowed_actions`, `missing_fields`, `request_id`.
- Writes accept `Idempotency-Key`; the app persists the key with the queued action.
- Lists use cursor pagination; the app must not assume a fixed 50/100-row result.
- Timestamps are UTC; the UI displays IST.
- Ticket responses include Ticket ID, Customer/Centre CRM ID, Equipment CRM ID, job status, allowed actions and verification status.

## 6.3 Device capabilities

| Capability | Requirement |
|---|---|
| Camera | CameraX preview, capture, torch, gallery import; permission rationale and manual fallback |
| OCR | ML Kit Latin + Devanagari; confidence/line count; server fallback where configured |
| Location | FusedLocation; accuracy; permission handling; manual address if unavailable |
| Voice | Speech-to-text or server transcription; review before save; consent notice |
| Barcode | Camera scan for Code 128/QR/EAN as agreed; lookup by barcode |
| Storage | Queue survives restart; attachment cache bounded; cleanup after sync |
| Connectivity | Detect offline/online; retry/backoff; no duplicate submissions |

---

# 7. Non-functional requirements

| ID | Requirement | Acceptance |
|---|---|---|
| AND-NFR-01 | A new Ticket ID is created in ≤ 5 minutes; common actions ≤ 3 taps from home. | Usability test with 8 engineers. |
| AND-NFR-02 | Offline capture survives app restart and syncs once without loss. | Airplane-mode test; replay test. |
| AND-NFR-03 | Cold start ≤ 3 s on the pilot device; capture-to-review ≤ 5 s excluding OCR/LLM. | Device benchmark. |
| AND-NFR-04 | No service key or PII in logs/local plain storage; JWT encrypted; screenshots restricted where configured. | Security review. |
| AND-NFR-05 | Works on Android 8.0+ with camera, GPS and enough storage; supported fleet confirmed under OQ-28. | Device matrix. |
| AND-NFR-06 | UI is usable one-handed on a 5.5–6.7-inch screen; 48 dp touch targets; high-contrast status. | UX review. |
| AND-NFR-07 | English UI with Hindi/Marathi OCR and voice input; IST display. | Language test. |
| AND-NFR-08 | Battery and data use are bounded; background sync respects OS limits. | Profiling on pilot device. |
| AND-NFR-09 | Crash-free sessions ≥ 99.5%; failed syncs visible and retryable. | Pilot telemetry. |
| AND-NFR-10 | Accessibility: content descriptions, focus order, scalable text. | Accessibility audit. |

---

# 8. Acceptance and UAT

| ID | Scenario | Expected result | Consolidated |
|---|---|---|---|
| AND-UAT-01 | Sign in and session restore | Valid user reaches home; expired/invalid session returns to login; no service key on device | UAT-28 |
| AND-UAT-02 | Capture a centre offline | Capture, OCR and review work; submission queues and syncs once | UAT-29 |
| AND-UAT-03 | Duplicate centre | Candidates show score/reasons; proposal links or abandons | UAT-04 |
| AND-UAT-04 | Nameplate capture | Serial/Equipment CRM ID/model extracted; evidence linked to equipment | UAT-05 |
| AND-UAT-05 | Ticket creation paths | CRM ID, follow-up, city, centre and PMS paths create the correct Ticket ID | UAT-15, UAT-16 |
| AND-UAT-06 | Survey and installation | Existing/New paths capture the required data and request approval | UAT-17, UAT-18 |
| AND-UAT-07 | Job status | Parts Awaited, Incomplete and Under Observation require the right fields; Complete enables closure | UAT-19 |
| AND-UAT-08 | Material search/scan | Search and barcode resolve the part; availability and price show; line saves | UAT-21, UAT-22 |
| AND-UAT-09 | Quotation at site | Lines, GST, PDF/status and delivery state are correct | UAT-23 |
| AND-UAT-10 | Service report and Close Job | Missing items are listed; report/photos required; closing succeeds only when complete | UAT-25 |
| AND-UAT-11 | Customer code | Code is not shown before entry; invalid/expired/locked states are clear | UAT-26 |
| AND-UAT-12 | Feedback | Feedback is recorded once after completion | UAT-10 |
| AND-UAT-13 | Notifications | Approval/correction/parts/completion deep-link to the right ticket | UAT-07 |
| AND-UAT-14 | Conflict | A ticket changed on the server surfaces a clear conflict and does not overwrite | UAT-29 |
| AND-UAT-15 | Device loss | Token is encrypted; sign-out/401 clears access; no cached data for another user | UAT-28 |

---

# 9. Dependencies, decisions and risks

## 9.1 Dependencies

- Backend APIs for identity, submissions, master data, tickets, inventory, commercial, completion, notifications and documents.
- D-02 identifier formats, D-04 customer code delivery, D-05 part master/prices/barcode, D-07 job-status labels, D-08 WhatsApp.
- OQ-02 centre document types, OQ-09 templates, OQ-11 code policy, OQ-15 DPDP, OQ-17 identifier import, OQ-19 part data, OQ-23 voice languages, OQ-26 signature, OQ-27 providers, OQ-28 device list.

## 9.2 Risks and controls

| Risk | Control |
|---|---|
| Offline data loss | Durable queue, client IDs, idempotency, restart test, sync indicator |
| Duplicate submission | Client message ID + idempotency; server unique constraint |
| OCR poor on real signboards | On-device + server fallback; correction UI; pilot |
| Voice transcription errors | Transcript review; type fallback; consent/retention |
| Barcode not in master | Not-found state; search; master-data request |
| Token theft/loss | Encrypted storage, expiry/revocation, 401 clear, device policy |
| Device fragmentation | Supported-device list, minSdk 26, test matrix |
| Customer code visible to engineer | Remove code display; deliver to customer only |
| App distribution | Private Play/MDM, version check, forced update path |

---

# 10. Release plan

| Release | Android scope | Exit criteria |
|---|---|---|
| R1 | Current capture, review, equipment, ticket, start, materials, completion, feedback | Existing emulator/tests pass |
| R1.1 | AND-01, 02, 05, 06, 08, 09, 11–15, 17, 20–24, 27, 28, 30 | UAT-13–UAT-20, UAT-25–UAT-28 pass; offline not yet required |
| R1.2 | AND-16, 18, 19, 29 | Quotation and part availability/barcode pass UAT-21–UAT-24 |
| R2 | AND-25, 26 | Push and offline queue pass UAT-29; crash-free target |

---

# Appendix A — Screen-to-API map

| Screen | APIs |
|---|---|
| Login | `POST /v1/auth/login` |
| Capture centre | `POST /v1/submissions`, attachment upload, extract |
| Centre review | PATCH submission, address resolve, centres match, proposal |
| Proposals | `GET /v1/change-requests?requester_phone=...` |
| Service centres | `GET /v1/centres`, `GET /v1/equipment` |
| Nameplate | submission create, attachment, extract |
| Equipment | `GET /v1/models`, `POST /v1/equipment` |
| Create ticket | `GET /v1/service-types`, `POST /v1/tickets` |
| Tickets | `GET /v1/tickets`, `GET /v1/tickets/{id}` |
| Material | `GET /v1/materials`, ticket materials, attachments, barcode lookup |
| Quotation | commercial APIs (new) |
| Completion | verification, verify-code, attachments, complete, service report |
| Feedback | `POST /v1/tickets/{id}/feedback` |
| Settings | `GET /health` |

# Appendix B — Current app state

| Area | Current state | Gap |
|---|---|---|
| Auth | Phone/password, DataStore token | Encrypted storage, 401 clear, refresh/revocation |
| Centre | Capture, ML Kit, extraction, review, duplicate, proposal | Update proposal, address prefill, voice |
| Equipment | Nameplate, model search, save | Equipment CRM ID/contract/SW, evidence link |
| Tickets | Create from centre, list, detail, decisions, start | CRM ID/Follow-up/city/PMS/Survey/Installation, search, assignment, job status |
| Materials | Search, five statuses, slip | Availability, price, image, barcode, serial |
| Quotation | Not built | Full R1.2 |
| Completion | Notes, evidence, code issue/display, gate, feedback | Customer-held code, service report, replacement photos, Close Job outcome |
| Offline | Room/WorkManager legacy flow | Not wired to v1; build R2 |

# Appendix C — Glossary

| Term | Meaning |
|---|---|
| **Ticket ID** | Primary operational identifier of a visit. |
| **CRM ID** | Customer/Centre identifier. |
| **Equipment CRM ID** | Asset identifier on the equipment sticker. |
| **Service Report No.** | Report document number generated at completion. |
| **Parts Awaited** | App label: Parts Request; job cannot continue until parts are issued. |
