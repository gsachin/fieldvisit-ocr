# Replacement Evidence Upload — Feature Implementation Document

**Provision to upload replacement photos for Replaced material movements on the Android Complete visit screen (Backend + Mobile implementation record)**

| Document control | Value |
|---|---|
| Document title | Replacement Evidence Upload — Feature Implementation Document |
| Version | 1.0 |
| Date | 31 December 2026 |
| Status | **Implemented and verified** (backend + Android) |
| Audience | Product Owner / TPO, backend / Android engineers, QA/UAT, operations and training |
| Feature origin | RCA of TKT-2026-59DF63BC (`Testing_bugs/RCA_TKT-2026-59DF63BC_Visit_Not_Closing.docx`) — gap section 7 (F1–F3) |
| Requirement | Provide a provision for uploading the required images (replacement evidence) for a Replaced material movement, including from the Complete visit screen — because the screen previously showed *"Still required: replacement photo — Upload evidence for each replaced part."* with no way to add it |
| Business rule reference | BR-18, FR-028 (revised), FR-062; F-05 replacement-photo completion gate |

---

## 1. Feature summary

The completion gate requires every approved `Replaced` material movement to have its own evidence attachment (`inventory_transactions.evidence_attachment_id`) before a ticket can be closed as **Job completed**. Previously the Android app had no place to provide that photo after the movement was saved/approved, and the Add material form did not require evidence for `Replaced`. This feature adds:

1. **Backend endpoint** to attach or replace evidence on an existing ticket material movement while the ticket is open.
2. **Android Complete visit screen — "Replacement evidence" card** listing each replaced part that lacks a photo, with an **Attach replacement photo** action (photo picker → upload → link → warning clears).
3. **Android Add material prevention** — Movement = **Replaced** now requires a replacement photo / material slip before **Submit for approval**.

No database migration was needed: the feature uses the existing `inventory_transactions.evidence_attachment_id` column, existing attachment storage/evidence pipeline, and existing ticket event/audit plumbing.

---

## 2. Problem addressed

From the RCA: ticket TKT-2026-59DF63BC had an approved `Replaced` movement **X-ray tube fuse 5A (MAT-DEMO-001)** with `evidence_attachment_id = NULL`. Every Complete visit attempt correctly returned `422 COMPLETION_INCOMPLETE` with `missing_fields: ["replacement_photo"]`, but:

- The Complete visit screen only offered the single general **Completion evidence** photo (a different gate).
- There was no button to upload a replacement photo.
- There was no API/UI to link evidence to an existing/approved transaction.
- The Add material form allowed `Replaced` without evidence, so the dead end could be created silently.

Full incident analysis and timeline: `Testing_bugs/RCA_TKT-2026-59DF63BC_Visit_Not_Closing.docx` / `.md`.

---

## 3. Scope

| Area | In scope | Out of scope |
|---|---|---|
| Backend | New evidence-link endpoint on ticket material movements; validation; ticket event + audit; OpenAPI / contracts / registry / authorization matrix | Web dashboard completion/outcome panel (tracked in `Ticket_Outcome_and_Assignment_Gap_Analysis_and_Solution_v1.0`) |
| Android | Complete visit Replacement evidence card (per replaced part); photo picker upload; Add material `Replaced` evidence requirement; unit tests; APK build | Web UI for uploading material evidence; push notification (T13) |
| Data | Existing `evidence_attachment_id`, attachments, events, audit; no migration | Multiple photos per single replaced transaction (see §13 limitations) |

---

## 4. Solution design

### 4.1 Backend — attach/replace evidence on an existing movement

**Route:** `POST /v1/tickets/{ticket_id}/materials/{transaction_id}/evidence`
**Auth:** `require_actor` + `_ensure_update` (ticket owner / assigned manager / system admin)
**Header:** `Idempotency-Key` required (same convention as other ticket mutations)
**Body:** `MaterialEvidenceUpdate` → `{ "evidence_attachment_id": "<attachment uuid>" }`
**Response:** `200 OK` → `MaterialTxnOut` with the updated `evidence_attachment_id`

**Rules implemented in `inventory_service.attach_ticket_material_evidence`:**

