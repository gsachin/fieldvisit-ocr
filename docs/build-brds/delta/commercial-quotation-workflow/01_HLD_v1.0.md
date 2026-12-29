---
title: "Commercial Quotation Workflow — Delta HLD"
subtitle: "Pricing authority, price-free field capture, quotation context and lifecycle-aware masking"
author: "TPO / Product Owner"
date: "Version 1.0 · 29 December 2026"
subject: "High-level design for the quotation capture → server-pricing → preparation → readymade workflow"
keywords: "quotation HLD, server pricing, role model, masking, attachments, GST"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | CQW-01 |
| Document title | Commercial Quotation Workflow — Delta HLD |
| Version | 1.0 |
| Status | For build review (depends on decisions D-CQW-01…07 in `00_Index`) |
| Date | 29 December 2026 |
| Sources | Approved BRD v1.0 (immutable), Delta HLD/LLD 01–04, T14 design/status, live-code analysis of DB / backend / dashboard / Android |
| Related bugs | BUG-Q01, Q02, Q03, Q04, Q05, Q09, Q11, Q13 + Step-5 capability |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 29 Dec 2026 | TPO / Product Owner | Initial HLD |

---

# 1. Problem statement

## 1.1 The workflow we are building to

```
Ravi (field, Android)            Backend                     Priya / Suresh (web, dashboard)
─────────────────────            ───────                     ─────────────────────────────
Pick materials/services          Price EVERY line            Open pending item
+ quantities                     from master data            → master rates already populated
Optional: description + ≤5 files → pending-approval item     → make deliberate adjustments
Submit  ────────────────────────►                            → approve / decline
       (job done)                                             │
                                                               ▼
Ravi (post-approval) ◄────────────────────────────────  readymade quotation
View / download / share                                   (issued, PDF, number assigned)
```

## 1.2 What is broken today (live-code facts)

| # | Gap | Evidence | Severity |
|---|---|---|---|
| 1 | Material lines and free-text lines are **never server-priced** — client `rate/discount/gst/hsn` pass through verbatim | `services/commercial.py:381-383` (`service_id is None → pass through`); `Material.unit_price_minor` never read in `commercial.py` | **Critical** (money integrity) |
| 2 | `field_visitor` may send `customer_gstin`, `terms` freely; only `contingency_paise` is role-guarded | `create_quotation:701-726`, `_guard_contingency:667-682` | High |
| 3 | Android form **requires** a rate from a role that cannot see prices, and defaults GST to 18% | `CommercialForms.kt:95` (`issues()` requires rate), `:135` (`gstRateBp ?: "18"`) | High |
| 4 | Android exposes "Add free-text line" with full price inputs to field users | `QuotationFormScreen.kt:164-167`, `:247-287` | High |
| 5 | Quotation money is returned to **every** caller with no masking; Android/dashboard render it always | `serialize_quotation(row, db=None)` — no roles (`commercial.py:523-595`); `QuotationLineOut` money non-optional (`api_schemas/commercial.py:98-102`) | High (violates FR-MOB-046/053/073, BR-10/11) |
| 6 | Web material selection sets only `material_id` (no master prefill); service is a raw UUID box; fetch failure silently degrades to a UUID input | `QuotationForm.tsx:324-326`, `:358-366`; `new/page.tsx:58-63` | Medium |
| 7 | No quotation-level description or attachment exists anywhere | `Quotation` has only `terms` (`db/models/commercial.py:152`); `Attachment` has no `quotation_id` (`db/models/intake.py:68-97`) | Missing (new capability) |
| 8 | `.docx` rejected in two allow-lists; Android forces `.jpg` extension and has no client size check; Android has no attachment GET call | `submissions.py:21-26`, `security/evidence.py:27`, `MediaFiles.kt:10-16`, `FieldRepository.kt:16-22` | Medium (Step 5 enabler) |

## 1.3 What already works and must not be rebuilt

