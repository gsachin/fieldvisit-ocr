# BRD Traceability

> **Superseded as the business baseline (26 November 2026).** The consolidated
> [`Anita_Medical_Field_Service_BRD_v2.2.md`](Anita_Medical_Field_Service_BRD_v2.2.md) records the
> current scope, requirement status and implementation review. This file reflects the v1.0 baseline;
> its S6 rows map to tests that are not yet present (`test_reports.py`, `test_catalogue.py`,
> `test_admin.py`). Reconcile against BRD v2.2 §2.4, Chapter 7 and Chapter 14 before using it as a
> delivery gate.

| | |
|---|---|
| Version | 1.0 |
| Date | 1 November 2026 |
| Source | `Anita_Medical_BRD.docx` v1.0 (22 Oct 2026) |
| Design | [`hld.md`](hld.md), [`lld.md`](lld.md) |

Every BRD line item is mapped through the same hierarchy:

```
L0  Business objective (BO)
 └ L1 Capability (C)
    └ L2 BRD line item (FR / NFR / UAT / rule / entity)
       └ L3 HLD component
          └ L4 LLD artifact (endpoint, table, service, validation)
             └ L5 Verification (test, evidence, phase gate)
```

Phase codes: **S2** centre capture, **S3** dashboard v1, **S4** equipment/tickets/approvals,
**S5** materials/completion/feedback, **S6** reports/catalogue/configuration. A phase means the
item is implemented and verified by that milestone, not before.

## 1. Business objectives

| ID | BRD objective | Capability | HLD | Phase |
|---|---|---|---|---|
| BO-01 | Capture centre/site information from mobile photographs sent through the Android app | C-01, C-03 | §5, §7.1 | S2 |
| BO-02 | Extract visible text with OCR and use GPS to suggest structured address fields | C-04, C-05, C-06 | §6, §7.1 | S2 |
| BO-03 | Let users review and correct extracted information before it becomes master data | C-03, C-09 | §7.1 | S2 |
| BO-04 | Detect duplicate centres and keep updates controlled and auditable | C-07, C-09 | §7.1, §8 | S2 |
| BO-05 | Record equipment, service purpose, approval, completion evidence and history | C-10, C-11, C-12, C-14 | §7.2, §7.3 | S4–S5 |
| BO-06 | Track materials and update inventory only through approved transactions | C-13 | §7.3 | S5 |
| BO-07 | Give managers an approval queue and status notifications | C-12, C-15, C-17 | §7.1, §10 | S3–S4 |
| BO-08 | Maintain reusable address, centre, equipment, model and material masters | C-08, C-10, C-13 | §8 | S2–S5 |
| BO-09 | Publish only approved catalogue data; keep internal data private | C-18, C-17 | §7.4, §11 | S6 |

## 2. User roles

| ID | BRD role | Enforcement | Phase |
|---|---|---|---|
| R-01 | Field visitor / service engineer | `field_visitor` role; Android app only; creates submissions, proposals, tickets | S2 |
| R-02 | Reporting manager / service supervisor | `reporting_manager`; approval queue and ticket decisions | S3 |
| R-03 | Master-data administrator | `master_data_admin`; centre, address, model decisions | S3 |
| R-04 | Inventory/store user | `inventory_user`; material approvals and ledger | S5 |
| R-05 | Website/content administrator | `website_admin`; publication flags and catalogue sync | S6 |
| R-06 | System administrator | `system_admin`; users, roles, configuration, audit, retention | S6 |

## 3. Functional requirements

