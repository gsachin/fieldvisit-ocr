---
title: "Commercial Quotation Workflow — Backend LLD"
subtitle: "Migration 0054, schemas, pricing lock, context links, masking, docx and access rules"
author: "TPO / Product Owner"
date: "Version 1.0 · 29 December 2026"
subject: "Low-level backend design: DB, API schemas, services, routes, contracts and tests"
keywords: "backend LLD, quotation, migration 0054, server pricing, masking, attachments"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | CQW-02 |
| Document title | Commercial Quotation Workflow — Backend LLD |
| Version | 1.0 |
| Status | For build review |
| Date | 29 December 2026 |
| Baseline | Migration head `0053`; `contracts/openapi/com.yaml` frozen (unfreeze = D-CQW-07) |
| Decisions consumed | D-CQW-01 (header fields), D-CQW-02 (master gaps), D-CQW-03 (masking), D-CQW-04…06 (attachments), D-CQW-07 (unfreeze) |

All line numbers verified against the live tree during analysis. Nothing in this document has been implemented yet.

---

# 1. Migration `0054_quotation_context_pricing.py`

`down_revision = "0053"` (head is `0053_material_issue_stock_deduction.py`; docs claiming head `0052`/`0053` in the T14/T15 handoffs are stale). Alembic `file_template` is default (`%(rev)s_%(slug)s`) — filename convention `0054_<slug>.py`.

## 1.1 Changes

| # | DDL | Notes |
|---|---|---|
| 1 | `ALTER TABLE quotations ADD COLUMN description TEXT NULL` | Mirrors `terms` (`db/models/commercial.py:152`). No default, no NOT NULL. |
| 2 | `ALTER TABLE attachments ADD COLUMN quotation_id UUID NULL` | FK → `quotations.id`, `ondelete="SET NULL"`, `index=True` (name `ix_attachments_quotation_id`). Mirror form: `0007_commercial_quotations.py:151,162-166` uses `op.f("fk_...")` wrappers — do the same: `op.f("fk_attachments_quotation_id_quotations")`. |
| 3 | `AttachmentKind` gains `quotation_note` | `native_enum=False` → VARCHAR + named CHECK `attachment_kind` (`db/models/intake.py:15-23`). Inside `op.batch_alter_table("attachments")`: `op.drop_constraint("attachment_kind", ...)` then `op.create_check_constraint("attachment_kind", "kind IN ('centre_photo','serial_photo','material_slip','completion_evidence','other','quotation_note')", ...)`. Pattern already proven in `0053:46-49`. |

## 1.2 Model edits (same change set)

| File | Edit |
|---|---|
| `app/db/models/commercial.py` | `Quotation` + `description: Mapped[str \| None] = mapped_column(Text, nullable=True)` near `terms` (line ~152) |
| `app/db/models/intake.py` | `Attachment` + `quotation_id: Mapped[uuid.UUID \| None] = mapped_column(Uuid(as_uuid=True), ForeignKey("attachments→quotations.id", ondelete="SET NULL"), nullable=True, index=True)`; relationship optional |
| `app/db/models/enums.py` | `AttachmentKind` + `QUOTATION_NOTE = "quotation_note"` (line ~49) |

## 1.3 Dialect rules to keep (house style — verified)

1. **Explicit constraint names** — `base.py:9-14` naming convention has no `ck` key; every `CheckConstraint` carries `name="ck_..."/named CHECK`. Keep doing that.
2. **`render_as_batch=True`** (`migrations/env.py:30,46`) — all ALTERs via `op.batch_alter_table`; constraint swaps recreate the table on SQLite.
3. **`op.f(...)`** wrappers for convention-derived FK/PK/unique names.
4. **No new partial indexes needed**; if added, pass both `sqlite_where=` and `postgresql_where=`.
5. **Downgrade**: drop `description`; drop `ix_attachments_quotation_id` + `quotation_id` column; remove `quotation_note` from the CHECK (batch). Note the standing caveat that SQLite batch recreate is heavy — run on PG for release evidence (Q13).
6. **SQLite FK enforcement is off** in this codebase (no `PRAGMA foreign_keys=ON`) — `SET NULL` behaviour is only exercised on PostgreSQL; the PG run in Phase 6 is therefore mandatory, not optional.

