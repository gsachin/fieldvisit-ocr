---
title: "Commercial Quotation Workflow — Dashboard LLD"
subtitle: "Master-data pickers and prefill, context display, PDF proxy fix"
author: "TPO / Product Owner"
date: "Version 1.0 · 29 December 2026"
subject: "Low-level dashboard design for the quotation capture workflow"
keywords: "dashboard LLD, quotation form, material picker, prefill, attachments, BFF"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | CQW-04 |
| Document title | Commercial Quotation Workflow — Dashboard LLD |
| Version | 1.0 |
| Status | For build review |
| Date | 29 December 2026 |
| Baseline | `dashboard/` tree at analysis time; consumes Phase-1 contract (CQW-02 §2) |
| Decisions consumed | D-CQW-01…07 (all) |
| Related bugs | BUG-Q05, BUG-Q09, Step 5 (display), PDF-proxy role mismatch (extra finding), BUG-Q11 (tests) |

All line numbers verified against the live tree during analysis. Nothing in this document has been implemented yet.

---

# 1. Current state (live-code facts)

## 1.1 Master data never reaches the line editor

| # | Fact | Evidence |
|---|---|---|
| 1 | New-quotation page fetches `/v1/materials?limit=200` and maps options to `{id, label}` **only** — price/HSN/GST/unit/description are dropped | `app/(app)/commercial/quotations/new/page.tsx:42-45`, `:58-63` |
| 2 | Materials **fetch failure is silently swallowed** (no `else` branch) → `materialOptions` stays `[]` → the select degrades to a raw **"Material UUID" text input** | `new/page.tsx:58-63`; `components/QuotationForm.tsx:341-351` |
| 3 | Selecting a material sets **only** `material_id` — no prefill of description/HSN/SAC/unit/rate/GST | `QuotationForm.tsx:314-352` (onChange `:324-326`) |
| 4 | A `material_id` missing from options is echoed as a raw UUID `<option>` | `QuotationForm.tsx:334-339` |
| 5 | Service master is a **raw UUID text box** ("Service UUID (blank = free-text line)") — no service list is fetched by any quotation page | `QuotationForm.tsx:354-367` |
| 6 | Detail-page draft editor re-fetches materials the same way, also silently `[]` on failure | `quotations/[id]/page.tsx:474-488` |
| 7 | Client default GST is `"18"` on a new line | `lib/commercial-actions.ts:282-297` (`emptyQuotationLine`) |

## 1.2 What the backend already offers (no backend feature work needed)

| API | Capability | Evidence |
|---|---|---|
| `GET /v1/materials?q=&limit=&cursor=` | server-side search; returns `description, unit, hsn_sac, gst_rate_bp, unit_price_minor, price_visible` — preparers are in `PRICE_ROLES` so they receive **real values** | `backend/app/api/v1/inventory.py:99-122`; `api_schemas/inventory.py:53-79`; `services/inventory.py:122-129` |
| `GET /v1/service-catalogue?q=` | open to any actor for search (20-row cap); returns `sac_code, standard_charge_paise, gst_rate_bp` for price-visible roles | `backend/app/api/v1/masters.py:127-154`; `services/masters.py:251-270` |

## 1.3 Quotation surfaces (no description / attachments today)

| Surface | Fact | Evidence |
|---|---|---|
| Detail page (1357 lines) | no quotation-level description field, no attachments block (only the linked **PO document**) | `quotations/[id]/page.tsx` — PO doc link `:1107-1121` |
| Lines table + totals | rendered for every viewer, money via `formatInrFromPaise`, no null guard | `:736-788`, `:790-847` |
| Approvals review (`QuotationReview`) | kv + full lines + full totals; no description, no attachments | `commercial/approvals/page.tsx:104-241` (terms `:153-155`, lines `:157-195`, totals `:196-237`) |
| Register rows | show `Total ₹…`, `GST ₹… · Contingency ₹…`, grand total | `commercial/page.tsx:469-489` |
| Types | `Quotation` has `terms` but **no** `description` / `attachments` | `domain/types.ts:905-949` (terms `:926`) |