| FR | BRD line item | Capability | HLD | LLD artifact | Phase | Verification |
|---|---|---|---|---|---|---|
| FR-001 | Receive images/text from the Android app, associate sender, message ID, timestamp and workflow | C-01, C-03 | C-03 | `POST /v1/submissions`; `submissions` table | S2 | `test_submissions.py::test_create_submission_stores_location` |
| FR-002 | Map sender phone to an authorised user or controlled registration | C-02 | C-02 | `POST /v1/users/resolve`, `/register`; `users`, `roles`, `user_roles` | S2 | `test_identity.py` |
| FR-003 | Store the original image or secure reference with upload metadata and linked record | C-03 | C-03 | `POST /v1/submissions/{id}/attachments`; `attachments` | S2 | `test_submissions.py::test_attachment_upload_and_content` |
| FR-004 | Capture GPS and timestamp from image metadata or an Android location share | C-03, C-06 | C-03 | `submissions.location_*`, `location_shared_at`, `captured_at`, `received_at` | S2 | `test_submissions.py::test_create_submission_stores_location` |
| FR-005 | Suggest district, locality, post office and PIN; mark unverified | C-06 | C-06 | `POST /v1/address/resolve`; `addresses.verification_status` | S2 | `test_addresses.py` |
| FR-006 | Extract owner, phone, centre name, services, hours, visit date and address | C-04, C-05 | C-04 | `POST /v1/submissions/{id}/extract`; `centre_prompt.py`, `centre_schema.py` | S2 | `test_centre_extraction.py` |
| FR-007 | Present extracted fields and allow correction before submission | C-03 | C-03 | `GET`/`PATCH /v1/submissions/{id}` | S2 | `test_submissions.py::test_patch_correction` |
| FR-008 | Keep extracted submissions separate from approved master data | C-03, C-09 | §8 | `submissions` vs `centres`; `centre_change_requests` | S2 | `test_centres.py::test_proposal_does_not_create_centre` |
| FR-009 | Search duplicate candidates by name, phone, address, PIN, coordinates, centre code | C-07 | C-07 | `POST /v1/centres/match`; `matching.py` | S2 | `test_matching.py` |
| FR-010 | Show existing details, request confirmation, retain prior values and decisions | C-09 | C-09 | `centre_change_requests`; `POST /v1/centres/{id}/change-requests`; decision endpoint | S2 | `test_centres.py::test_update_requires_approval_and_increments_version` |
| FR-011 | Reusable address master with structured fields linked to centre/equipment/visit | C-08 | C-08 | `addresses`; `centres.address_id` | S2 | `test_centres.py::test_approval_creates_master_audit_and_outbox` |
| FR-012 | Unique centre ID with name, owner/contact, phone, address, coordinates, services, hours, status, audit | C-08 | C-08 | `centres` table; `GET /v1/centres` | S2 | `test_centres.py::test_approval_creates_master_audit_and_outbox` |
| FR-013 | Accept and store equipment nameplate/serial photo against ticket and equipment | C-10 | C-10 | `attachments.kind=serial_photo`; `equipment` | S4 | `test_nameplate_extraction.py::test_serial_photo_is_stored_against_an_equipment_submission` |
| FR-014 | Extract serial number, make and model and ask the visitor to confirm | C-04, C-10 | C-04 | `nameplate-v1` prompt/schema/validation; `POST /v1/submissions/{id}/extract` | S4 | `test_nameplate_extraction.py::test_nameplate_extraction_returns_equipment_fields` |
| FR-015 | Offer searchable approved models and manual entry; flag unknown models | C-10 | C-10 | `GET /v1/models`; `equipment.model_text`; review flag | S4 | `test_masters.py::test_model_is_created_and_searchable`, `test_equipment_is_created_against_a_centre_and_model` |
| FR-016 | Model master with code, name, brand, family, active and publication fields | C-10 | C-10 | `models` table; `GET`/`POST /v1/models` | S4 | `test_masters.py::test_model_is_created_and_searchable` |
| FR-017 | Service purpose AMC, preventive, ad-hoc, breakdown, configurable | C-11 | C-11 | `service_types`; `GET /v1/service-types` | S4 | `test_masters.py::test_service_types_are_listed` |
| FR-018 | Unique ticket linked to centre, equipment, visitor, service type, photos, location, timestamps | C-11 | C-11 | `POST /v1/tickets`; `tickets`; `ticket_events` | S4 | `test_tickets.py::test_approval_service_type_creates_a_pending_ticket`, `test_ticket_links_to_equipment_at_the_centre` |
| FR-019 | Configurable approval rules by service type, material, quantity/value | C-12 | C-12 | `approval_rules`; `requires_approval`; decision service; material/quantity rules S5 | S4 | `test_tickets.py::test_approval_service_type_creates_a_pending_ticket`, `test_business_development_ticket_is_approved_immediately` |
| FR-020 | Approval queue with details, photos, proposed changes and history; approve/reject/return | C-12, C-17 | C-12 | `GET /v1/change-requests`; `POST /v1/change-requests/{id}/decision`; dashboard queue | S2–S3 | `test_centres.py::test_queue_lists_pending_requests` |
| FR-021 | Notify visitor and manager about submission, decisions, corrections, completion, failures | C-15 | C-15 | `notifications_outbox`; dashboard ticket queue; push/in-app delivery (L) | S4 | `test_tickets.py::test_ticket_notifications_are_queued`, dashboard smoke ticket decision |
| FR-022 | Statuses Draft, Submitted, Pending Approval, Approved, In Progress, Awaiting Information, Completed, Rejected, Cancelled | C-11 | C-11 | `tickets.status`; `ticket_events`; transition validator; Android and dashboard ticket screens | S4 | `test_tickets.py::test_manager_approves_and_field_user_starts_the_ticket`, `test_invalid_transition_is_rejected`, `test_returned_ticket_can_be_corrected_and_resubmitted`; Android emulator and dashboard smoke |
| FR-023 | Store material slip and used/damaged/returned/replaced evidence | C-13 | C-13 | `POST /v1/tickets/{id}/attachments`; `attachments.kind=material_slip`; `inventory_transactions.evidence_attachment_id` | S5 | `test_inventory.py::test_material_evidence_is_linked_to_the_ticket` |
| FR-024 | Capture item code/name, quantity, unit, type, reason, evidence, submitting user | C-13 | C-13 | `POST /v1/tickets/{id}/materials`; `inventory_transactions` | S5 | `test_inventory.py::test_material_transaction_changes_stock_only_after_approval` |
| FR-025 | Traceable inventory transactions; stock changes only under approval rules | C-13 | C-13 | `inventory_transactions.status`; `POST /v1/inventory/transactions/{id}/decision`; balances | S5 | `test_inventory.py::test_material_transaction_changes_stock_only_after_approval` |
| FR-026 | Append each service visit, purpose, summary, materials, attachments, approval and completion to equipment history | C-11 | C-11 | `ticket_events`; `GET /v1/equipment/{id}/history` | S5 | `test_equipment_history.py::test_equipment_history_includes_materials_approval_completion_and_feedback` |
| FR-027 | Owner/centre code at completion; bind to ticket/centre; expiry and attempt limits; log outcome | C-14 | C-14 | `verification_codes`; `POST /v1/tickets/{id}/verification`, `/verify-code` | S5 | `test_verification.py` |
| FR-028 | Prevent completion when mandatory fields, evidence or approvals are missing; explain what remains | C-14 | C-14 | `POST /v1/tickets/{id}/complete`; completion validator; `missing_fields` | S5 | `test_completion.py::test_completion_explains_missing_steps`, `test_completion_waits_for_material_approval` |
| FR-029 | Receive feedback, close the ticket, send brochure with thank-you | C-15, C-11 | C-11 | `tickets.feedback_*`; `POST /v1/tickets/{id}/feedback`; outbox | S5 | `test_completion.py::test_feedback_is_recorded_after_completion` |
| FR-030 | Filter visits and materials by date, district, centre, engineer, model, service type, status, approval | C-17 | C-17 | report endpoints; dashboard reports | S6 | `test_reports.py` |
| FR-031 | Display only approved publishable catalogue fields; never internal records | C-18 | C-18 | `models.website_published`; export projection | S6 | `test_catalogue.py::test_private_fields_never_exported` |
| FR-032 | Controlled catalogue sync with last-sync status, error logging and retry | C-18 | C-18 | `catalogue_sync_events` (L); sync job | S6 | `test_catalogue.py::test_sync_retry` |
| FR-033 | Audit creation, edits, decisions, inventory movements, code attempts, integration events | C-16 | C-16 | `audit_log`; `ticket_events` | S2 (centre) | `test_centres.py::test_approval_creates_master_audit_and_outbox` |
| FR-034 | Handle unreadable images, missing GPS, unknown models, duplicates, delivery and integration outages | C-01, C-04, C-07 | §12 | error catalogue; `warnings`; review queues | S2 (extraction/matching) | `test_centre_extraction.py::test_extract_without_text_returns_422` |
| FR-035 | Export filtered visit and inventory reports | C-17 | C-17 | export endpoints; dashboard | S6 | `test_reports.py::test_export` |
| FR-036 | Configure service types, mandatory fields, approval rules, user-manager mapping, templates | C-16, C-17 | C-17 | `service_types`, `approval_rules`, `MANDATORY_CENTRE_FIELDS`, `teams` | S6 | `test_admin.py` |