---

# 2. API schema changes (`app/api_schemas/commercial.py`)

## 2.1 `QuotationLineIn` (lines 35-60)

```python
class QuotationLineIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal["service", "part"]
    material_id: UUID | None = None
    service_id: UUID | None = None
    description: str = Field(min_length=1, max_length=300)
    hsn_sac: str | None = Field(default=None, max_length=20)
    quantity: Decimal = Field(gt=0, le=1_000_000)
    unit: str | None = Field(default=None, max_length=20)
    # D-CQW: money fields become optional at the schema layer; the service
    # decides per role whether they are required (preparer) or forbidden
    # (field_visitor -> 422). Server pricing overwrites them regardless.
    rate_paise: int | None = Field(default=None, ge=0, le=1_000_000_000)
    discount_paise: int | None = Field(default=None, ge=0, le=1_000_000_000)
    gst_rate_bp: int | None = Field(default=None, ge=0, le=10000)
```

- Keep `_kind_material_consistency` (lines 52-60) unchanged.
- Additive change → **not** a breaking rename, but nullability of `QuotationLineOut` money **is** breaking for typed consumers → covered by D-CQW-07 unfreeze.

## 2.2 `QuotationCreate` (63-75) / `QuotationUpdate` (78-85)

```python
    # NEW — Step 5, optional (D-CQW-05)
    description: str | None = Field(default=None, max_length=2000)
    attachment_ids: list[UUID] = Field(default_factory=list, max_length=5)
```

`QuotationUpdate` gets the same two fields (both optional; PATCH semantics via `model_fields_set` as today, line 773).

## 2.3 Outputs

| Schema | Change |
|---|---|
| `QuotationLineOut` (88-102) | `rate_paise`, `discount_paise`, `gst_rate_bp`, `line_total_paise`, `tax_paise` → `int \| None` (masked ⇒ `None`) |
| `QuotationOut` (127-170) | `subtotal_paise`, `discount_paise`, `taxable_paise`, `cgst_paise`, `sgst_paise`, `igst_paise`, `tax_paise`, `total_paise`, `contingency_paise` → `int \| None`; **+ `description: str \| None`**; **+ `attachments: list[QuotationAttachmentOut]`** |
| NEW `QuotationAttachmentOut` | `{id, filename, mime, size_bytes, created_at}` — metadata only, never bytes (bytes only via `GET /v1/attachments/{id}/content`) |
| `CommercialRegisterItemOut` (382-412) | `total_paise`, `tax_paise`, `contingency_paise`, `po_value_paise`, `mismatch_paise` → `int \| None` |

---

# 3. Service changes (`app/services/commercial.py`)

## 3.1 Constants

```python
# Existing (line 661) — reused, no rename:
WEB_PREPARER_ROLES = {RoleCode.REPORTING_MANAGER.value, RoleCode.SYSTEM_ADMIN.value}

# NEW — roles that may READ unmasked quotation money (D-CQW-03).
# field_visitor and website_admin are excluded by construction.
QUOTATION_MONEY_READ_ROLES = (
    {r.value for r in RoleCode} - {RoleCode.FIELD_VISITOR.value, RoleCode.WEBSITE_ADMIN.value}
)

# NEW — roles allowed to read linked quotation context (D-CQW-04)
QUOTATION_CONTEXT_READ_ROLES = {
    RoleCode.REPORTING_MANAGER.value,
    RoleCode.SYSTEM_ADMIN.value,
    RoleCode.ACCOUNTS.value,
}
```

(Exact enum arithmetic to be written defensively against the 7-value `RoleCode` at `db/models/enums.py:12-20`; an explicit allow-set is acceptable if clearer.)

## 3.2 Payload lock helper (Q01, D-CQW-01)

