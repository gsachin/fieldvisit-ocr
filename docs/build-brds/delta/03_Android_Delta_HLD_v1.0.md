---
title: "Android App Delta HLD"
subtitle: "Anita Field Service Platform — field app delta architecture"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Delta high-level design for the Anita Medical Android application"
keywords: "Android, delta HLD, offline, camera, tickets, materials, service report"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-03-HLD |
| Document version | 1.0 |
| Status | For architecture and build review |
| Date | 26 November 2026 |
| Source BRD | `03_Android_App_BRD_v1.0.md` |
| Code baseline | App 0.9.0; Kotlin/Compose, CameraX, ML Kit, DataStore, Room/WorkManager legacy |
| Related | `03_Android_Delta_LLD_v1.0.md`, `02_Backend_Delta_HLD_v1.0.md`, `01_Dashboard_Delta_HLD_v1.0.md` |

---

# 1. Current state

The app is a native Kotlin/Compose client.

```text
Login (outside nav)
  └─ Field home ("home")
       ├─ capture → centre-review → proposals
       ├─ service-centres → service-centre/{id} → nameplate-capture → equipment-review
       ├─ new-ticket/{centreId}/{equipmentId} → tickets → ticket/{id}
       │                                            ├─ ticket/{id}/material
       │                                            └─ ticket/{id}/complete
       └─ settings
```

Current implementation:

| Capability | Status |
|---|---|
| Login/session, phone/password, DataStore token | Implemented but insecure |
| Centre capture, ML Kit OCR, submission/upload/extract | Implemented |
| Centre review, correction, location, duplicate check, proposal | Implemented; update/merge missing |
| Equipment nameplate capture, extraction, model search, save | Implemented; nameplate not linked to equipment |
| Ticket create from approved centre/equipment, list, detail | Implemented; only one creation path |
| Manager approve/reject/return, start visit | Implemented |
| Material search, line item, five transaction types, slip | Implemented; no availability/price/image/barcode |
| Completion notes, evidence, code issue/display/verify, gate | Partial; code is engineer-visible |
| Feedback | Implemented |
| Ticket search, assignment, job status, observations, quote | Missing |
| Offline queue for v1, push notifications | Missing (legacy Room/WorkManager only) |

The app is a strong centre/equipment/ticket shell; the delta extends it into the full field workflow.

---

# 2. Target delta architecture

```text
              ┌────────────── Android app ──────────────┐
              │ Auth/session (encrypted)                 │
              │ Capture (CameraX, ML Kit, location)      │
              │ Domain UI (centre/equipment/ticket)      │
              │ Execution (job status, observations,     │
              │            materials, quotation)         │
              │ Completion (report, code, Close Job)     │
              │ Offline queue (Room) + WorkManager       │
              │ Notifications (FCM)                      │
              └───────────────┬──────────────────────────┘
                              │ JWT
                        API Gateway / APIs
```

| Component | Delta |
|---|---|
| **A-HLD-01 Session & security** | Encrypted token storage, 401 clear, refresh/revocation, no service key, screenshot policy |
| **A-HLD-02 Capture** | Keep CameraX/ML Kit; add photo quality guidance, retry, evidence metadata |
| **A-HLD-03 Centre review** | Keep; add address prefill, voice, update proposal, better duplicate linkage |
| **A-HLD-04 Equipment** | Add Equipment CRM ID, contract status, software version, nameplate evidence link |
| **A-HLD-05 Ticket creation** | Add by CRM ID, follow-up Ticket ID, city → hospital → machine, PMS/Survey/Installation/Sales |
| **A-HLD-06 Execution** | Add start/end times, job status, parts request, observations/checklist/voice |
| **A-HLD-07 Materials** | Add availability, price/GST, image, barcode, part serial |
| **A-HLD-08 Quotation** | Add quote creation at site, lines/GST, submit/send status |
| **A-HLD-09 Completion** | Add service report capture/generate, replacement photos, customer-held code, Close Job outcome |
| **A-HLD-10 Offline** | Wire Room/WorkManager to the v1 flow with client IDs, idempotency, conflict UI |
| **A-HLD-11 Notifications** | Add FCM push/in-app, deep links, delivery status |
| **A-HLD-12 Settings/diagnostics** | Sync status, version, endpoint test, privacy, sign-out |
| **A-HLD-13 Legacy cleanup** | Remove retired card/visit screens from the build or isolate them |

---

# 3. Current versus target

| Capability | Current | Target delta | Status |
|---|---|---|---|
| Auth/session | Phone/password; DataStore plaintext; no 401 clear | Encrypted storage; 401 clears; refresh/revoke; no service key | Wrong |
| Centre | Capture/review/OCR/duplicate/proposal | Add prefill/voice/update proposal; link duplicate | Partial |
| Equipment | Nameplate/model/save | Add CRM/contract/SW and evidence link | Partial |
| Ticket creation | Centre/equipment only | CRM ID, follow-up, city, PMS, Survey, Installation, Sales | Partial |
| Ticket queue | List/detail; decisions/start | Search/filter; assignment; job status; observations | Partial |
| Materials | Search/line/slip | Availability/price/GST/image/barcode/serial | Partial |
| Quotation | None | Create at site; delivery/PO status | Missing |
| Completion | Notes/evidence/code issue-display/gate | Customer-held code; report/replacement photos; Close Job outcome | Wrong/Partial |
| Feedback | Implemented | No delta | Implemented |
| Offline | Legacy Room/WorkManager | v1 queue, sync, conflicts, indicator | Missing |
| Push | None | FCM/in-app deep links | Missing |
| Settings | Server URL/test/sign-out | Release endpoint fixed in BuildConfig; debug-only override; add sync/version/privacy/diagnostics | Partial |