| Check | Behaviour |
|---|---|
| Transaction belongs to ticket | Else `404` (avoids cross-ticket linking) |
| Ticket status | Must be `approved`, `in_progress` or `awaiting_information` (i.e. `MATERIAL_TICKET_STATUSES`); closed/completed/rejected/cancelled → `409 INVALID_TICKET_TRANSITION` |
| Movement status | Rejected movement cannot receive evidence → `409 INVALID_TICKET_TRANSITION`; proposed or approved allowed |
| Attachment | Must exist, belong to this ticket, and be kind `material_slip` or `other` (`MATERIAL_EVIDENCE_KINDS`); else `422 VALIDATION_FAILED` with field `evidence_attachment_id` ("Upload a material slip or photo to this ticket first.") |
| Same attachment already linked | Returns the row unchanged (200) |
| Replace existing evidence | Allowed; previous id stored in audit `before` |
| Effects | Sets `evidence_attachment_id`; adds ticket event `ticket.material_evidence` with payload `{transaction_id, material_code, transaction_type, evidence_attachment_id}`; audits `inventory.evidence_attached` on entity `inventory_transaction` |

The completion gate code (`_completion_missing`) is unchanged — it still requires the approved `Replaced` transaction to point to an attachment of the ticket. This endpoint simply provides the missing way to satisfy it.

### 4.2 Android — Complete visit screen: Replacement evidence card

In `CompletionScreen.kt`, when outcome is **Job completed**, a **Replacement evidence** card appears for every movement where `transactionType == "replaced"`, `status != "rejected"`, and `evidenceAttachmentId` is blank (proposed or approved), driven by `replacementEvidenceRequired(materials)` in `CompletionViewModel.kt`:

- Header text: *"Upload a replacement photo for each replaced part. Completion is blocked until every replaced part has one."*
- Each row: material name (for example **X-ray tube fuse 5A**), meta line `MAT-DEMO-001 · 1 pcs · Approved`, and a button **Attach replacement photo**.
- Tapping the button opens the Android photo picker (`PickVisualMedia`); the selected image is copied to the app cache and the ViewModel:
  1. uploads it to the ticket as an attachment (`kind = material_slip`);
  2. calls the new `attachTicketMaterialEvidence` endpoint with the attachment id;
  3. replaces the movement in local state with the returned updated row;
  4. shows **"Replacement photo attached."**, removes the row from the card, and clears `replacement_photo` from `missingFields` when no replaced part remains missing.
- Multiple replaced parts each show their own row/button; uploads are serialised by `uploadingReplacementTransactionId` (buttons disabled while one upload is in progress).
- The prior warning mapping now includes `replacement_photo → "replacement photo"` in `MISSING_LABELS`.
- Completion screen `load()` now also fetches `GET /v1/tickets/{id}/materials` so the list is available before any failed attempt.

### 4.3 Android — Add material prevention

- `MaterialForm.missingFields()` adds `"replacement photo"` when `transactionType == "replaced"` and `evidencePath` is blank; `MaterialViewModel.submit` blocks and shows *"Enter replacement photo before saving."*
- `MaterialScreen.kt` section label changes to **Replacement photo / material slip** for `Replaced`, shows the hint *"Required for a Replaced movement — attach a photo of the replaced part."*, and the button reads **Attach replacement photo**.

### 4.4 End-to-end user flow

1. Field engineer records a `Replaced` material in **Add material** → attaches the replacement photo (mandatory) → **Submit for approval**. (Alternatively, if the movement was already saved/approved without evidence, the engineer opens the ticket → **Complete visit** → **Replacement evidence** → **Attach replacement photo** for each listed part.)
2. Inventory approves the movement.
3. Engineer opens **Complete visit** → **Job completed**: the **Replacement evidence** card no longer lists the part after the photo is linked; the *"Still required: replacement photo"* warning clears after the next completion attempt (or immediately in local state).
4. With completion notes, completion-evidence photo, verified owner code and all material decisions in place, **Complete visit** succeeds → ticket **Completed**, service report generated.

---

## 5. API specification

| Property | Value |
|---|---|
| Method / Path | `POST /v1/tickets/{ticket_id}/materials/{transaction_id}/evidence` |
| Operation ID | `attach_ticket_material_evidence_v1_tickets__ticket_id__materials__transaction_id__evidence_post` |
| Authentication | User JWT (`Authorization: Bearer …`) or service/workload identity with actor (dashboard BFF pattern); actor must satisfy ticket update scope |
| Required header | `Idempotency-Key: <unique key>` |
| Request body | `{"evidence_attachment_id": "<uuid>"}` (`MaterialEvidenceUpdate`, `extra="forbid"`) |
| Success response | `200 OK` — `MaterialTxnOut` (includes `evidence_attachment_id`, `status`, `transaction_type`, …) |
| Error responses | `400 IDEMPOTENCY_KEY_REQUIRED`; `403 FORBIDDEN` (not ticket owner/assigned manager/admin); `404 NOT_FOUND` (ticket, transaction, or transaction not on ticket); `409 IDEMPOTENCY_CONFLICT`; `409 INVALID_TICKET_TRANSITION` (ticket closed or movement rejected); `422 VALIDATION_FAILED` (attachment missing/foreign/wrong kind) |