```python
FIELD_MONEY_FIELDS = ("rate_paise", "discount_paise", "gst_rate_bp", "hsn_sac", "unit")

def _guard_field_payload(payload, actor_roles) -> None:
    """field_visitor: ids + quantity + optional description only."""
    if actor_roles is None or not (actor_roles & {RoleCode.FIELD_VISITOR.value}):
        return                                   # web preparers unaffected
    errors = []
    for i, line in enumerate(payload.lines):
        # money must be absent/None (schema now allows None)
        for f in FIELD_MONEY_FIELDS:
            if getattr(line, f) is not None:
                errors.append({field: f"lines[{i}].{f}",
                               message: "Field submissions carry quantity only; "
                                        "the server prices this line from master data."})
        if line.kind == "service" and line.service_id is None:
            errors.append({field: f"lines[{i}].service_id",
                           message: "Choose a service from the Service Master."})
        if line.description_supplied_by_client ... # optional: allow description, no check
    # header guards — same shape as _guard_contingency (line 667)
    if payload has customer_gstin (explicit/non-blank):  → forbidden("preparer-only")
    if payload has terms (explicit/non-blank):           → forbidden("preparer-only")
    if errors: raise validation_error("...", fields=errors)
```

- `valid_until` and `contingency_paise` handled as today (contingency keeps `_guard_contingency`; `valid_until` untouched — D-CQW-01).
- On **update**: use `payload.model_fields_set` (pattern at line 773) so an *explicit* empty `terms` from a field actor is also refused (mirrors `explicit=True` contingency logic, lines 673-677).
- Error style: 422 `VALIDATION_FAILED` with `fields[]` (existing `validation_error` helper) for line fields; 403 `FORBIDDEN` for header fields (matches contingency guard behaviour).

## 3.3 `_resolve_material_lines` (NEW — Q01, D-CQW-02)

```python
def _resolve_material_lines(db, lines, *, field_locked: bool) -> list[QuotationLineIn]:
    """Server-price every part line from the Material Master (T13 pattern)."""
    resolved, errors = [], []
    for index, line in enumerate(lines):
        if line.kind != "part":
            resolved.append(line); continue
        material = db.get(Material, line.material_id) if line.material_id else None
        if material is None or not material.active:
            errors.append({field: f"lines[{index}].material_id",
                           message: "Choose an active material from the master."})
            resolved.append(line); continue
        # D-CQW-02 snapshot as-is: price guaranteed NOT NULL (coupled to
        # `chargeable` by ck_materials_chargeable_price); HSN/GST may be NULL.
        resolved.append(line.model_copy(update={
            "description": material.name,          # or material.description or name
            "hsn_sac": material.hsn_sac,           # NULL -> None (issue-gate catches GST>0 w/o HSN)
            "rate_paise": material.unit_price_minor,  # 0 allowed for non-chargeable parts
            "discount_paise": 0,                   # field path: no client discount (see note)
            "gst_rate_bp": material.gst_rate_bp or 0, # NULL -> 0
            "unit": material.unit,                 # NOT NULL on Material
        }))
    if errors: raise validation_error("Some quotation lines are invalid.", fields=errors)
    return resolved
```

**Note on `discount_paise` for preparers:** the preparer must still be able to give a discount (their adjustment act). Therefore resolution differs by role:

| Role | `rate` | `discount` | `gst`/`hsn`/`unit`/`description` |
|---|---|---|---|
| `field_visitor` | forced from master | **forced to 0** (client value already rejected by `_guard_field_payload`) | forced from master |
| web preparer | **client value kept** (prefilled by the picker, adjustable) | client value kept | client value kept (server does not overwrite preparers) |

Implementation: `_resolve_material_lines(..., overwrite: bool)` — `overwrite=True` for field actors, `overwrite=False` for preparers (validation-only pass: material must be active, which `_validate_lines` already does at 413-421). Same split applies to the **existing** `_resolve_service_lines`: today it unconditionally overwrites — for preparers this would destroy deliberate adjustments. Change its behaviour to skip overwrite when the actor is a preparer (keep the hostile-input field test green by keeping overwrite for field actors — `test_t13:292` uses `mobile_headers` = field context).

