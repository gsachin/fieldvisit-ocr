---
title: "Android App Delta LLD"
subtitle: "Anita Field Service Platform — line-item delta design for the field app"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Delta low-level design for the Anita Medical Android application"
keywords: "Android, delta LLD, Compose, offline, tickets, materials, service report"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-03-LLD |
| Document version | 1.0 |
| Status | For build review |
| Date | 26 November 2026 |
| Source BRD | `03_Android_App_BRD_v1.0.md` |
| Code baseline | `android/app/src/main/java/com/anitamedical/fieldvisit/`; app 0.9.0 |
| Related | `03_Android_Delta_HLD_v1.0.md`, `02_Backend_Delta_LLD_v1.0.md` |

---

# 1. Scope and status summary

This LLD reviews all 30 Android build line items (AND-01–AND-30) against the current app. It designs only the delta.

**Status summary:** 4 Implemented, 17 Partial, 2 Wrong, 7 Missing, 0 Decision.

---

# 2. Current file map

| Area | Files |
|---|---|
| Entry/navigation | `MainActivity.kt` (login outside nav; 14 destinations), `AnitaApp.kt`, `AppContainer.kt` |
| Auth/session | `ui/auth/LoginScreen.kt`, `LoginViewModel.kt`, `data/SettingsRepository.kt`, `data/ApiClient.kt` |
| Centre | `ui/capture/CaptureScreen.kt`, `ui/centre/CentreDraftViewModel.kt`, `CentreReviewScreen.kt`, `CentreForm.kt` |
| Equipment | `ui/equipment/EquipmentDraftViewModel.kt`, `EquipmentForm.kt` |
| Tickets | `ui/service/ServiceScreens.kt`, `ServiceViewModel.kt` |
| Materials | `ui/inventory/MaterialScreen.kt`, `MaterialForm.kt`, `MaterialViewModel.kt` |
| Completion | `ui/completion/CompletionScreen.kt`, `CompletionViewModel.kt` |
| Data/API | `data/FieldApi.kt`, `FieldModels.kt`, `FieldRepository.kt`, `ApiModels.kt` |
| Offline | `db/AppDatabase.kt`, `db/VisitEntity.kt`, `db/VisitDao.kt`, `sync/SyncWorker.kt` (legacy) |
| Legacy screens | `ui/home/HomeScreen.kt`, `ui/detail/VisitDetailScreen.kt`, `ui/edit/EditVisitScreen.kt`, `ui/review/ReviewScreen.kt`, `ui/capture/VisitDraftViewModel.kt` |

The current navigation is the v1 centre/equipment/ticket flow; the legacy card/visit screens are compiled but unreachable.

---

# 3. Line-item review