- **Service Master server-pricing** (`_resolve_service_lines`, `commercial.py:367-407`) with hostile-input test (`test_t13:292`) — this is the pattern to extend.
- **Role-based master-price masking** for materials/services (`PRICE_ROLES`, `mask_material_pricing` `inventory.py:335-350`, `masters.py:235-236`) and its tests.
- **Contingency guard** (`_guard_contingency`) — the role-guard pattern for header fields.
- **Attachment pipeline**: multipart upload, idempotency, 10 MiB cap, sha256 dedupe, `GET /v1/attachments/{id}/content` with `private, no-store, nosniff`, `AttachmentGrid` UI, two dashboard upload patterns, Android `OpenDocument` + cache-copy + multipart helpers.
- **PO document-link validation** (`_validate_document_attachment`, `commercial.py:2105-2113`) — the link pattern to mirror.
- **Issue-time validation**: HSN required when GST>0, material active, tax recompute over stored lines (`issue_quotation:1481-1658`).

---

# 2. Role and responsibility model

## 2.1 Actor matrix across the workflow

| Phase | `field_visitor` (Android) | `reporting_manager` / `system_admin` (web) | `accounts` (web) | `inventory_user` (web) |
|---|---|---|---|---|
| Capture lines (ids + qty) | ✅ **only ids + qty (+ optional description)** | ✅ full (master-prefilled, adjustable) | — | — |
| Set line prices/discount/GST/HSN | ❌ server-priced | ✅ deliberate adjustment | — | — |
| Free-text priced service line | ❌ (service picker only) | ✅ | — | — |
| `customer_gstin`, `terms` | ❌ server-rejected | ✅ | — | — |
| `valid_until` | ✅ | ✅ | — | — |
| `contingency_paise` | ❌ (existing guard) | ✅ (existing guard) | — | — |
| Quotation description + ≤5 files | ✅ capture & upload (pre-submit view) | ✅ view (internal context) | ✅ view | ✅ view |
| Read quotation money (pre-approval) | ❌ masked by server | ✅ | ✅ | ✅ |
| Read readymade quotation money | ✅ (issued/accepted/rejected/expired) | ✅ | ✅ | ✅ |
| Submit for approval / issue to customer | ❌ (existing: `require_preparer`) | ✅ | — | — |
| Verify stock | — | — | — | ✅ (existing `require_inventory`) |
| Approve in inbox | — | — | ✅ (existing) | — |

Roles are resolved **server-side from the database per request** (`actor_roles()` → `identity_service.role_codes`); clients never assert roles in payloads.

## 2.2 Enforcement levels

| Rule | Level |
|---|---|
| Field payload lock (ids+qty only), header guards, master pricing, ≤5 attachments, docx validation, money masking | **backend-enforced** (service layer) |
| Draft edit scope (ticket visitor / assigned manager / admin) | **backend-enforced** (`_ensure_update`, existing) |
| Hiding price inputs on Android / prefill on web | UI convenience only — never the control |
| Server-action `requireRole` on dashboard | server-action-only (existing pattern, kept) |

---

# 3. Architecture overview