> **Decision embedded:** preparer adjustments are the product model ("she should be able to make adjustment" — design review). The T13 service test remains valid because it exercises the field path.

## 3.4 Free-text service lines (Q03)

In `_resolve_service_lines` (367-407): when `line.service_id is None` **and** the actor is `field_visitor` → 422 `fields[i].service_id` "Choose a service from the Service Master." (produced by `_guard_field_payload` before resolution). Preparer free-text lines pass through unchanged (existing behaviour, now explicitly covered by a test).

## 3.5 Context link validation (Step 5)

```python
def _validate_quotation_context(db, attachment_ids, ticket_id, quotation_id=None) -> list[Attachment]:
    seen = set(); rows = []
    for aid in attachment_ids:
        att = db.get(Attachment, aid)
        if att is None or att.ticket_id != ticket_id:
            raise validation_error(... field attachment_ids,
                message="Upload the context file to this ticket first.")
        if att.kind != AttachmentKind.QUOTATION_NOTE:
            raise validation_error(... "Only quotation context files can be linked.")
        if att.quotation_id is not None and att.quotation_id != quotation_id:
            raise validation_error(... "This file is already linked to another quotation.")
        if aid in seen: raise validation_error(... "duplicate file.")
        seen.add(aid); rows.append(att)
    return rows   # len <= 5 enforced by schema max_length=5
```

- Called from `create_quotation` (after `_validate_lines`) and `update_quotation` (when `"attachment_ids" in fields`).
- Set `att.quotation_id = row.id` for each linked row inside the same transaction (create) / swap (update: previously-linked rows not in the new set get `quotation_id = None`).
- Pattern source: `_validate_document_attachment` (2105-2113).

## 3.6 Role-aware serialization (Q04, D-CQW-03)

```python
def serialize_quotation(row, db=None, *, roles: set[str] | None = None) -> dict: ...
def serialize_quotation_line(row, *, mask_money: bool = False) -> dict: ...

MONEY_LINE_KEYS = ("rate_paise", "discount_paise", "gst_rate_bp", "line_total_paise", "tax_paise")
MONEY_HEADER_KEYS = ("subtotal_paise", "discount_paise", "taxable_paise", "cgst_paise",
                     "sgst_paise", "igst_paise", "tax_paise", "total_paise", "contingency_paise")

mask_money = roles is not None and not (roles & QUOTATION_MONEY_READ_ROLES) \
             and row.status in PRE_APPROVAL_STATUSES
# PRE_APPROVAL_STATUSES = {"draft","pending_approval","commercial_approved","inventory_verified"}
```

- Every quotation route passes `roles=actor_roles(db, actor)` (routes already resolve `actor` via `require_actor`; today they call `serialize_quotation(row, db)` with no roles — update all 10 call sites listed at `api/v1/commercial.py:247,269,295,333,364,402,426,452,478,626` plus register/summary paths).
- `serialize_quotation` also emits `description` and `attachments` (metadata via a small helper that queries `Attachment.quotation_id == row.id`, ordered by `created_at`, ≤5).
- **Masking applies only to `field_visitor`-class callers**; web roles always see money regardless of status (they need it for adjustment/approval).

## 3.7 Create/update flow (final order)

```
create_quotation:
  _guard_contingency(...)                  # existing (695)
  _guard_field_payload(payload, roles)     # NEW — field lock + header guards (3.2)
  lines = _resolve_service_lines(...)      # existing, now overwrite=field? (3.3 note)
  lines = _resolve_material_lines(...)     # NEW (3.3)
  _validate_lines(...)                     # existing (410) — keeps discount<=gross check
  _validate_quotation_context(...)         # NEW (3.5)
  ... GSTIN/pos/totals/rows (existing) ...
  link attachments, audit.record(after + description/attachment count), commit

update_quotation:
  QUOTE_NOT_DRAFT guard (existing 766-771)
  _guard_field_payload(payload, roles, fields_set)   # NEW
  _guard_contingency (existing, explicit=True)
  customer_gstin / valid_until / terms application — now gated by _guard_field_payload
  context link swap (when attachment_ids explicit)
  line resolution + validation + totals (existing order, with NEW resolver)
  audit + commit
```