Example (PowerShell/curl style, local stack):

```text
POST http://127.0.0.1:18010/v1/tickets/{ticket_id}/materials/{transaction_id}/evidence
Authorization: Bearer <field user access token>
Idempotency-Key: <uuid>
Content-Type: application/json

{ "evidence_attachment_id": "<attachment id returned by POST /v1/tickets/{ticket_id}/attachments with kind=material_slip>" }
```

---

## 6. Files changed

### 6.1 Backend

| File | Change |
|---|---|
| `backend/app/api_schemas/inventory.py` | Added `MaterialEvidenceUpdate` schema |
| `backend/app/services/inventory.py` | Added `attach_ticket_material_evidence()` (guards, attachment validation, event, audit) |
| `backend/app/api/v1/tickets.py` | Added `POST /{ticket_id}/materials/{transaction_id}/evidence` route with idempotency, actor scope, serialization |
| `backend/tests/test_material_evidence_attach.py` | New test file — 6 tests (see §8) |

### 6.2 Contracts / architecture / docs

| File | Change |
|---|---|
| `docs/openapi.json` | Regenerated — now 149 paths / 181 operations / 239 schemas |
| `architecture/api_contract_registry.json` | `source` hash/counts updated; new operation assigned to **INV** (174 implemented operations) |
| `contracts/openapi/*.yaml` | Regenerated (12 service contracts; source hash header updated; new operation in `inv.yaml`) |
| `architecture/route_authorization_matrix.json` | New route classified (`require_actor`, ticket update scope) |
| `User_Manual/Anita_Field_Service_User_Manual_and_SOP_v1.0.md` / `.docx` | Chapter 10 (Replaced requires photo), Chapter 11 (Replacement evidence card on Complete visit), Appendix C troubleshooting row; rebuilt DOCX |
| `Testing_bugs/RCA_TKT-2026-59DF63BC_Visit_Not_Closing.md` / `.docx` | Section 11 implementation status added; rebuilt DOCX |

### 6.3 Android

| File | Change |
|---|---|
| `android/app/src/main/java/com/anitamedical/fieldvisit/data/ServiceModels.kt` | Added `MaterialEvidenceUpdateRequest` |
| `android/app/src/main/java/com/anitamedical/fieldvisit/data/FieldApi.kt` | Added `attachTicketMaterialEvidence` Retrofit method |
| `android/app/src/main/java/com/anitamedical/fieldvisit/data/FieldRepository.kt` | Added `attachTicketMaterialEvidence(ticketId, transactionId, attachmentId)` |
| `.../ui/completion/CompletionViewModel.kt` | Loads `ticketMaterials`; added `replacementEvidenceRequired()`; added `uploadReplacementEvidence()`; clears `replacement_photo` missing field when resolved |
| `.../ui/completion/CompletionScreen.kt` | Added Replacement evidence card, photo picker, per-part upload buttons; `replacement_photo` label |
| `.../ui/inventory/MaterialForm.kt` | `Replaced` movement requires evidence path in `missingFields()` |
| `.../ui/inventory/MaterialScreen.kt` | Relabelled/hinted Replacement photo / material slip for `Replaced`; button text |
| `android/app/src/test/.../ui/completion/CompletionOutcomeTest.kt` | Test for `replacementEvidenceRequired` filtering |
| `android/app/src/test/.../ui/inventory/MaterialFormTest.kt` | Tests for replaced-movement evidence requirement |

---

## 7. Screenshots (evidence from live emulator run)

Captured on demo ticket TKT-2026-6A44005A (approved `Replaced` movement MAT-DEMO-001 without evidence) using the rebuilt APK against the rebuilt backend container.

![Android Complete visit — new Replacement evidence card lists X-ray tube fuse 5A with Attach replacement photo](User_Manual/screenshots/mobile/mobile-33-replacement-evidence-card.png)

![Android Complete visit after uploading the replacement photo — card cleared and message "Replacement photo attached."](User_Manual/screenshots/mobile/mobile-34-replacement-photo-attached.png)

Saved under `User_Manual/screenshots/mobile/mobile-33-replacement-evidence-card.png` and `mobile-34-replacement-photo-attached.png`.

---

## 8. Testing and verification