```
┌──────────────────────── Android ────────────────────────┐
│ QuotationFormScreen (qty-only lines, service picker)    │
│ + NEW: description TextField + ≤5-file picker (≤10MB)   │
│ → create/update request: ids+qty+description+attachment_ids
└──────────────────────────┬──────────────────────────────┘
                           │ POST/PATCH /v1/quotations
┌──────────────────────────▼──────────────────────────────┐
│ Backend service (commercial.py)                         │
│  1. role resolve (actor_roles)                          │
│  2. PAYLOAD LOCK ── field_visitor: ids+qty only,        │
│     reject commercial fields + free-text + gstin/terms  │
│  3. _resolve_service_lines (existing)                   │
│  4. _resolve_material_lines (NEW: price from Material)  │
│  5. _validate_lines (existing + link/≤5 checks)         │
│  6. totals (existing) → persist                         │
│  7. serialize_quotation(+roles) → MASK money for field  │
│     while status ∈ {draft,pending_approval,             │
│     commercial_approved,inventory_verified}             │
└──────────────────────────┬──────────────────────────────┘
                           │
     ┌─────────────────────┼─────────────────────┐
     ▼                     ▼                     ▼
 DB (0054:            Contracts              Attachments
 quotations.description openapi.json          upload → ticket
 attachments.quotation_id com.yaml (unfreeze) kind=quotation_note
 AttachmentKind + registry + matrix           link ≤5 at create
  quotation_note                              read: web-only once linked
                                              (unlinked: uploader view)
┌──────────────────────── Dashboard ───────────────────────┐
│ Searchable material/service pickers → master prefill     │
│ Description + AttachmentGrid (read-only) on detail and   │
│ approvals review; PDF proxy role fix                     │
└──────────────────────────────────────────────────────────┘
```

---

# 4. Design component A — pricing authority (Q01, Q03, Q05, Q09)

## 4.1 Principle

**Identity and quantity are the field user's input; money is master data; adjustments are a preparer act.**

## 4.2 Server-pricing resolution (backend)

Extend the existing T13 pattern to a two-source resolver, run before validation and tax calculation on **both** create and update:

| Line shape | Source of truth | Behaviour |
|---|---|---|
| `service_id` set | `ServiceCatalogue` (charge/SAC/GST NOT NULL + CHECKed) | existing `_resolve_service_lines` — unchanged |
| `kind="part"`, `material_id` set | `Material` (`unit_price_minor` NOT NULL, coupled to `chargeable`; `hsn_sac`/`gst_rate_bp` nullable) | **NEW `_resolve_material_lines`** — snapshot `name/description`, `hsn_sac`→`None` if NULL, `rate=unit_price_minor`, `gst_rate_bp`→0 if NULL, `unit` (D-CQW-02) |
| free-text service (`service_id is None`) | caller | **allowed only for web preparers**; `field_visitor` → 422 (Q03) |

**Role split** (decides who may supply money at all):

- `field_visitor` ∈ `actor_roles` → **payload lock**: only `material_id`/`service_id` + `quantity` (+ optional `description`); any supplied `rate_paise`/`discount_paise`/`gst_rate_bp`/`hsn_sac`/`unit` → 422 with field-level errors (explicit rejection, not silent ignore — the client must not believe its value stuck).
- web preparer (`reporting_manager`/`system_admin`) → **unchanged freedom** (their job is adjustment); master values arrive pre-filled from the picker (component D) rather than being forced.

## 4.3 Header fields (D-CQW-01)

`customer_gstin` and `terms` become **preparer-only**, guarded with the exact `_guard_contingency` pattern (create: non-empty value; update: explicit field presence). `valid_until` stays open to all actors (Android already collects it). Contingency guard untouched.

## 4.4 Master-data prefill on web (Q05, Q09)

The read APIs already support everything needed — no backend feature work, only dashboard consumption:

- `GET /v1/materials?q=&limit=&cursor=` returns `description, unit, hsn_sac, gst_rate_bp, unit_price_minor, price_visible` (`inventory.py:99-122`); preparers are in `PRICE_ROLES` so they receive real values.
- `GET /v1/service-catalogue?q=` is open to any actor for search (cap 20 rows) and returns `sac_code/standard_charge_paise/gst_rate_bp` for price-visible roles (`masters.py:127-154`).

Dashboard change: searchable pickers with debounce; selecting a row **prefills** the line; server still authoritative on save. Failure to fetch must surface an error — never silently degrade to a raw UUID input.

---

# 5. Design component B — price-free field capture (Q02, Q03)

## 5.1 Form rules (Android)