---

# 4. Route changes (`app/api/v1/...`)

| Route | Change |
|---|---|
| `POST /v1/quotations` (commercial.py:226) | no gate change (`require_actor` + `_ensure_update` stay); pass `actor_roles` (already, line 244) → service does the lock; serializer gets `roles` |
| `PATCH /v1/quotations/{id}` (272) | same as above (roles already passed, line 292) |
| All quotation GET/decision routes (252, 300, 338, 369, 407, 431, 457, 604, 631, 658, 689, 1077, 1104) | pass `roles` into `serialize_quotation` for masking; **no gate changes** |
| `GET /v1/commercial/register` (744) + `/summary` (791) | register serializer masks `total/tax/contingency/po_value/mismatch` for field callers (Android list uses this via `quotationsForTicket`) |
| `POST /v1/tickets/{id}/attachments` (tickets.py:371) | add `AttachmentKind.QUOTATION_NOTE` to `TICKET_ATTACHMENT_KINDS` (54-58). **No new route** → no new matrix operations. Upload rules (idempotency, 10 MiB, dedupe, `_ensure_update` scope) unchanged |
| `GET /v1/attachments/{id}` / `/{id}/content` (submissions.py:362/376) | **no route change** — only `_ensure_attachment_access` (97-135) gains a branch (§5) |
| `POST /v1/quotations/{id}/verify-stock` (338) | **no change here** — missing record scope recorded as BUG-Q06 finding (§7) |

---

# 5. Access rules (complete matrix)

| Asset | Actor | Rule |
|---|---|---|
| Upload `kind=quotation_note` to ticket | `field_visitor` (ticket visitor) | ✅ existing `_ensure_update` ticket scope |
| Upload same | unrelated field user | ❌ 403 (existing ticket scope) |
| Read **unlinked** context file (view-before-submit) | uploader / ticket visitor | ✅ via existing `_ensure_attachment_access` ticket branch (129-132) |
| Read **linked** context file (`quotation_id` set) | `reporting_manager`, `system_admin`, `accounts` | ✅ **new branch**: `if attachment.quotation_id is not None: return roles & QUOTATION_CONTEXT_READ_ROLES or 403` — placed **before** the ticket branch so linked files are web-only (D-CQW-04) |
| Read linked context file | `field_visitor`, `inventory_user`, `master_data_admin`, `website_admin` | ❌ 403 (they are not in `QUOTATION_CONTEXT_READ_ROLES`; `inventory_user`/`master_data_admin` excluded per D-CQW-04 "Priya and web application users" — revisit if product wants approver-wide access) |
| Quotation detail money | `field_visitor`, pre-approval status | ❌ `null` (serializer, §3.6) |
| Quotation detail money | `field_visitor`, readymade status | ✅ |
| Quotation detail money | any web role | ✅ always |
| Context metadata in `QuotationOut` | any caller who can view the quotation | ✅ metadata (id/filename/mime/size/created) — bytes still gated by §access above |
| Description in `QuotationOut` | any caller who can view the quotation | ✅ (it is on the quotation itself; **not** rendered on Android post-submit per D-CQW-04 — client-side choice, server returns it) |

> Note the deliberate split: **metadata travels with the quotation; bytes are separately authorised.** This lets the dashboard render a file list without a second fetch while Android simply ignores the field.

---

# 6. .docx ingestion (Step 5, D-CQW-06)

## 6.1 Allow-lists