## 4. Non-functional requirements

| NFR | BRD line item | HLD design | LLD artifact | Phase | Verification |
|---|---|---|---|---|---|
| NFR-01 | RBAC, least privilege, secure storage, encrypted transport, protected secrets, audit | §11 | service key + actor; role checks; attachment auth; `audit_log` | S2–S3 | auth tests, security review |
| NFR-02 | Privacy notice, purpose, retention, access and deletion for photos, GPS, contacts | §11 | no PII logs; configurable attachment retention; deletion workflow | Before pilot | DPDP review evidence |
| NFR-03 | Idempotent message processing; retries do not duplicate tickets or stock | §12 | `Idempotency-Key`; unique `message_id`; transactional outbox | S2 | `test_idempotency.py` |
| NFR-04 | Agree measurable response targets | §12 | P95 reads ≤ 300 ms, writes ≤ 500 ms, extraction ≤ 8 s excluding model | S6 | load test |
| NFR-05 | Concise prompts, correction and back paths, no re-entry | §10 | `missing_fields`, `allowed_actions`, `PATCH` submissions | S2 | API tests |
| NFR-06 | Backup, restore, retry queues, failure alerts, support ownership | §12 | backup runbook; outbox retry; health/ready | S6 | operations runbook |
| NFR-07 | Retain before/after values for edits, approvals, movements, code verification | §11 | `audit_log.before/after`; `ticket_events` | S2 | audit tests |
| NFR-08 | Validate required fields, PIN formats, model identifiers, units, duplicate candidates | §7 | field validators; matching service | S2 | validation tests |
| NFR-09 | Confirm image formats, languages, browsers, dashboard devices | §12 | JPEG/PNG/WebP/PDF; Latin + Devanagari; responsive dashboard | S2–S3 | upload tests, browser matrix |