| Element | Rule |
|---|---|
| Part line | material picker (identity only) + **quantity** only. No rate/discount/GST/HSN/unit inputs |
| Service line | service picker (identity only) + **quantity** only (existing T13 branch, kept) |
| Free-text line button | **removed for field users** (Q03) — off-master work is a master-data issue for the preparer |
| `"18"` GST default | **removed** — no GST value is ever authored client-side |
| Validation | `issues()` requires only quantity (and material/service id); money parsers become preparer-only helpers |
| Payload | zero-placeholder `toLine()` (existing trick at `CommercialForms.kt:109-116`) becomes the **universal** path; backend rejects any non-zero commercial value from a field actor as defence-in-depth |

## 5.2 Why both sides

UI removal gives a clean field flow; the backend payload lock (4.2) is the actual control. Neither alone is sufficient (UI-only enforcement is explicitly not a rule).

---

# 6. Design component C — lifecycle-aware masking (Q04)

## 6.1 Masking rule (D-CQW-03)

For a caller whose roles do **not** intersect the read-privileged set (`reporting_manager`, `master_data_admin`, `system_admin`, `inventory_user`, `accounts` — i.e. everyone except `field_visitor`/`website_admin` in practice):

| Status | Money fields (`rate_paise`, `discount_paise`, `gst_rate_bp`, `line_total_paise`, `tax_paise`, `subtotal/discount/taxable/cgst/sgst/igst/tax/total_paise`, `contingency_paise`, register `total_paise`/`tax_paise`/`po_value_paise`/`mismatch_paise`) |
|---|---|
| `draft`, `pending_approval`, `commercial_approved`, `inventory_verified` | **`null` (masked)** |
| `issued`, `accepted`, `rejected`, `expired` | returned (the readymade document) |

Rationale: pre-approval the quotation is internal work-in-progress the field user must not price-shop; post-approval it is the document they hand the customer.

## 6.2 Where masking applies

| Surface | Change |
|---|---|
| `serialize_quotation` / `serialize_quotation_line` | gain a roles/scope parameter; money keys → `None` when masked |
| `QuotationLineOut` / `QuotationOut` / `CommercialRegisterItemOut` | money fields → `int | None` (contract change, D-CQW-07) |
| Android list (`QuotationsScreens.kt:151`, `:157-159`) and detail (`:257-273`, `:313-327`) | render money only when non-null (and/or status readymade) — null-safe rendering is mandatory |
| Dashboard | unchanged for `COMMERCIAL_ROLES` viewers (they are always read-privileged); no UI change required beyond null-safe rendering |

## 6.3 Non-goals

- No masking of **master data** reads — already handled by `PRICE_ROLES`.
- No masking of the **issued PDF** — it is the readymade document.
- No client-side-only hiding (rejected: enforcement must be server-side).

---

# 7. Design component D — quotation context: description + attachments (Step 5)

## 7.1 Capability spec (design-review decisions)

| Parameter | Value | Decision |
|---|---|---|
| Description | optional free text on the quotation header, max 2000 chars (align with `terms` bound) | Step 5 |
| Files | **≤5 per quotation**, **≤10 MB each** (`ocr_max_bytes`) | D-CQW-05 |
| Formats | `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, **`application/vnd.openxmlformats-officedocument.wordprocessingml.document` (.docx)** | D-CQW-06 (.docx only) |
| Mandatory? | **Optional** (description and/or files) | Step 5 |
| Audience | **internal web roles only** (`COMMERCIAL_ROLES`); never in the issued PDF, never shown to the customer, not rendered on Android after submit | D-CQW-04 |
| Field view-before-submit | local preview before upload + re-view of uploaded (unlinked) files | Step 5 |

## 7.2 Lifecycle

```
1. UPLOAD (pre-quotation)     POST /v1/tickets/{id}/attachments  kind=quotation_note
                              (existing route + new kind; existing idempotency/size/mime/dedupe)
                              → readable by the uploader (view-before-submit) via
                                GET /v1/attachments/{id}/content  (existing)
