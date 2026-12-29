---
title: "Commercial Quotation Workflow — Android LLD"
subtitle: "Price-free capture form, Step-5 context capture, lifecycle-aware money display"
author: "TPO / Product Owner"
date: "Version 1.0 · 29 December 2026"
subject: "Low-level Android design for the quotation capture workflow"
keywords: "Android LLD, quotation form, price-free, attachments, masking, field visitor"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | CQW-03 |
| Document title | Commercial Quotation Workflow — Android LLD |
| Version | 1.0 |
| Status | For build review |
| Date | 29 December 2026 |
| Baseline | `android/` tree at analysis time; consumes Phase-1 contract (CQW-02 §2) |
| Decisions consumed | D-CQW-01 (header fields), D-CQW-03 (masking), D-CQW-04…06 (attachments) |
| Related bugs | BUG-Q02, BUG-Q03, BUG-Q04, Step 5 |

All line numbers verified against the live tree during analysis. Nothing in this document has been implemented yet.

---

# 1. Current state (live-code facts)

| # | Fact | Evidence |
|---|---|---|
| 1 | The quotation form **requires a client-supplied rate** — `issues()` fails when rate is blank, forcing field users to invent a number | `ui/commercial/CommercialForms.kt:95` |
| 2 | GST defaults to **18 %** when the field is empty (`gstRateBp ?: "18"`) — a client-authored tax rate | `CommercialForms.kt:135` |
| 3 | Money inputs (rate/discount/GST/HSN) render for **every** user of the form — no role branch anywhere on the commercial screens | `CommercialForms.kt:261-286`; `ui/commercial/QuotationFormScreen.kt` |
| 4 | "Add free-text line" is offered to field users (Q03) | `QuotationFormScreen.kt:164-167` |
| 5 | A zero-placeholder trick already exists: `toLine()` emits `0` money values when inputs are absent | `CommercialForms.kt:101-118` (`:109-116`) — today only used by one path |
| 6 | Detail/list screens **always render money** (`₹` totals, line rates, grand total) with no null handling | `ui/commercial/QuotationsScreens.kt:151`, `:257-273`, `:313-327` |
| 7 | Roles are already available client-side (`AppSettings.roles`) with a helper pattern to copy | `ServiceViewModel.kt:29` |
| 8 | Multipart upload helper exists (idempotency key, part assembly) | `data/FieldRepository.kt:248-263` (also `FieldApi.kt:31-38`, `:177-184`) |
| 9 | MIME map **forces `.jpg` / `image/jpeg`** for any picked file | `util/MediaFiles.kt:8-24` (`:10-16`); `FieldRepository.kt:16-22` `uploadMimeType` |
| 10 | `OpenDocument` picker with a MIME filter exists (used for service-report evidence) | `ui/completion/ServiceReportScreen.kt:82-93` |
| 11 | Multiline free-text input pattern exists (completion notes) | `ui/completion/CompletionScreen.kt:263-269` |
| 12 | **No client-side size check** — oversize reaches the server and surfaces as 413 | `Errors.kt:50`; server cap `config.py:214` (10 MiB) |
| 13 | **No Retrofit call exists for `GET /v1/attachments/{id}` or `/{id}/content`** — Android cannot re-view an uploaded file (the backend endpoint exists) | `data/FieldApi.kt` (no attachment GET); backend `submissions.py:362/376` |
| 14 | Quotation **totals are never masked** by the server today, so no client null-handling exists | `serialize_quotation` (CQW-02 §3.6) |
| 15 | Money-render tests are concentrated in three files | `CommercialFormsTest.kt:12-45`, `:58-70`, `:172-220`; `ServiceContractTest.kt:154-171` |
| 16 | Amend action renders on accepted/rejected quotations (BUG-Q07 — **out of scope**, recorded only) | `QuotationsScreens.kt:491`, `:538` |

---

# 2. Component A — price-free capture form (Q02, Q03)

## 2.1 Form state model (`CommercialForms.kt`)