## 5. Data entities

| DM | BRD entity | Tables | Phase |
|---|---|---|---|
| DM-01 | Centre Capture / Submission | `submissions` | S1–S2 |
| DM-02 | Approved Centre / Site Master | `centres` | S1–S2 |
| DM-03 | Centre Update / Version History | `centre_change_requests`, `audit_log` | S1–S2 |
| DM-04 | Address Master | `addresses` | S1–S2 |
| DM-05 | Equipment / Installed Base | `equipment` | S1, S4 |
| DM-06 | Product / Model Master | `models` | S1, S4 |
| DM-07 | Visit / Service Ticket | `tickets` | S1, S4 |
| DM-08 | Visit Attachment | `attachments` | S1–S2 |
| DM-09 | Approval History | `ticket_events`, `approval_rules` | S1, S4 |
| DM-10 | Material Master / Inventory Ledger | `materials`, `inventory_transactions` | S1, S5 |
| DM-11 | Owner / Centre Verification | `verification_codes` | S1, S5 |

Supporting entities outside the BRD's list: `users`, `roles`, `user_roles`, `teams`,
`team_members`, `service_types`, `notifications_outbox`, `idempotency_keys`.

## 6. Business rules

| BR | BRD rule | Enforcement | Phase |
|---|---|---|---|
| BR-01 | OCR and geocoding are assistive; users can correct; critical changes need approval | `warnings`, `auto_fixes`, `PATCH`, change requests | S2 |
| BR-02 | Preserve original evidence and extracted values subject to retention | `attachments`, `submissions.extraction`, audit | S2 |
| BR-03 | Duplicates never silently overwrite; use change request and version history | `centre_change_requests`, `centres.version` | S2 |
| BR-04 | Geocoded values are suggestions until verified; mark low confidence | `addresses.verification_status`, `source` | S2 |
| BR-05 | Centre, equipment and visit are separate entities; many visits per equipment | FKs `equipment.centre_id`, `tickets.equipment_id` | S4 |
| BR-06 | No inventory change from a slip alone; confirm items and follow rules | `inventory_transactions.status` proposed→approved | S5 |
| BR-07 | Owner code verification is separate from manager and inventory approval; avoid plaintext | `verification_codes.code_hash`, separate endpoint | S5 |
| BR-08 | Keep internal visits and personal data out of public catalogue | publication projection, `website_published` | S6 |
| BR-09 | Distinguish server received, user-reported and image-captured time; define timezone | `received_at`, `captured_at`, `location_shared_at`; UTC | S2 |