## 1.4 Extra finding — PDF proxy role mismatch (in scope, fixed here)

| Gate | Value | Evidence |
|---|---|---|
| Detail **page** | `requireRole(COMMERCIAL_ROLES)` = reporting_manager, system_admin, **accounts** | `quotations/[id]/page.tsx:253`; `domain/access.ts:22-26` |
| **PDF proxy** | `APPROVER_ROLES` = reporting_manager, master_data_admin, system_admin | `app/api/commercial/quotations/[id]/pdf/route.ts:24` |

Consequence: **accounts** sees the "Download PDF" button (`page.tsx:570-579`) but gets **403**; **master_data_admin** can download but cannot open the page. Fix: align the proxy to `COMMERCIAL_ROLES` (the page gate) — see §6.

## 1.5 Test blast radius

| Test | What it locks |
|---|---|
| `infrastructure/dashboard-guards.test.ts:103-118`, `:197-221` | **every** server action in `quotations/[id]/actions.ts` must call exactly the mapped `requireRole` constant — any new action must be registered here |
| `quotations/[id]/actions.test.ts:384-407`, `:428-429` | exact create/update payload shape (`ticket_id`, `contingency_paise`, GSTIN normalisation, line ids); PATCH must **not** contain `ticket_id` |
| `components/QuotationForm.test.ts:97-138` | `linesJson` contains `rate_paise 10000 / discount_paise 120 / gst_rate_bp 1800`, service line `service_id: null` |
| `components/CommercialDetailPage.test.ts` | role-flag behaviour (master_data_admin sees no actions/ticket link but does see PDF; no PDF when pending; totals; GST banner) |
| `tests/e2e/qa-company-tax-profile.spec.ts:196,261,288` | clicks a **non-existent** "Issue quotation" button + expects a stale banner string (BUG-Q11 — rewritten in CQW-05) |

---

# 2. Component A — searchable pickers with master prefill (Q05, Q09)

## 2.1 Data plumbing