| Today | Target |
|---|---|
| `QuotationLineForm` holds `rate`, `discount`, `gst`, `hsn`, `unit` as editable strings for all users | Field mode (`isFieldUser = roles ∩ {field_visitor}`): those fields are **not in the form state at all** (or held but never rendered/edited). Preparer mode (web-only today) keeps them — Android has no preparer mode, so on Android they are simply removed |
| `issues()` requires non-blank `rate` (`:95`) | `issues()` for field mode requires **only** `quantity > 0` + `material_id`/`service_id` present |
| `gstRateBp ?: "18"` (`:135`) | **delete the fallback**; no GST value is authored client-side |
| `toLine()` zero-placeholder used by one path (`:109-116`) | `toLine()` becomes the **universal** path: emits `rate_paise=0, discount_paise=0, gst_rate_bp=0, hsn_sac=null, unit=null` placeholders for every line (backend ignores/overwrites them for field actors — see CQW-02 §3.3; schema now allows `null`, so prefer `null` where the contract permits) |

> **Contract note:** Phase 1 makes `QuotationLineIn.rate_paise/discount_paise/gst_rate_bp` optional. Android should send `null` (omit) rather than `0` where possible — `0` is a *legal price* for a non-chargeable part and would be indistinguishable from a real value if the lock ever regressed. The payload lock rejects *any* supplied money value from a field actor (CQW-02 §3.2), so omitted == correct.

## 2.2 UI rules (`QuotationFormScreen.kt`)

| Element | Rule |
|---|---|
| Part line | material picker (identity) + **quantity** + optional unit hint (read-only from master, not editable). Remove rate/discount/GST/HSN inputs (`:247-287`) |
| Service line | existing service picker (identity) + **quantity** — keep as-is |
| "Add free-text line" button (`:164-167`) | **removed for field users** (Q03). Off-master service work is a master-data task for the preparer |
| Description (Step 5) | new optional multiline field (§3) |
| File picker (Step 5) | new optional control (§3) |
| Valid until | **kept** (D-CQW-01) |
| Terms / customer GSTIN | **not present** on Android (never were collected as quotation fields; now also server-rejected — defence in depth) |
| Contingency | never present (existing rule, unchanged) |

## 2.3 Role detection

```kotlin
// pattern copied from ServiceViewModel.kt:29
val isFieldUser = settings.roles.any { it == "field_visitor" }
```

Android is a **field-only app** in practice: no preparer role signs in here. The form should therefore render the field variant whenever the session is `field_visitor`, and defensively fall back to the field variant for any unknown role (fail-closed: a user who cannot see prices never sees price inputs).

---

# 3. Component B — Step-5 quotation context capture (description + files)

## 3.1 Spec (design-review decisions)

| Parameter | Value |
|---|---|
| Description | optional multiline text, **≤ 2000 chars** (matches `QuotationCreate.description`) |
| Files | **≤ 5**, each **≤ 10 MiB** (`settings.ocr_max_bytes` — same number client-side for a pre-flight check) |
| Formats | `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `.docx` (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`) |
| Mandatory | **no** — description and/or files may be omitted entirely |
| Audience | internal web roles only; **never shown on Android after submit** (D-CQW-04) |

## 3.2 Capture flow

```
BEFORE submit (Step 5 sits between line entry and Submit):
  1. user types description (optional)
  2. user picks files → OpenDocument (SAF) → copied to app cache via MediaFiles
     - NEW: MIME/extension map must produce .docx (today forces .jpg — fix MediaFiles.kt:10-16)
     - NEW: client-side size check (per file ≤ 10 MiB) before upload → friendly error,
            avoids a pointless round-trip and a 413 (Errors.kt:50)
  3. local preview: thumbnails for images, file chip (name + size) for pdf/docx
     (preview is LOCAL — no server round-trip, no GET needed for pre-submit view)
  4. user can remove a file from the pending set (max 5 enforced in UI)
  5. SUBMIT:
     a. POST /v1/tickets/{ticketId}/attachments  kind=quotation_note   (one call per file,
        existing route, idempotency key per file, reuse FieldRepository multipart helper :248-263)
        → collect returned attachment ids
     b. POST /v1/quotations  { lines, valid_until, description, attachment_ids[≤5] }
     (or PATCH for edit mode — same shape)
```

**Why upload-to-ticket first:** the quotation does not exist until step 5b; the backend validates `attachment_ids` against the ticket (CQW-02 §3.5). This mirrors the PO `document_attachment_id` pattern.

**Failure handling:** if any upload fails, the submit aborts with the uploaded files retained in the pending set so the user can retry (idempotency + sha256 dedupe on the server make retries safe → HTTP 200 on duplicate).

## 3.3 Re-view after upload (optional, before submit)

The backend `GET /v1/attachments/{id}/content` already exists (`submissions.py:376-396`, `private, no-store, nosniff`). Android has **no client call** for it. Two options:

| Option | Cost | Recommendation |
|---|---|---|
| A. Local-only preview (cache the picked file, show it) | zero backend work; covers the real UX (review what you just picked) | **ship this first** |
| B. Add `GET /v1/attachments/{id}/content` to `FieldApi.kt` so re-opened drafts can re-fetch uploaded files | small (endpoint exists; access rule already allows the uploader pre-link) | follow-up, only if re-open-before-submit is a real journey |

Decision: **A for this release**, B recorded as an open item (CQW-01 §12). Post-submit re-view is intentionally *not* available on Android (D-CQW-04).

## 3.4 Upload kinds and MIME plumbing

| File | Change |
|---|---|
| `util/MediaFiles.kt:8-24` (`copyEvidenceToCache`) | stop forcing `.jpg`; derive extension from the SAF MIME/Display-Name (`pdf → .pdf`, docx MIME → `.docx`, images → `.jpg`/`.png`/`.webp` per actual MIME) |
| `data/FieldRepository.kt:16-22` (`uploadMimeType`) | pass through the real MIME instead of hard-coded `image/jpeg` for non-image picks |
| new constant | `KIND_QUOTATION_NOTE = "quotation_note"` matching the Phase-1 enum value |
| `Errors.kt:50` | map 413 `ATTACHMENT_TOO_LARGE` to a friendly "file is over 10 MB" message (if not already generic) |

---

# 4. Component C — lifecycle-aware money display (Q04)

## 4.1 Rule the client implements (server is the control — D-CQW-03)

| Status | Money on Android |
|---|---|
| `draft`, `pending_approval`, `commercial_approved`, `inventory_verified` | server returns `null` → **do not render** money cells/rows at all (no `₹0`, no placeholders) |
| `issued`, `accepted`, `rejected`, `expired` | server returns values → render (the readymade document the engineer shares) |

## 4.2 Null-safe rendering changes (`QuotationsScreens.kt`)

| Location | Change |
|---|---|
| list row money (`:151`, `:157-159`) | wrap in `if (item.totalPaise != null)`; otherwise show status/number only |
| detail totals block (`:257-273`) | guard each money row; skip the whole block when `totalPaise == null` |
| line table (`:313-327`) | hide Rate/Discount/GST/Tax/Line-total columns when masked (keep Description/Qty/Unit) |
| grand total / contingency (`:313-327` region) | guard as above |

Because masking is **server-side**, the client needs no role logic for display — a field user simply receives `null`s. Role checks remain only for *actions* (amend etc., out of scope per Q07).

> **Decode note:** `QuotationOut` money fields become `int?` in the Phase-1 contract. The Kotlin DTOs must be nullable (`Long?`) or decoding will throw on masked responses. This is a compile-time change — do it in the same PR as the DTO sync.

---

# 5. Test plan (`android/app/src/test/`)

## 5.1 Rewrite / extend existing

| File / lines | Action |
|---|---|
| `CommercialFormsTest.kt:12-45` (money parsing) | repurpose: money parsers become **preparer-only helpers** — assert they still convert correctly, but they are no longer called by the field form |
| `CommercialFormsTest.kt:58-70` (rate required) | **invert**: field `issues()` passes with **no** rate; fails only on missing qty/id |
| `CommercialFormsTest.kt:172-220` (payload shape) | assert `toLine()` emits the placeholder/omitted money shape and **never** a client GST default (`"18"` gone) |
| `ServiceContractTest.kt:154-171` | keep green (service picker path unchanged) — verify no assertion depends on client-set service prices |

## 5.2 New suites

| Suite | Cases |
|---|---|
| `QuotationFormRoleTest` (new) | field user: no rate/discount/GST/HSN inputs in the rendered model; no "Add free-text line"; valid-until present; unknown role → field variant (fail-closed) |
| `QuotationContextTest` (new) | description ≤2000 accepted / >2000 rejected in `issues()`; ≤5 files enforced; 6th file blocked in UI; file >10 MiB blocked client-side with friendly message; docx/pdf/image MIME accepted by the map; upload failure aborts submit and keeps pending files; retry after partial upload does not double-submit (idempotency key stability) |
| `QuotationMoneyDisplayTest` (new) | masked (`totalPaise = null`) → no money text rendered; unmasked → money rendered; line table drops money columns when masked |

## 5.3 Regression

- Full Android unit suite (`gradlew test`) green.
- Manual smoke on a `field_visitor` session: capture → submit → (web approves) → reopen → money visible only post-approval.