---

# 4. Key delta flows

## 4.1 Ticket creation

1. Field home offers “Create ticket” with paths: CRM ID, follow-up Ticket ID, city → hospital → machine, centre/equipment, PMS without equipment, Survey, New Installation, Sales.
2. The app pre-fills known centre/equipment/CRM data, requires a reason and ticket type, shows approval rules.
3. The API returns a Ticket ID; the app shows it as the primary identifier with CRM ID/Equipment CRM ID alongside.

## 4.2 Visit execution

1. Start visit records start time/location.
2. Observations: text, configurable checklist, optional voice with transcript review.
3. Job status: Parts Awaited/Incomplete/Under Observation/Complete; reason and follow-up/observation date.
4. Materials: availability/search/scan, part image, price/GST, serial, quantity, status, evidence.
5. Quotation: lines, GST, submit; show approval/delivery/PO state.

## 4.3 Completion

1. Completion notes, service report (generate/upload), replacement photos.
2. The customer receives the code outside the app; the engineer enters it.
3. Close Job shows the gate and missing items; on success shows the Service Report No.
4. Feedback is offered once.

## 4.4 Offline

1. Every capture/edit/material/observation/quote/completion draft is written to a local queue with a client ID and idempotency key.
2. WorkManager drains in order, respecting connectivity and retry/backoff; attachments upload separately.
3. Conflicts (ticket completed, price changed, duplicate) are shown; nothing is silently overwritten.
4. A persistent indicator shows pending/syncing/failed/last sync.

---

# 5. NFR delta

| Area | Delta |
|---|---|
| Security | Encrypted token, 401 clear, no PII logs, screenshot policy, per-user cache isolation |
| Offline | Durable queue, restart survival, idempotent sync, conflict UI |
| Performance | Cold start ≤ 3 s, capture-to-review ≤ 5 s (excluding OCR/LLM), bounded cache |
| Compatibility | minSdk 26, target 36; supported fleet confirmed (OQ-28) |
| Usability | ≤ 5 min Ticket ID, ≤ 3 taps to common actions, one-handed, clear sync state |
| Accessibility | Content descriptions, focus order, scalable text |
| Language | English UI, Hindi/Marathi OCR/voice, IST |
| Observability | Crash/ANR/sync telemetry, version and endpoint diagnostics |

---

# 6. Build sequence

1. **Session/security** — encrypted token, 401 clear, base URL validation.
2. **Ticket creation** — identifier display, creation paths, types.
3. **Execution** — job status, observations, materials, barcode/availability.
4. **Commercial** — quotation at site.
5. **Completion** — service report, customer code, Close Job.
6. **Offline/push** — queue, sync, notifications.
7. **Legacy cleanup** — remove unreachable screens.

Backend identifier, job-status, material, commercial and completion contracts must be available before the corresponding UI steps.

---

# 7. No-delta areas

- Login/sign-in flow (security changes only).
- CameraX/ML Kit capture pipeline.
- Centre review form and duplicate/proposal flow (extend, do not rebuild).
- Equipment/model save flow.
- Ticket list/detail shell and manager decisions.
- Material line entry and slip upload (extend fields).
- Feedback.
- Settings shell.

---

# 8. Risks and decisions

| Risk/decision | Control |
|---|---|
| D-02 identifier display | Contract from Backend; label tests |
| D-04 customer code | Remove in-app code display; customer channel |
| D-05 part prices/barcode | Part master import and barcode standard |
| D-07 job status | Label/config decision |
| Offline conflict | Idempotency, conflict UI, restart tests |
| Token theft | Keystore/EncryptedSharedPreferences, 401 clear, device policy |
| OCR quality | Device pilot, retake guidance, server fallback |
| Distribution | Private Play/MDM, version check, forced update |

# Appendix — Modular architecture

Production standard: [Production Architecture Addendum](05_Production_Architecture_Addendum_v1.0.md) §3 and §5.

| Module | Responsibility | Rule |
|---|---|---|
| `:app` | DI, navigation, app shell | Depends on features/core |
| `:core:domain` | Entities, use cases, repository interfaces | Pure Kotlin; no Android/framework |
| `:core:data` | Repository implementations, remote/local sources, mappers | Implements domain interfaces |
| `:core:network` / `:core:database` / `:core:security` | Adapters and platform services | No feature dependency |
| `:core:ui` | Design system/components | No business logic |
| `:feature:*` | Screen, state, feature use cases, private data sources | Depend on core; no feature-to-feature |

# Appendix — Production controls

The normative controls are in the [Production Readiness Control Book](06_Production_Readiness_Control_Book_v1.0.md) §7: Phase 0 module migration, allowed-edge table, endpoint/pinning policy, session/queue preservation, offline action graph, cache policy, state/error model, Hilt/DI, fitness functions, test/CI gates, observability, release/versioning, device/OCR matrix, accessibility and traceability. A surface is not production-ready until those controls have evidence.