| ID | Current implementation and evidence | Status | Delta design | Verification |
|---|---|---|---|---|
| AND-01 | Phone/password login, session restore, sign-out (`ui/auth`, `SettingsRepository`, `MainActivity`) | Partial | Add encrypted token storage, 401 clear, refresh/revocation, endpoint validation | Session/401 test |
| AND-02 | Field home with capture/start ticket/tickets/proposals/settings | Partial | Add assignment queue, sync status, role-aware actions | Home role test |
| AND-03 | CameraX/gallery, ML Kit OCR, submission/upload/extract | Implemented | No delta; retain and add capture-quality guidance | Capture UAT |
| AND-04 | Review form, warnings/missing fields, PATCH | Implemented | No delta; add address prefill/voice fields | Review UAT |
| AND-05 | Optional device location + geocoder; no prefill from centre | Partial | Prefill from approved centre; PIN/locality; mark suggested | Address UAT |
| AND-06 | No voice input | Missing | Add speech-to-text with transcript review; type fallback; consent | Voice UAT |
| AND-07 | Duplicate check candidates; proposal create only | Partial | Add link-to-existing/update proposal; clearer duplicate reasons | Duplicate UAT |
| AND-08 | My proposals list/status | Partial | Add proposal detail and update-proposal entry | Proposal UAT |
| AND-09 | Nameplate capture/extraction; photo stored on submission | Partial | Add Equipment CRM ID, contract/SW, link evidence to equipment | Equipment UAT |
| AND-10 | Model search/manual, equipment save | Implemented | No delta; add contract/SW fields when API supports | Equipment regression |
| AND-11 | Create ticket from centre/equipment only | Partial | Add by CRM ID, follow-up Ticket ID, city → hospital → machine; prefill/reason | Creation UAT |
| AND-12 | Service-type chips from API; no PMS/Survey/Installation/Sales flows | Partial | Add type catalogue and specialised forms/fields | Type UAT |
| AND-13 | Ticket list/detail; no search/filter/pagination | Partial | Add search/filter by Ticket ID/CRM/status/type; cursor | Search UAT |
| AND-14 | Start visit; no job status/parts request | Missing | Add job status panel, reasons, follow-up/observation dates, parts list | Job UAT |
| AND-15 | Ticket summary/notes; no structured observations/checklist | Partial | Add Observation screen: text, configurable checklist, voice/transcript | Observation UAT |
| AND-16 | Material search, quantity, status, reason, slip | Partial | Add availability, price/GST, image, barcode, serial; stock location | Material UAT |
| AND-17 | Material line and slip upload | Partial | Add serial, price snapshot, stock location; keep proposal/approval | Material UAT |
| AND-18 | No quotation | Missing | Add quotation screen/lines/GST/submit; show approval | Quote UAT |
| AND-19 | No delivery/PO status | Missing | Add delivery/PO status read-only and resend where allowed | Quote/PO UAT |
| AND-20 | Completion notes/evidence; no service report | Partial | Add report capture/generate, replacement photos, report number/download | Report UAT |
| AND-21 | Engineer issues code, app displays it, then verifies | **Wrong** | Remove issue/display; enter only customer-provided code; 5 attempts/lockout, expiry/attempt UI, verified recipient, no code in logs/screens | Security UAT |
| AND-22 | Complete action + gate; no Close Job outcome | Partial | Add explicit Close Job, outcome/reason, missing items, notify | Completion UAT |
| AND-23 | Feedback rating/comment | Implemented | No delta | Feedback regression |
| AND-24 | Ticket history; equipment history not surfaced | Partial | Add equipment history screen from equipment/centre | History UAT |
| AND-25 | No push/in-app notifications | Missing | Add FCM, deep link, in-app list/badge, permission | Notification UAT |
| AND-26 | Room/WorkManager only for legacy flow; v1 online-only | Missing | Add v1 offline queue, client IDs, idempotency, conflict UI, sync indicator | Offline UAT |
| AND-27 | JWT plaintext DataStore; 401 does not clear session | **Wrong** | Encrypted storage; 401 clears; screenshot policy; no PII logs | Security test |
| AND-28 | Role-aware ticket decisions; no scope isolation on cache | Partial | Enforce own/assigned vs team; clear cache on user switch; role tests | Role UAT |
| AND-29 | No barcode scanning | Missing | Add CameraX/ML Kit barcode scan; lookup; not-found/search fallback | Barcode UAT |
| AND-30 | Attachment upload for submission/material/completion | Partial | Add evidence kind/link to equipment, retry/progress, preview, cleanup | Attachment UAT |

---

# 4. Detailed deltas

## 4.1 Session and security (AND-01, AND-27)

**Current:** `SettingsRepository` stores the JWT/phone/name/roles in Preferences DataStore; `ApiClient` adds `Authorization`; `MainActivity` treats non-blank token+phone as signed in; a 401 shows an error but does not clear the session.

**Delta:**
- Move token/profile to `EncryptedSharedPreferences` or Keystore-backed storage.
- Add an OkHttp interceptor that on 401 returns to login but **preserves the same user's offline queue**; do not wipe unsynced work on expiry.
- Add single-flight refresh/revocation with `SessionState` (Active/Expired/Revoked/SignOut/SwitchUser); user switch wipes local data, sign-out with pending work warns or blocks.
- Release endpoint fixed in `BuildConfig`; Settings override debug-only; enforce certificate pinning with backup pins. Never send the token to a user-entered host.
- Encrypt Room; `FLAG_SECURE` on code/report screens; `allowBackup=false`; never log token/phone/OCR/code.
- Tests: expired token, revoked user, wrong password, sign-out, process death, queue preserved on 401, foreign host rejected.

## 4.2 Ticket creation and identifiers (AND-11, AND-12)