### 8.1 Backend tests

New file `backend/tests/test_material_evidence_attach.py` (6 tests):

| Test | What it proves |
|---|---|
| `test_attach_evidence_after_approval_unblocks_completion` | Approved `Replaced` without evidence blocks completion (422 `replacement_photo`); upload `material_slip` + attach endpoint → 200; completion → 200 Completed; event `ticket.material_evidence` recorded with transaction/attachment ids |
| `test_attach_evidence_to_proposed_movement_then_approve_completes` | Evidence can be attached while movement is still Proposed; approving afterwards enables completion |
| `test_attach_evidence_replaces_existing_evidence` | Replacing existing evidence with a new attachment updates the link |
| `test_attach_evidence_requires_ticket_owner_or_manager` | Another authenticated user gets `403` |
| `test_attach_evidence_rejects_foreign_attachment` | Attachment belonging to a different ticket is rejected `422 VALIDATION_FAILED` |
| `test_attach_evidence_blocked_on_rejected_movement_and_closed_ticket` | Rejected movement → `409`; completed ticket → `409` |

Results:

- Targeted run (`test_material_evidence_attach.py` + `test_completion_gates.py`): **10 passed**.
- Broader targeted suites (`test_tickets`, `test_completion`, `test_completion_gates`, `test_close_job_outcomes`, `test_inventory`, `test_material_evidence_attach`): **41 passed**.
- Full backend suite: **723 passed, 4 skipped, 1 failed** — the single failure was `test_route_authorization_matrix.py::test_matrix_covers_every_live_route_exactly_once` because the new route was not yet classified; added the route to `architecture/route_authorization_matrix.json` and re-ran the matrix tests: **3 passed**. (No other failures.)

### 8.2 Android tests and build

- `./gradlew.bat :app:testDebugUnitTest` → **BUILD SUCCESSFUL** (extended `MaterialFormTest` and `CompletionOutcomeTest`).
- `./gradlew.bat :app:assembleDebug` → **BUILD SUCCESSFUL**; updated APK installed on the emulator (`adb install -r`).

### 8.3 Repository checks

| Check | Result |
|---|---|
| `scripts/check_openapi_contract.py --strict` | PASSED — 149 paths, 181 operations, 239 schemas; 0 breaking/additive changes vs updated snapshot |
| `scripts/check_api_contract_registry.py` | PASSED — 12 services (11 frozen), 174 implemented operations, 3 platform, 4 legacy, 181 total |
| `scripts/generate_service_openapi.py --check` | PASSED — 12 service contracts current |
| `scripts/check_architecture_boundaries.py --strict-modules` | PASSED — 0 new violations |
| `scripts/check_pii.py --all` | PASSED — 0 findings |

### 8.4 Live verification (local stack, rebuilt backend + updated APK)

1. Rebuilt backend image (`docker compose … build backend`, `up -d backend`) and confirmed `/openapi.json` exposes the new endpoint.
2. Live test on incident ticket **TKT-2026-59DF63BC** (`dacc640d-84fa-4732-9574-ef3ffed98690`):
   - Complete visit showed the **Replacement evidence** card for *X-ray tube fuse 5A · MAT-DEMO-001 · 1 pcs · Approved*.
   - Tapped **Attach replacement photo**, selected image, confirmed → attachment `material_slip` uploaded; new endpoint returned 200; DB: transaction `637d28c2-0dc8-482f-8afd-a8c0ff7a66b4` → `evidence_attachment_id = 4817d953-5035-4d71-ba86-2ef1285ecf72`; event `ticket.material_evidence` recorded; UI showed "Replacement photo attached." and the warning cleared.
   - A first live attempt caught a PostgreSQL-only issue: event type name `ticket.material_evidence_attached` exceeded `varchar(30)`; shortened to `ticket.material_evidence` (24 chars), tests re-run, backend rebuilt, retry succeeded.
3. Demo ticket **TKT-2026-6A44005A** (`5eea0721-931e-4dfe-bff2-74df171b17c2`) created with approved `Replaced` MAT-DEMO-001 and no evidence; screenshots in §7 show the new card and the attached state; DB linked `evidence_attachment_id = ee733376-af10-41a5-b65f-4cbf92eafe31`.

> Side effect: live testing linked replacement photos to those two test tickets, so TKT-2026-59DF63BC can now be closed with **Job completed** (a reason is still required because its outcome is `under_observation`).

---

## 9. Deployment / rollout steps

1. **Backend:** rebuild the backend image/container (no database migration).
   `docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml build backend && docker compose … up -d backend`