## 7. UAT scenarios

| UAT | BRD scenario | Expected result | Mapped test | Phase |
|---|---|---|---|---|
| UAT-01 | New centre photo | Fields extracted, presented for correction, saved as proposed | `test_centre_extraction.py`, `test_centres.py::test_proposal_does_not_create_centre` | S2 |
| UAT-02 | No GPS in photo | App asks for location or manual address; nothing invented | `test_submissions.py::test_submission_without_location_is_allowed`, prompt rules | S2 |
| UAT-03 | Address enrichment | Suggestions shown with verification status; correctable | `test_addresses.py` | S2 |
| UAT-04 | Duplicate centre | Existing summary shown; update proposed; approved value unchanged until decision | `test_matching.py`, `test_centres.py::test_update_requires_approval_and_increments_version` | S2 |
| UAT-05 | Unknown model | Approved model search or manual entry; unmatched routed for review | `test_masters.py::test_equipment_requires_a_model`, `test_model_is_created_and_searchable` | S4 |
| UAT-06 | Service purpose | Type and timestamp stored against a unique ticket | `test_tickets.py::test_approval_service_type_creates_a_pending_ticket`, `test_business_development_ticket_is_approved_immediately` | S4 |
| UAT-07 | Manager approval | Correct queue; decision and notifications logged | `test_centres.py::test_queue_lists_pending_requests`, `test_tickets.py::test_manager_approves_and_field_user_starts_the_ticket`, `test_ticket_notifications_are_queued` | S3–S4 |
| UAT-08 | Material consumption | Slip and quantities linked; ledger updates only per rules | `test_inventory.py`, dashboard inventory smoke | S5 |
| UAT-09 | Invalid/expired code | Visit not completed; failed attempt logged; retry offered | `test_verification.py::test_expired_code_is_rejected_and_can_be_reissued`, `test_failed_attempt_limit_locks_the_code` | S5 |
| UAT-10 | Successful completion | Required fields, evidence, approvals and code validated; ticket closes; notified | `test_completion.py::test_completion_succeeds_with_evidence_and_owner_code`, Android emulator flow | S5 |
| UAT-11 | Website privacy | Only approved catalogue visible; internal data private | `test_catalogue::test_private_fields_never_exported` | S6 |
| UAT-12 | Repeated webhook | Retries create no duplicate tickets or stock | `test_idempotency.py::test_decision_replay_does_not_create_a_second_centre` | S2 |

## 8. Reports

| RS | BRD report | Data source | Phase |
|---|---|---|---|
| RS-01 | Visit summary by date, district, centre, engineer, model, service purpose | `tickets`, `centres`, `users`, `models` | S6 |
| RS-02 | Pending approvals, ageing, rejected, awaiting correction | `centre_change_requests`, `tickets`, `ticket_events` | S3–S4 |
| RS-03 | Equipment service history by serial/model/centre with attachments and materials | `equipment`, `tickets`, `ticket_events`, `attachments` | S5 |
| RS-04 | Material consumption, damage/returns, by ticket/engineer/centre, stock exceptions | `inventory_transactions`, `materials` | S5 |
| RS-05 | New centres, proposed updates, duplicate candidates, address verification | `centres`, `centre_change_requests`, `addresses` | S3 |
| RS-06 | Android delivery, OCR, geocoding and catalogue sync errors | `notifications_outbox`, extraction errors, geocoder logs, sync events | S6 |