2. LINK (on create/update)    attachment_ids[≤5] on QuotationCreate/Update
                              → validated like _validate_document_attachment:
                                attachment exists, belongs to this ticket, kind=quotation_note,
                                not already linked to another quotation, count ≤5
                              → attachments.quotation_id set
3. VIEW (post-link)           web roles only (new branch in _ensure_attachment_access);
                              field_visitor read → 403 once linked  (D-CQW-04)
4. UNLINK/REPLACE (draft)     update with a new attachment_ids set (draft-only, existing
                              QUOTE_NOT_DRAFT guard); orphaned rows keep ticket linkage
5. RETENTION                  follows existing attachment retention; SET NULL on quotation
                               delete keeps the file reachable through the ticket
```

**Why upload-to-ticket first:** the Android form captures files *before* the quotation exists (Step 5 precedes submit); the PO document pattern already proves ticket-linked attachments can be bound to a commercial record at write time.

## 7.3 Data model

| Object | Change |
|---|---|
| `quotations` | **+ `description` (Text, nullable)** |
| `attachments` | **+ `quotation_id` (Uuid, FK → `quotations.id`, `ondelete SET NULL`, indexed)** — mirrors `submission_id`/`ticket_id`/`equipment_id` |
| `AttachmentKind` | **+ `quotation_note`** (named CHECK swap in batch mode, both dialects) |

No join table: the scalar-parent-FK pattern is the house style (`PurchaseOrder.document_attachment_id`, `InventoryTransaction.evidence_attachment_id`); ordering is `created_at`; the ≤5 rule is service-enforced.

## 7.4 Content security for .docx

.docx enters an evidence store that today only knows images/PDF. Required controls (detail in 02 §6.4):

1. Allow-list extension in **both** `ALLOWED_UPLOADS` (`services/submissions.py:21-26`) and `ALLOWED_MIMES` (`security/evidence.py:27`).
2. **Container validation**: valid ZIP, bounded entry count and total uncompressed size (zip-bomb guard), no path traversal in entry names (zip-slip), reject macro payloads (`vbaProject.bin`, `vbaData.xml`), require `[Content_Types].xml` + `word/document.xml`.
3. Malware scan (existing pipeline step).
4. CDR/disarm: images/PDF keep the existing disarmer; docx gets **validation + macro rejection** now, full content disarm recorded as a follow-up under `29_AV_CDR_Pipeline` (open item, non-blocking).

---

# 8. Security and abuse considerations

| Threat | Treatment |
|---|---|
| Field user prices a line via raw API call | Backend payload lock (4.2) — 422 with field errors; service is the control, UI is convenience |
| Field user sets GSTIN/terms to mislead the customer | D-CQW-01 header guards (4.3) |
| Field user reads other teams' quotation context files | Existing `_ensure_ticket_visible` scope on upload + **new quotation branch** on read (web-only after link) |
| Customer receives internal context | Context is never part of `QuotationOut` PDF paths; `serialize_quotation` excludes attachment bytes; PDF template untouched |
| Zip-bomb / zip-slip / macro docx | 7.4 container validation |
| Oversize upload | existing `read_upload_limited` (413 `ATTACHMENT_TOO_LARGE`, streamed 1 MiB chunks) |
| Duplicate/replay upload | existing idempotency scope keyed on `{ticket_id, kind, sha256}` → 200 on duplicate |
| Stale client sends prices after upgrade | Field lock keyed on **server-resolved roles**, not client claims; Android + backend release together |
| Masking bypass by direct API call | Masking is in the serializer (server-side), not the client |
| `verify-stock` missing record scope (found during analysis) | Recorded as a finding for the adjacent BUG-Q06 backlog — not fixed here |

---

# 9. Contract impact (D-CQW-07 unfreeze)

| Artifact | Change |
|---|---|
| `docs/openapi.json` | `QuotationLineIn` money → optional; `QuotationCreate/Update` + `description`, `attachment_ids`; `QuotationOut` + `description`, `attachments`, money → nullable; `QuotationLineOut`/`CommercialRegisterItemOut` money → nullable; `AttachmentKind` + value; (no new paths expected — upload reuses `POST /v1/tickets/{id}/attachments`) |
| `contracts/openapi/com.yaml` | unfreeze → regenerate via `scripts/generate_service_openapi.py --write` |
| `architecture/api_contract_registry.json` | COM entry schema/operation notes; **no new operations** (verify during Phase 1) |
| `architecture/route_authorization_matrix.json` | update quotation rows' scope notes for the payload lock + masking; `POST /v1/tickets/{id}/attachments` row gains `quotation_note` kind note |
| Events | `quotation.issued` / `quotation.approved` payloads unchanged (context fields are not event material) — confirm in Phase 1 |
| Android parity | `scripts/check_contract_parity.py` pairs do **not** include `Quotation*` (verified) — covered by explicit tests instead |

---

# 10. Delivery sequence and dependencies

```
Phase 0  decisions (D-CQW-01…07) + contract unfreeze approval
   │