| File | Edit |
|---|---|
| `app/services/submissions.py:21-26` `ALLOWED_UPLOADS` | + `"application/vnd.openxmlformats-officedocument.wordprocessingml.document"`; extension map (line ~305) + `.docx` |
| `app/security/evidence.py:22-27` `IMAGE_FORMATS`/`ALLOWED_MIMES` | + the docx MIME (keep `ALLOWED_MIMES = set(IMAGE_FORMATS) \| {"application/pdf", DOCX_MIME}`) |

## 6.2 Container validation (new helper, e.g. `app/security/docx.py`)

Run in `EvidencePipeline.process` (`evidence.py:215-221` branch) before malware scan:

1. Magic: `PK\x03\x04` zip header.
2. Open with `zipfile`; reject if > 100 entries or total uncompressed > 20× file size (zip-bomb bound) or any entry name contains `..`/absolute path (zip-slip).
3. Reject macro payloads: any entry matching `vbaProject.bin`, `vbaData.xml`, `word/vbaData.xml`, or `*.bin` under `word/`.
4. Require `[Content_Types].xml` and `word/document.xml`.
5. Sanitise filename (existing 275-284 logic already bounds ≤255).

## 6.3 Disarm

- Images/PDF: existing `BasicDisarmer.disarm` (`evidence.py:124-129`) untouched.
- docx: validation + macro rejection + malware scan only. **Full content disarm = follow-up** (open item, `29_AV_CDR_Pipeline`), recorded in `01_HLD` §12.

## 6.4 Size/dedupe/idempotency

Unchanged: `read_upload_limited(file, settings.ocr_max_bytes)` (10 MiB, 413), sha256 dedupe within scope → 200, idempotency scope `"tickets.attachments"` keyed `{ticket_id, kind, sha256}`.

---

# 7. Findings recorded (not fixed here)

| Finding | Evidence | Tracked as |
|---|---|---|
| `POST /v1/quotations/{id}/verify-stock` has **no record scope** (no `_ensure_view`/`_ensure_update`) — any `inventory_user` can verify any quotation | `api/v1/commercial.py:338-366`, docstring 346-352 admits "role-gated only" | BUG-Q06 backlog |
| PDF BFF proxy gated `APPROVER_ROLES` vs page gate `COMMERCIAL_ROLES` (accounts sees Download-PDF → 403; `master_data_admin` inverse) | `app/api/commercial/quotations/[id]/pdf/route.ts:24` vs `page.tsx:253` | fixed in 04 §6 (in scope — same workflow surface) |
| CLAUDE.md AUD-02 "proxies omit actor forwarding" is stale | all 7 proxies pass `session.phone` (`infrastructure/api.ts:323-352`) | doc correction, `00_Index` §3.3 |

---

# 8. Test plan (`backend/tests/`)

## 8.1 Invert / extend existing

| Test | Action |
|---|---|
| `test_t13_service_catalogue.py:443` `test_free_text_service_lines_stay_valid_for_field_users` | **INVERT**: field user + free-text line → **422** with `lines[0].service_id`. Rename to `test_field_user_cannot_submit_free_text_service_line`. |
| NEW `test_preparer_free_text_service_line_allowed` | same payload as `mobile_headers` → `headers` (reporting_manager) → **201**, values kept. (R6 mitigation — keeps preparer path covered.) |
| `test_t13_service_catalogue.py:292` hostile service-line test | keep green (field path still overwrites) — verify `overwrite` split doesn't regress it |
| `test_mw06_commercial_fields.py` / contingency tests | keep green (guard untouched) |

## 8.2 New suites (suggest file `test_cq01_pricing_lock.py`)