## 9. Integrations

| IN | BRD integration | Decision | Owner | Phase |
|---|---|---|---|---|
| IN-01 | Android app distribution and push | App build, private Play/MDM, FCM notifications, version policy | Client IT / backend | S3.5 |
| IN-02 | OCR / image extraction | Provider interface; PaddleOCR candidate; passthrough allowed | Backend | S2 |
| IN-03 | Reverse geocoding / address data | Provider interface; Nominatim development only; licensed production | Backend | S2 |
| IN-04 | Website / CMS | Approved catalogue projection, retry and last-sync status | Backend + website owner | S6 |
| IN-05 | ERP / inventory | Out of scope until system of record confirmed | Client | Not planned |
| IN-06 | Email / SMS / identity | Not used; the Android app is the field channel; dashboard uses password/JWT | Backend | S3 |

## 10. Open questions and design assumptions

| OQ | BRD question | Assumption until answered | Phase |
|---|---|---|---|
| OQ-01 | Who is the visitor; can one number hold multiple roles? | `users` supports many roles per phone; default `field_visitor` | S2 |
| OQ-02 | Which photo captures a centre? | `centre_card` handles signboard, letterhead and service form | S2 |
| OQ-03 | Does a new centre need manager, master-data or both approvals? | `master_data_admin` or `reporting_manager` may decide | S2 |
| OQ-04 | Which fields are mandatory? | Configurable `MANDATORY_CENTRE_FIELDS`; defaults in LLD §7.5 | S2 |
| OQ-05 | Authoritative address source? | Geocoder interface; all suggestions marked `suggested` | S2 |
| OQ-06 | What defines a duplicate; distance threshold? | Weighted score; `MATCH_THRESHOLD=0.55`; 50 m distance override | S2 |
| OQ-07 | Existing equipment register? | No import until provided; serial unique within a centre, not globally | S4 |
| OQ-08 | System of record for product, material, inventory? | Local master and ledger; ERP integration deferred | S5 |
| OQ-09 | Full service types and checklists? | Seeded five types plus `other`; checklist JSON | S4 |
| OQ-10 | Which visits need pre-approval? | Service-type flag enforced; `approval_rules` seeded by configuration later | S4 |
| OQ-11 | Owner code generation, delivery, expiry, one-time use? | Server-generated 6 digits, hashed, 15 min, 3 attempts | S5 |
| OQ-12 | Stock timing and reconciliation? | Transactions proposed then approved; no stock from evidence alone | S5 |
| OQ-13 | Which fields are public? | `website_published` per model; explicit allow-list export | S6 |
| OQ-14 | Users, regions, languages, support SLA, retention, export needs? | Config-driven; retention policy before pilot | S6 |
| OQ-15 | Privacy notices for GPS and contact photos? | DPDP notice required before pilot; no production upload without it | Pre-pilot |

## 11. Phase gate summary

| Phase | BRD coverage |
|---|---|
| S1 | Schema for every entity; no business endpoints |
| S2 | FR-001–FR-012, FR-020 (centre queue), FR-033 (centre audit), NFR-03, NFR-05, NFR-07, NFR-08, UAT-01–04, UAT-12 |
| S3 | Dashboard login, centre approval queue, submission review, duplicate resolution; UAT-07 (centre). Implemented 1 Nov 2026. |
| S3.5 | Android client and mobile auth. Backend user-token path and Android v1 centre flow implemented 1 Nov 2026; offline queue and push next. |
| S4 | FR-013–FR-022, FR-034 (model/ticket exceptions), UAT-05–07. Backend, Android and dashboard implemented 1 Nov 2026. |
| S5 | FR-023–FR-029, FR-034 (completion), UAT-08–10. Backend, Android and dashboard implemented 1 Nov 2026. |
| S6 | FR-030–FR-032, FR-035–FR-036, NFR-04, NFR-06, NFR-09 (browser), UAT-11 |

A requirement is considered delivered only when its mapped test or evidence exists and passes.