Phase 1  migration 0054 + schema changes + openapi/com.yaml/registry/matrix regen
   │      exit: check_openapi_contract --strict + check_api_contract_registry green
   ▼
Phase 2  backend service: resolver, payload lock, header guards, link validation,
   │      serializer masking, docx allow-list + container validation, access branch
   ▼
Phase 3  backend tests: invert test_t13:443, hostile suites, masking, attachments, docx
   │      exit: pytest -q green
   ├───────────────┬────────────────────────────┐
   ▼               ▼                            │
Phase 4 Android   Phase 5 Dashboard (parallel)  │
   │               │                            │
   └───────┬───────┘                            │
           ▼                                    │
Phase 6  release verification (Q11 e2e rewrite, Q13 PG run, root checks)
           exit: evidence pack (05 §5)
```

Contract-first ordering exists because Android and dashboard both type against `QuotationOut`; building clients before Phase 1 would force rework.

---

# 11. Risks and mitigations

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | Frozen contract drift | CI red on `--check` | Phase 1 regenerates snapshot + service contract together; unfreeze recorded (D-CQW-07) |
| R2 | Enum CHECK swap under `render_as_batch=True` recreates tables on SQLite | Migration risk | Follow `0053` drop/create-CHECK pattern; up/down on SQLite **and** PostgreSQL (Q13) |
| R3 | Field lock breaks older Android builds that send prices | Client errors | Explicit 422 field errors (not silent ignore); coordinated release; web path unchanged |
| R4 | .docx content threat | Evidence-store compromise | Container validation + macro rejection + AV scan; CDR follow-up recorded |
| R5 | Nullable money fields break typed clients | Runtime nulls | Android/dashboard null-safe rendering in phases 4–5; explicit decode tests |
| R6 | Inverting `test_t13:443` loses preparer-path coverage | Regression blind spot | Companion **preparer free-text still allowed** test added alongside the inverted field-rejection test |
| R7 | Masking hides totals the field user legitimately needs post-approval | UX | Reveal on readymade statuses exactly per D-CQW-03; UAT cases in 05 §2 |

---

# 12. Open items (non-blocking)

| Item | Owner | Note |
|---|---|---|
| Full CDR/disarm for .docx | Security / `29_AV_CDR_Pipeline` | Validation + macro rejection ships first |
| BUG-Q06 inventory verification surface + `verify-stock` record scope | Product + backend | Out of scope; finding recorded in 02 §7 |
| BUG-Q07 / Q08 / Q10 / Q12 | Adjacent backlog | Listed in `00_Index` §2.2 |
| Material master HSN/GST completeness report | Master data admin | Consequence of D-CQW-02 — gaps surface at issue time |