| # | Case | Expect |
|---|---|---|
| 1 | field + part line with hostile `rate_paise=1, gst=0, hsn="0000"` | 201; stored line = master values (`unit_price_minor`, material `hsn_sac`, `gst_rate_bp or 0`, `unit`); totals from master |
| 2 | field + part line, **no** money fields (all `None`) | 201 (the new legal field payload) |
| 3 | field + money field present | **422** `fields[i].rate_paise` etc. with the "quantity only" message |
| 4 | field + `terms` / `customer_gstin` explicit | **403** FORBIDDEN (preparer-only) |
| 5 | field + `valid_until` | **201** (D-CQW-01) |
| 6 | preparer + part line with adjusted rate/discount | 201, **client values kept** (adjustment path) |
| 7 | preparer free-text service line | 201 (8.1 companion) |
| 8 | field + material with NULL `hsn_sac`/`gst_rate_bp` | 201; `hsn_sac None`, `gst_rate_bp 0` (D-CQW-02) |
| 9 | field + inactive material | 422 `lines[i].material_id` (existing rule preserved) |
| 10 | update path: same matrix on PATCH | mirrors 1–7 |

## 8.3 Masking suite (`test_cq04_masking.py`)

| Case | Expect |
|---|---|
| field caller, GET detail, `status=draft` | all money keys `None`; `quantity`/`description` present |
| field caller, `status=issued` (seed via lifecycle helpers) | money returned |
| web caller (reporting_manager), `status=draft` | money returned |
| field caller, `GET /v1/commercial/register?ticket_id=` | `total_paise`/`tax_paise`/`mismatch_paise` `None` pre-approval, present post |
| `accounts` caller | money always |

## 8.4 Context suite (`test_cq05_context.py`)

| Case | Expect |
|---|---|
| upload `kind=quotation_note` as ticket visitor | 201/200 (dedupe) |
| field user links ≤5 files at create | 201; `QuotationOut.description` + `attachments[]` metadata present |
| 6th attachment id | 422 (schema `max_length=5`) |
| attachment from another ticket | 422 "Upload the context file to this ticket first." |
| wrong kind (`completion_evidence`) | 422 |
| same id twice / already linked elsewhere | 422 |
| field user GETs content **after** link | **403** |
| reporting_manager/accounts GETs content after link | 200, `private, no-store`, `nosniff` |
| field user GETs content **before** link | 200 (view-before-submit) |
| `inventory_user`/`master_data_admin` GETs linked content | 403 (per §5) |
| PATCH update swaps `attachment_ids` | old `quotation_id` cleared, new set linked (draft only) |
| non-draft PATCH with `attachment_ids` | 409 `QUOTE_NOT_DRAFT` (existing guard) |

## 8.5 docx suite (`test_cq05_docx.py`)

valid `.docx` accepted (201) · `.doc` rejected (415) · macro-bearing docx rejected (415/422) · zip-slip entry name rejected · zip-bomb (uncompressed ratio) rejected · >10 MiB rejected (413) · empty rejected · image/pdf paths still green.

## 8.6 Regression

Full `pytest -q` from `backend/` (baseline 410 tests at last record — re-run, don't trust stale counts). Root checks after contract changes:

```
python3 scripts/check_openapi_contract.py --strict
python3 scripts/check_api_contract_registry.py
python3 scripts/check_architecture_boundaries.py --strict-modules
python3 scripts/check_contract_parity.py
python3 scripts/check_route_authorization_matrix.py
python3 scripts/generate_service_openapi.py --check
```

---

# 9. Contract & registry checklist (Phase 1 exit)

- [ ] `docs/openapi.json` regenerated (`check_openapi_contract.py --update`), `--strict` green
- [ ] `contracts/openapi/com.yaml` unfrozen (D-CQW-07) and regenerated (`generate_service_openapi.py --write`), `--check` green
- [ ] `architecture/api_contract_registry.json` COM entry (478-543): schema deltas recorded; **no new operations expected** — confirm upload reuses the ticket route
- [ ] `architecture/route_authorization_matrix.json` quotation rows (1132-1261): scope notes updated for payload lock + masking; ticket-attachments row notes `quotation_note`
- [ ] Event registry checked — `quotation.issued`/`quotation.approved` payloads unchanged
- [ ] `architecture/boundaries.json` — no new module edges expected (`services.commercial → api_schemas.commercial` already allowed, 249-255)
- [ ] `docs/openapi.json` doc-count script run (`update_doc_counts.py --write`) if counts drift