2. **Android:** rebuild and install the debug APK (`gradlew :app:assembleDebug` / `adb install -r app-debug.apk`), or publish via the normal app release process.
3. No configuration changes required. No feature flag.
4. **Rollback:** revert the commit; the new endpoint becomes unused; data remains valid (`evidence_attachment_id` is an existing column). No schema downgrade needed.

---

## 10. How to use (for testers)

- **Prevent at entry:** Ticket → MATERIALS → Add → choose material → Movement = **Replaced** → **Replacement photo / material slip** → **Attach replacement photo** → Submit for approval.
- **Recover an existing movement:** Ticket → **Complete visit** → **Job completed** → **Replacement evidence** card → tap **Attach replacement photo** for each listed part → wait for "Replacement photo attached." → complete notes/evidence/owner code → **Complete visit**.
- One photo is required per replaced material movement; multiple replaced parts each appear as a separate row.

---

## 11. Impact analysis

| Area | Impact |
|---|---|
| Database | None — no migration; uses existing `inventory_transactions.evidence_attachment_id`, `attachments`, `ticket_events`, `audit_log` |
| API contracts | Additive only — 1 new path, 1 new schema; snapshot, registry, service contracts, authorization matrix updated; checks pass |
| Auth / security | Uses existing `require_actor` + ticket update scope; evidence attachment must belong to the same ticket; foreign attachments rejected; no new role or PII |
| Completion business rules | Unchanged — `_completion_missing` and all existing completion gate tests remain green; the endpoint only supplies the missing evidence link |
| Notifications | None added (no push; ticket event provides history). T13 remains not started |
| Web dashboard | Unchanged; new endpoint is available for a future web completion/evidence panel |
| Android | New UI/state/API; no new permissions or third-party libraries; uses existing Photo Picker and upload pipeline; cache copy uses existing `copyEvidenceToCache` |
| Audit / history | Adds event `ticket.material_evidence` and audit `inventory.evidence_attached`; replacing evidence records previous id in audit `before` |
| Performance | One extra `GET /tickets/{id}/materials` when the Complete visit screen loads; negligible |

---

## 12. Traceability

| Item | Reference |
|---|---|
| Incident RCA | `Testing_bugs/RCA_TKT-2026-59DF63BC_Visit_Not_Closing.md` / `.docx` |
| Fix recommendations | RCA §7 F1–F3, F7 |
| Completion gate | `backend/app/services/tickets.py:_completion_missing` |
| Evidence kinds | `backend/app/services/inventory.py:MATERIAL_EVIDENCE_KINDS` |
| New service function | `backend/app/services/inventory.py:attach_ticket_material_evidence` |
| New route | `backend/app/api/v1/tickets.py` — `attach_ticket_material_evidence` |
| New schema | `backend/app/api_schemas/inventory.py` — `MaterialEvidenceUpdate` |
| Android completion | `android/app/src/main/java/com/anitamedical/fieldvisit/ui/completion/CompletionScreen.kt`, `CompletionViewModel.kt` |
| Android material form | `.../ui/inventory/MaterialForm.kt`, `MaterialScreen.kt` |
| Backend tests | `backend/tests/test_material_evidence_attach.py` |
| Android tests | `.../ui/completion/CompletionOutcomeTest.kt`, `.../ui/inventory/MaterialFormTest.kt` |
| User Manual | `User_Manual/Anita_Field_Service_User_Manual_and_SOP_v1.0.docx` (Chapters 10, 11; Appendix C) |
| Related follow-up plan | `User_Manual/Ticket_Outcome_and_Assignment_Gap_Analysis_and_Solution_v1.0.docx` (web completion panel / assignment) |

---

## 13. Known limitations and follow-ups

1. **One replacement photo per replaced material transaction** — the data model stores one `evidence_attachment_id` per movement. Multiple replaced parts are handled (one row each); multiple photos for the same single part are not supported yet (would need an attachment list/join or multi-link design).
2. **Web dashboard upload not included** — the new backend endpoint is ready; a web ticket-detail completion panel with upload + complete is covered by the separate gap-analysis plan.
3. **Completion evidence photo remains single-slot in UI** — the Complete visit screen displays one completion photo (Replace photo); backend retains all uploaded `completion_evidence` attachments.
4. **No push notification** — T13 (push/in-app notification delivery) remains not started; ticket event and audit are visible in history.
5. **Pre-existing local modifications** in the working tree (e.g. `architecture/boundaries.json`, other dashboard/backend files) were not touched by this feature.

*End of document.*