**Current:** `new-ticket/{centreId}/{equipmentId}` only; service-type chips from `GET /v1/service-types`; defaults to `amc` or first; summary optional.

**Delta:**
- Add `CreateTicketScreen` with path selector:
  - By CRM ID: search/select centre, machine, reason.
  - Follow-up: existing Ticket ID, reason.
  - By city: city → hospital → machine.
  - From centre/equipment (existing).
  - PMS without equipment.
  - Survey Existing/New.
  - New Installation Existing/New.
  - Sales.
- Require ticket type and reason; prefill known data; show approval rule/required approval.
- Display Ticket ID as primary; CRM/Equipment CRM alongside.
- Add routes to `MainActivity`; add request models to `FieldApi`/`FieldModels`.
- Tests: each path, missing reason, duplicate open ticket warning, approval state.

## 4.3 Job status and observations (AND-14, AND-15)

**Current:** start visit via `PATCH /v1/tickets/{id}/status`; ticket summary/notes only; no job status or observation screen.

**Delta:**
- Add `JobStatus` enum/UI: Parts Awaited, Incomplete, Under Observation, Complete; reason and follow-up/observation date.
- Add `ObservationScreen`/`ObservationViewModel`: free text, configurable checklist (from ticket type), voice/transcript; list/save.
- Add start/end time display; API contract from Backend.
- Show job status on ticket detail and completion gate.
- Tests: each status/reason, offline draft, report inclusion.

## 4.4 Materials, availability and barcode (AND-16, AND-17, AND-29)

**Current:** `MaterialScreen` searches `GET /v1/materials`, selects a part, quantity, five statuses, reason, optional slip; no price/image/availability/barcode/serial; `MaterialForm.toRequest()` does not send stock location.

**Delta:**
- Add availability list by location/category with New for replacement / Used-Collected views; show on-hand/proposed.
- Show part image, part number, description, unit, sale price, GST; auto-populate from selection.
- Add barcode scanner (CameraX/ML Kit) → `GET /v1/materials/by-barcode/{code}`; not-found → search.
- Add part serial number and stock location to the form/request.
- Tests: search/scan, unknown barcode, low/zero stock, serial, price snapshot.

## 4.5 Quotation at site (AND-18, AND-19)

**Current:** none.

**Delta:**
- Add `QuoteScreen`/`QuoteViewModel`: line items (service/part, description, HSN/SAC, qty, rate, discount, GST), totals from server, terms/validity.
- Submit for approval; show status; allow edit only in draft/returned.
- Show delivery status and PO state read-only; resend where permitted.
- Do not compute final totals on device; display server response.
- Tests: GST split, approval threshold, PDF/delivery status, PO link.

## 4.6 Completion and customer code (AND-20, AND-21, AND-22)

**Current:** `CompletionScreen`/`CompletionViewModel` issues a code, displays it, verifies it, uploads completion evidence, calls complete; gate shows missing fields.

**Delta:**
- Remove the “issue and display code” path from the engineer UI.
- Show a “customer code” entry field only; display expiry/attempts/lock from status endpoint; no code in logs/screens.
- Add service report capture/generate, replacement photos as a separate evidence kind, and report number/download.
- Add Close Job outcome (Complete/Incomplete/Under Observation/Parts Awaited) and reason; show gate/missing items.
- On completion, show Service Report No. and offer feedback.
- Tests: code not visible before entry, expired/locked, missing report/photos, successful Close Job.

## 4.7 Offline queue (AND-26)

**Current:** `db/AppDatabase.kt`, `VisitEntity`, `VisitDao`, `SyncWorker` exist for the retired visit/card flow; the v1 flow calls Retrofit directly and holds drafts in memory.

**Delta:**
- Add v1 queue tables: `PendingAction` (type, dependsOn, clientId, idempotencyKey, payload, state, attempts, lastError, createdAt), `PendingAttachment`, `ClientIdMap(clientId, serverId)`.
- Repository writes draft/action locally first in one transaction; UI reads local state; WorkManager syncs unique work per user.
- Actions form a dependency graph (ticket create → observation/material/attachment) with a server-ID barrier; a 5xx-after-commit queries by client message ID before retry.
- Retry 1 m, 5 m, 30 m, 2 h, 6 h, then a dead-letter UI with manual retry/export.
- Attachments upload separately with progress/retry; keep original until acknowledged.
- Conflict matrix: ticket completed, price changed, duplicate, role revoked; show resolution UI; never silently overwrite. Tests: process death, replay, 409, partial upload, queue preserved on 401, user-switch wipe.
- Sync indicator on home/ticket; manual retry; bounded cache; preserve the queue on 401 expiry; sign-out with pending work warns/blocks; wipe on user switch.
- Tests: airplane mode capture, process death, replay, 409 conflict, partial upload, logout cleanup.