| Change | Detail |
|---|---|
| Option type | extend `QuotationFormOption` (`QuotationForm.tsx:21-24`) from `{id, label}` to carry prefill fields: `{id, label, description?, unit?, hsn_sac?, gst_rate_bp?, unit_price_minor?, standard_charge_paise?, sac_code?}` |
| Materials fetch | replace the single `limit=200` pull (`new/page.tsx:42-45`) with a **search box**: debounced `q` (≈300 ms) → `GET /v1/materials?q=…&limit=20`, server-side (cursor API already exists — no client-side filtering of a 200-row list) |
| Services fetch | **new**: `GET /v1/service-catalogue?q=…` (20-row cap is server-side; no `limit` param exists — do not send one) |
| Failure handling | both fetches get an explicit error branch → visible banner + retry, **never** a silent `[]`. The raw-UUID fallback input (§1.1 #2) is **removed** — if options cannot load, the form is unusable but honest |
| Detail-page editor | same search component reused (`quotations/[id]/page.tsx:474-488` becomes a shared hook/component rather than an inline `Promise.allSettled`) |

> Backend note: `GET /v1/materials` already supports `q` (max 200 chars) and cursor pagination (`inventory.py:99-122`) — the `limit=200` dropdown was a dashboard choice, not an API limit.

## 2.2 Prefill on select

| Line kind | On select, populate |
|---|---|
| `part` | `description` ← material `description` or `name`; `hsn_sac`; `unit`; `rate` ← `unit_price_minor / 100` (₹); `gst` ← `gst_rate_bp / 100` — **only when `price_visible` is true** (preparers always are; if a masked response arrives, leave the money inputs blank rather than writing `null` into a text field) |
| `service` | `description` ← service `name`; `hsn_sac` ← `sac_code`; `rate` ← `standard_charge_paise / 100`; `gst` ← `gst_rate_bp / 100` |

Rules:
- Prefill is a **convenience**; the server remains authoritative on save (Phase 2 overwrites field-actor values anyway; preparer values are their deliberate inputs).
- Changing the selection re-prefills (overwrites) the money fields — the preparer's adjustment happens *after* picking, which matches the product model ("auto-populated master rates, then adjust").
- An unknown/legacy `material_id` already on a draft: keep the echo-option behaviour (`QuotationForm.tsx:334-339`) so old drafts still render, but mark it "(not in current master search)".

## 2.3 Service line UX

Replace the UUID text box (`QuotationForm.tsx:354-367`) with the same searchable picker. Keep an explicit **"Free-text line (no service master)"** option visible to preparers only — it sets `service_id = null` and leaves description editable (existing backend allowance for web preparers, CQW-02 §3.4). The `"18"` GST default in `emptyQuotationLine` (`commercial-actions.ts:282-297`) is removed: a new line starts with blank GST, and blank → 0 bp per `percentToBasisPoints` (`:164-171`) unless the picker prefilled it.

## 2.4 Payload / validation changes (`lib/commercial-actions.ts`)

| Function | Change |
|---|---|
| `QuotationLinePayload` (`:173-184`) | money fields become optional (`rate_paise?`, `discount_paise?`, `gst_rate_bp?`) to match Phase-1 `QuotationLineIn` |
| `parseQuotationLinesJson` (`:186-258`) | keep validating **when present** (rate ≥0, gst 0–10000, qty >0, description non-blank, id rules) — presence-conditional rather than mandatory |
| `emptyQuotationLine` (`:282-297`) | drop `gst "18"`; money defaults become `""` (blank) rather than `"0.00"` so "unset" and "zero" stay distinguishable until the picker fills them |
| `quotationPayloadFromForm` (`actions.ts:230-280`) | omit money keys the user left blank (send `null`/absent, not `0`); add `description` pass-through |

---

# 3. Component B — Step-5 context: description + attachments (display on web)

## 3.1 Scope on the dashboard

Per D-CQW-04 the context is captured on Android and **viewed** on the web. For this release the dashboard is:

| Surface | Behaviour |
|---|---|
| Quotation **detail** page | new **"Quotation context"** panel: description text (or "—"), plus an attachment list reusing `components/AttachmentGrid.tsx` (read-only grid, links to `/api/attachments/[id]`) |
| Approvals **`QuotationReview`** | same description line in the kv block (next to terms, `approvals/page.tsx:153-155`) + attachment chips — the approver sees the field's context before deciding |
| Register | **no change** (context is per-quotation detail, not a list column) |
| Quotation **form** (create/edit, preparer) | optional `description` textarea added to `QuotationFormValues` / `QuotationForm` so a preparer can set or correct it during draft edit (`QuotationCreate/Update.description` already accepts it). **Attachment upload on the web is out of scope** for this release — files are field-captured; recorded as an open item if a preparer-side upload need emerges |
| Issued PDF | **untouched** — context never enters the PDF template (D-CQW-04) |

## 3.2 Types (`domain/types.ts`)

```ts
// Quotation (905-949) gains:
description?: string | null;
attachments?: QuotationAttachment[];   // metadata only

interface QuotationAttachment {
  id: string; filename: string; mime: string;
  size_bytes: number; created_at: string;
}
// Money fields on Quotation / QuotationLine / CommercialRegisterItem become `number | null`
// (Phase-1 contract) — every render site must become null-safe (§5).
```

## 3.3 Reading the bytes

`/api/attachments/[id]` already exists, checks `getSession()` + `INTERNAL_ROLES`, forwards the actor (`route.ts:25`), and sets `privateFileHeaders`. **No new proxy is required** — linked-quotation access is enforced by the backend branch (CQW-02 §5), which returns 403 for non-context roles; the proxy passes the error through. (Note `INTERNAL_ROLES` excludes `accounts` at the BFF layer — see §5 note.)

---

# 4. Component C — lifecycle-aware money on the dashboard

Dashboard viewers of quotation pages are `COMMERCIAL_ROLES` = {reporting_manager, system_admin, accounts}, all inside `QUOTATION_MONEY_READ_ROLES` (CQW-02 §3.1) — **the server never masks money for them**. Therefore:

| Change | Why |
|---|---|
| Null-safe rendering of every money cell (`formatInrFromPaise` call sites on detail `:770-781`, totals `:790-847`, register `:469-489`, approvals `:157-237`) | defensive: masked `null` must not render "₹NaN"/"₹0" if a future role lands inside a commercial page |
| No role-based hiding added | web roles legitimately see money in every status (adjust/approve need it) |
| Accounts | already money-privileged server-side; page-level redirect to `/commercial/approvals` unchanged (`commercial/page.tsx:72-78`) |

The **control** stays server-side (D-CQW-03); this component is only crash-proofing.

---

# 5. PDF proxy role fix (extra finding)

| File | Change |
|---|---|
| `app/api/commercial/quotations/[id]/pdf/route.ts:24` | `APPROVER_ROLES` → `COMMERCIAL_ROLES` (align with the page gate at `page.tsx:253`) |

Effect: accounts can download the PDF they can already open the page for; `master_data_admin` loses a download it never had page access to (it still reads quotations through other routes if entitled). Update `pdf/route.test.ts:40-58` (currently asserts `field_visitor` 403 — stays valid; add an accounts-allowed case) and the `dashboard-guards`-style role map if the proxy is registered there.

> **Cross-layer note (recorded, not fixed here):** `/api/attachments/[id]` gates on `INTERNAL_ROLES`, which **excludes `accounts`** (`access.ts:83-88`), while the backend context-read set **includes** accounts (D-CQW-04). An accounts user viewing quotation context would be blocked by the BFF before reaching the backend. Fix in this release: widen the attachments-proxy gate for this route to `INTERNAL_ROLES | ACCOUNTS_ROLES` (or a dedicated `QUOTATION_CONTEXT_ROLES` constant mirroring the backend set), with a matching case in `route` tests. This is a one-line gate change — include it with §3 so the approvals review actually works for accounts.

---

# 6. Test plan (`dashboard/`)

## 6.1 Existing tests to update

| File | Change |
|---|---|
| `components/QuotationForm.test.ts:97-138` | prefill assertions: selecting a material writes description/HSN/unit/rate/GST; `linesJson` shape follows (money keys present when filled); blank GST no longer defaults to 1800 |
| `lib/commercial-actions.test.ts:69-116` | `parseQuotationLinesJson` with money keys **absent** → valid; present → validated as today; `"[]"` still rejected |
| `app/(app)/commercial/quotations/[id]/actions.test.ts:384-407` | create payload includes `description` when set; money keys omitted when blank; role assertions unchanged |
| `components/CommercialDetailPage.test.ts` | context panel renders description + attachment chips; masked (`null`) money renders nothing rather than ₹0; PDF link for accounts (with §5) |
| `app/api/commercial/quotations/[id]/pdf/route.test.ts:40-58` | accounts → 200 path added; `field_visitor` → 403 retained |
| `infrastructure/dashboard-guards.test.ts` | register any new/changed action role set; if a new server action is added (none expected — description rides `createQuotationAction`/`updateQuotationAction`), add its mapping |
| `components/CommercialApprovalInboxPage.test.ts` | `QuotationReview` shows description + attachments |

## 6.2 New tests

| Suite | Cases |
|---|---|
| `QuotationPickerTest` (new) | debounced `q` fires one request per pause; select prefills all master fields; masked response (`price_visible=false`) leaves money blank; fetch failure shows an error banner and **no** UUID fallback input; service picker replaces the UUID box; free-text option only for preparers |
| `QuotationContextTest` (new) | description ≤2000 accepted / >2000 rejected client-side; attachment chips link to `/api/attachments/[id]`; no attachment panel when `attachments` empty |
| `QuotationMoneyNullTest` (new) | `null` money on detail/register/approvals renders no currency text and throws no error |

## 6.3 Gates before merge

```bash
cd dashboard
npm run typecheck && npm run lint && npm run test && npm run build
```

E2E (`npm run test:e2e`) runs in Phase 6 — the rewritten `qa-company-tax-profile.spec.ts` is specified in CQW-05 §3.