## 4.8 Notifications (AND-25)

- Add FCM token registration and permission flow; in-app notification list/badge.
- Deep links: ticket/{id}, completion, material approval, quote/PO, service report.
- Handle foreground/background; no PII in notification text beyond ticket ID.
- Tests: approval, rejection, correction, parts, code, completion.

## 4.9 Legacy cleanup

- Remove `ui/home/HomeScreen`, `ui/detail`, `ui/edit`, `ui/review`, `ui/capture/VisitDraftViewModel`, and the card/visit Room entities/worker paths once the v1 queue is live.
- Keep the design system/components, CameraX/ML Kit/location code.
- Update README/DESIGN to match the v1 flow.

## 4.10 API contracts required

| Android delta | API |
|---|---|
| Identifier display | Ticket/CRM/Equipment/Report fields in ticket responses |
| Creation paths | Ticket search by CRM/ID/city; create with type/reason |
| Job status/observations | Job-status and observation endpoints |
| Material availability/barcode | Availability, material CRUD/image, barcode lookup |
| Quotation | Commercial APIs |
| Service report/code | Report generate/download; code status/verify only |
| Offline | Idempotency + conflict responses (409 with current state) |
| Notifications | FCM registration; notification list |

---

# 5. Test delta

| Test | Covers |
|---|---|
| Session expiry/401/sign-out | AND-01, AND-27 |
| Each ticket creation path | AND-11, AND-12 |
| Job status/reasons | AND-14 |
| Observation text/checklist/voice | AND-15 |
| Material search/scan/availability | AND-16, AND-17, AND-29 |
| Quotation GST/status | AND-18, AND-19 |
| Report/code/Close Job | AND-20–AND-22 |
| Airplane mode/process death/conflict | AND-26 |
| Push/deep link | AND-25 |
| Role/cache isolation | AND-28 |
| Regression: centre/equipment/ticket/feedback | AND-03, 04, 10, 23 |

---

# 6. No-delta register

AND-03, AND-04, AND-10, AND-23 are implemented. Retain their screens/viewmodels; add only the fields/links required by the delta and keep their tests green. The capture pipeline, centre review form, equipment save and feedback must not be rebuilt.

# 7. Risks

- Removing the code-display path can break the current completion flow; provide a migration UX and backend contract first.
- Offline queue duplication/ordering is the highest-risk client change; use idempotency and replay tests.
- Barcode/voice providers add permissions and privacy obligations; consent and fallback are mandatory.
- Legacy screens can confuse testers; remove them once v1 parity is proven.
- Device fragmentation and camera quality need a pilot device matrix.

# Appendix — Modular architecture

Production standard: [Production Architecture Addendum](05_Production_Architecture_Addendum_v1.0.md) §3 and §5.

| Module | Responsibility | Rule |
|---|---|---|
| `:app` | DI, nav host, app shell | Depends on features/core; routes contributed by features |
| `:core:domain` | Entities, use cases, repository interfaces | Pure Kotlin; no Android/framework |
| `:core:data` | Shared repository implementations, mappers, sync coordinator | Implements domain interfaces |
| `:core:network` / `:core:database` / `:core:security` | Adapters and platform services | No feature dependency; Room encrypted |
| `:core:capture` / `:core:session` / `:core:navigation` / `:core:notifications` | Shared capabilities | No feature-specific logic |
| `:core:ui` | Design system/components | No business logic |
| `:feature:*` | Screen, state, feature use cases, private data sources | Depend on core; no feature-to-feature |

Production controls: 06 Control Book §7. Phase 0 extracts `:core:domain` first; allowed edges are CI-enforced.

Each AND item in §3 maps to a feature module; the offline queue lives in `:core:database` + `:core:data`, and the completion/quote screens live in their feature modules.
