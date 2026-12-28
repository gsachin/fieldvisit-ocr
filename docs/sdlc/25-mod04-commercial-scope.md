> **Lens:** PO (scope/value) · TPO (acceptance) · Architect + Finance (GST/HLD) · **Inputs:** `modules/MOD-04-commercial.md` (TRD-11…20), stories US-005…US-010, `15-r1.2-backlog.md` R12-05…10, `architecture/decision_log.json` D-03/D-05/D-06/D-08, `13-m0-decision-pack.md` (OQ-08), `23-defect-register.md` #13 · **Engagement:** Brownfield · **Status:** SLICES A+B+C IMPLEMENTED + TESTED — EXTERNAL GATES PENDING (see §9–§11) · **Date:** 2026-12-06

# MOD-04 — Full Commercial Module Scope

## 1. Decisions on record, and evidence still outstanding

| ID | State | What it settles | Still outstanding before production use |
|---|---|---|---|
| D-03 (signed, condition) | GST quotation + PO templates, finance sign-off | Template *direction*: GST-compliant PDF (Appendix J legacy “Service Tax” sample is not for production), totals reconcile, PO needs number/PAN/GSTIN | **No approved GST template, seller GSTIN/legal details, terms, or signatory block exists in the repo.** Finance GST/rounding sign-off evidence outstanding |
| D-05 (signed, condition) | Part master/price/barcode source | Item master is the price/HSN/GST source of truth | ≥95% extract (part number, GST, HSN, price), 20-label barcode test, opening-stock reconciliation — all data-side, none in repo |
| D-06 / ADR-014 (signed) | Catalogue funded; **billing out of committed scope** | MOD-04 stops at quotation → PO → release; no invoice/payment/GL fields in COM | — (settled) |
| D-08 (signed, condition) | Email primary; WhatsApp optional + opt-in only | Quotation delivery channel policy for US-006 | PD-11 provider/DPA (shared with D-04 Phase 1); no email field on `Centre`, no email provider in code |
| OQ-08 (OPEN, due 2026-12-11) | System of record | Recommended Option A: Anita COM/INV operational SoR, finance owns tax rates, external owns GL | **Unsigned.** Wording in contracts must not present Option A as decided until PO+Finance sign `13-m0-decision-pack.md` |

Events `quotation.issued/approved`, `po.received`, `parts.released` remain **blocked-family** (D-03) in `event_contract_registry.json`; this scope does not unblock emission by itself.

## 2. Current state — the minimal #13 gate (evidence, 2026-12-06)

Baseline: `backend/tests/test_inventory.py` **8 passed**, incl. `test_chargeable_part_requires_commercial_release`.

| Area | Today |
|---|---|
| Gate | `commercial_releases` (migration `0004`): approver records free-text `quotation_ref`/`po_ref` + client-supplied amounts on a ticket; any approved row unlocks **all** chargeable (`unit_price_minor > 0`) materials on that ticket (`services/inventory.py:183-195`). Endpoint `POST /v1/tickets/{id}/commercial-release`, idempotent, audited |
| Masters | `Material` has price only — **no HSN/SAC, GST rate, part number or barcode**. `ServiceType` has neither SAC nor price. `Centre` has **no GSTIN/PAN**; `Address.state` exists but is free text and **not mandatory** (`mandatory_centre_fields` requires district/pin, not state) |
| GST/PDF/money | No GST calculator, no amount-in-words, no PDF library anywhere in the backend (service-report PDF is likewise still unbuilt). No seller (Anita) GSTIN/state config |
| Approvals | `approval_rules` exists (one `approver_role`, JSON condition, priority) but **nothing seeds it**, there is no admin CRUD, no thresholds, no sequence/delegation, and no `approval_decisions` table. Defaults fall back to `reporting_manager` |
| Roles | No commercial/finance role: `field_visitor, reporting_manager, master_data_admin, inventory_user, website_admin, system_admin` |
| Clients | No quotation UI anywhere: dashboard `features/commercial/` is a placeholder README; Android has zero quotation code. No dashboard/Android caller uses the minimal-gate endpoint (tests only) |
| Contracts | COM registry: 1 implemented operation (the minimal gate), 6 planned surfaces; freeze condition = D-03 GST/template sign-off |

Weaknesses the full module must close (all verified in code): refs are unvalidated free text; amounts are client-supplied and never reconciled to lines or material price; one release unlocks every chargeable part on the ticket regardless of coverage; no expiry, versioning, per-line release record, or exception path; a second release is a hard `409 COMMERCIAL_RELEASE_EXISTS` with no supersede. The `commercial` service also carries 3 of the 4 standing backend boundary violations (`→ app.api.errors`, `→ app.api_schemas.commercial`, `→ app.services.audit`) — the implementation must not grow that baseline silently.

## 3. Target scope (US-005…010, TRD-11…20)

Backlog sizing on record: EP-02 ≈ 20d (R12-05 8d, R12-06 4d, R12-07 3d, R12-08 5d), EP-03 ≈ 10d (R12-09 4d, R12-10 6d) — **≈30d total**, sequenced below by buildable slice, not by story order.

### Slice A — Money path (US-005 + US-009 + US-010-lite) · TRD-11/12/14/16
1. **Master-data prerequisites (code side only):** `materials` + `hsn_sac`, `gst_rate_bp`, `part_number`, `barcode` (nullable; D-05 extract fills values); service-line SAC/rate captured **on the quotation line itself** (no service price master exists — engineers quote services ad hoc, snapshot the values); `centres` + `gstin`, `pan` (format-validated, masked in responses/logs per §5); seller GSTIN + seller state + legal name as **config** (managed secrets/env, never hardcoded).
2. **Pure GST calculator** (`app/services/gst.py` or `app/finance/`): integer paise only, `gst_rate_bp` basis points, deterministic algorithm in §4, unit/golden tests. No floats (current `MaterialTxnCreate.quantity: float` is inventory, not money — money paths must not copy it).
3. **Quotations:** `quotations` + `quotation_lines`, status machine Draft → Issued → Accepted/Rejected/Expired (server-enforced, invalid → 409 with current state), Draft-only edits, amendments = new version, FY numbering via a **counter table** (`QTN-YYYY-####`, unique constraint + transaction retry — portable across SQLite tests and PostgreSQL, unlike a PG-only SEQUENCE; SR-number precedent uses random suffixes, which does not meet TRD-11). Issue recomputes totals server-side; client-sent totals are never trusted.
4. **Customer PO:** `purchase_orders` + `po_lines`; PO number mandatory + unique per customer (GSTIN/centre scope), PAN/GSTIN format + state validation, document image via existing attachment/storage flow, total-vs-quote tolerance check → `PO_MISMATCH` without an approved exception, expired quote → `QUOTE_EXPIRED`. Capture only against Issued/Accepted quotations.
5. **Release (replaces reliance on the minimal gate):** `parts_releases` idempotent by `(quotation_id, po_id, line_no)`; requires Accepted quote + Approved PO (or warranty/AMC exception with reason+approver, audited). The inventory guard in `create_ticket_material` upgrades from “any approved free-text release” to “release covering this material on this ticket”, reusing `_on_hand()` for availability read-back. **Transition:** legacy `commercial_releases` rows keep unlocking their ticket until superseded by a real release (grandfather by row existence), so in-flight pilot tickets don’t break mid-slice; the legacy POST is deprecated once PO approval is live and removed after pilot reset. Events stay internal (audit + ticket events) until D-03 conditions are evidenced — no blocked-family emission.
6. **Clients (Slice A minimum):** Android quotation create/issue + PO capture screens (online-only in this slice — offline quote creation is §7 deferred); dashboard gets nothing yet (Slice B register).

### Slice B — PDF + register (US-006 + US-007) · TRD-13/17
1. **PDF generation:** new `integrations/pdf/` adapter (library choice §7 — `reportlab` recommended for programmatic layout; template as a **versioned file** stamped into metadata, fields per Appendix J as superseded by the D-03 approved template when finance signs it). Amount-in-words utility (Indian system) with golden tests. Store via existing storage adapter (content-addressed key + SHA-256, mirroring IA-14 patterns); `pdf_pending` state so issue never fails on PDF (TRD-19 degradation).
2. **Download:** signed URL where the adapter supports it (S3); local adapter currently raises `NotImplementedError` for signed URLs — Slice B must either add an authorized **streaming** endpoint for local/dev or accept S3-only PDF download in deployed envs (decision §7).
3. **Delivery log:** `commercial_delivery_events` (quotation_id, channel, recipient_masked, sender, provider_message_id, status, attempts, sent_at). Interim delivery = **signed link issued to the engineer/dashboard for sharing**, recorded as a delivery event; email send joins when PD-11 lands (same provider decision as D-04 Phase 1; `Centre` gains an email field only if that decision includes email capture — §7). Failed/missing delivery never invalidates the quotation.
4. **Register:** `GET /v1/commercial/register` with TRD-17 filters + cursor pagination + quote→PO conversion fields, role-scoped (field visitor sees own scope only); dashboard `features/commercial` page wired to it. Dashboard build verification needs `node_modules`/CI (unverified in this clone to date).

### Slice C — Approvals + release hardening (US-008 + US-010 full) · TRD-15/16/20
1. **Configurable approvals:** extend `approval_rules` (scope, threshold_type/value in paise/bp, sequence) + new `approval_decisions` (append-only) + time-boxed `approval_delegations`; admin CRUD endpoints (no deploy to change thresholds, audited, applies to new requests only); self-approval blocked; quote above discount/value threshold cannot Issue until sequence completes. **Regression constraint:** existing ticket/material approval evaluation (`requires_approval`, `required_approver_roles`) must keep behaving identically for pre-existing rule shapes.
2. **Release hardening:** per-line release records linked to the actual `InventoryTransaction` rows created through the existing propose/approve flow; insufficient stock surfaces as `RELEASE_BLOCKED` with the INV reason (no silent partial release); compensating reversal records, never deletes; exception releases audited with reason/approver.
3. **Events:** emit `quotation.issued/approved`, `po.received`, `parts.released` via a transactional outbox **only after** D-03 freeze conditions are evidenced; until then the internal records above are the system of record. Contract changes remain additive `/v1` with registry/snapshot/consumer updates.

## 4. GST algorithm (proposed — finance sign-off required, D-03)

- Line gross (paise) = `round_half_up(quantity × rate_paise) − discount_paise`, quantity `Numeric(12,3)` via `Decimal`, never float.
- Taxable base grouped by `gst_rate_bp`; group tax = `round_half_up(base × bp / 10000)`.
- Place of supply: customer GSTIN state code (`GSTIN[:2]`, 15-char validated) vs seller state (config) → inter-state = IGST (group tax); intra-state = CGST `tax // 2`, SGST = `tax − CGST` (remainder to SGST, deterministic).
- **Correction (Slice A implementation):** for a registered customer the GSTIN state *is* the place of supply, so GSTIN-state ≠ centre-address-state is the normal inter-state case (US-005), not `PLACE_OF_SUPPLY_MISMATCH`. The centre address state is only the fallback POS for unregistered customers; `PLACE_OF_SUPPLY_MISMATCH` fires when no POS can be determined at all. `Address.state` free text is mapped through a maintained state-name→code table (36 codes); unmapped/missing centre state blocks **issue** (Draft allowed) only in the no-GSTIN path.
- HSN/SAC mandatory on every taxable line at issue (`HSN_REQUIRED`); zero-rated lines carry `bp=0`.
- **Unregistered customer (no GSTIN):** TRD/B.4 imply Draft-only, which would block B2C quotes entirely. Proposed rule for finance to confirm: issue allowed with place of supply = centre state, GSTIN printed as absent, split by seller-vs-centre state (below). Do not implement either reading until finance answers (§7).

## 5. Data model (proposed migrations 0007+)

`quotations`, `quotation_lines`, `purchase_orders`, `po_lines`, `parts_releases`, `commercial_delivery_events`, `approval_decisions`, `approval_delegations`, quotation-number counter; alterations: `materials` (+`hsn_sac`, `gst_rate_bp`, `part_number`, `barcode`), `centres` (+`gstin`, `pan`, optional `email` only if §7 decides). PAN/GSTIN are stored operationally but **masked in API responses by role and never written to logs**; audit `after` payloads for PO/centre-gstin changes record presence/format-validity, not full PAN (full GSTIN is business-public on invoices; PAN is not).

API surface per TRD B.2 (`/v1/quotations…`, `/v1/purchase-orders…`, `/v1/releases`, `/v1/commercial/register`, approval-rule/decision endpoints from US-008) with the TRD-20 error catalogue and `Idempotency-Key` on every write using the existing idempotency primitive (claim-first pattern from the #7 hardening).

## 6. Acceptance mapping

| Condition | Evidence required |
|---|---|
| D-03: totals reconcile; PO impossible without number/PAN/GSTIN | GST golden tests (intra/inter, discount, rounding, zero-rated, missing GSTIN/HSN, state mismatch) + PO validation matrix + finance-reviewed sample PDF |
| US-005/UAT-23 | Issue from ticket at site; server totals; Draft-only edit; amendment new version; idempotent issue replay |
| US-009/UAT-24 | PO capture vs Issued quote; duplicate/mismatch/expired paths; image stored |
| US-010/UAT-24 | No-PO release blocked; approved PO release creates exactly one movement path per line; warranty exception audited; replay no-op |
| D-05 (data side) | ≥95% item extract with HSN/GST/price — **external to this codebase**, gate for production data, not for Slice A code with synthetic masters |

## 7. Open decisions (owner · needed by)

| # | Decision | Owner | Needed by |
|---|---|---|---|
| 1 | GST rounding rule (§4) + unregistered-customer treatment | Finance (D-03) | Slice A issue path |
| 2 | Approved PDF template, seller GSTIN/legal name/signatory, terms | Finance/service head (D-03) | Slice B |
| 3 | State-name→code mapping ownership; backfill `Address.state` for pilot centres (state is not mandatory today) | Service ops | Slice A |
| 4 | New commercial/finance role(s) vs reusing `reporting_manager`/`system_admin` (+ enum migration) | PO/security | Slice A/C |
| 5 | PAN confidentiality treatment (§5) | Security/DPO | Slice A |
| 6 | PDF library (reportlab proposed) + local signed-URL streaming fallback | Architect | Slice B |
| 7 | Email capture on `Centre` + PD-11 provider (shared with D-04 Phase 1) | IT/legal (PD-11) | Slice B send |
| 8 | Offline quotation creation deferral (online-only Slice A) | PO/Android | Slice A |
| 9 | OQ-08 signature (SoR wording in contracts) | PO+Finance, due 2026-12-11 | Slice C contracts |
| 10 | Effective-dated tax-rate master vs line snapshot only (proposal: line snapshot of `gst_rate_bp`, masters maintain current rates) | Finance | Slice A |

## 8. Out of scope

Invoicing/payments/GL/e-invoice/GSP (ADR-014/D-06) · catalogue publication (D-06, RPT-owned) · multi-currency (INR only) · customer portal/self-serve PO upload · WhatsApp quotation send (D-08 later) · finance/ERP connector (MOD-07, OQ-08-gated) · external GST-rate fetching · redline amendment UI (versions suffice for R1.2).

## 9. Risks

- **GST correctness is the top risk** — wrong split/rounding is a compliance defect, not a UI bug. Mitigate: pure calculator, golden tests, finance sign-off before Slice A issue path is pilot-enabled (template/rounding, §7.1–2).
- **Centre master data quality:** free-text, non-mandatory `state` and absent GSTIN mean place-of-supply will fail or misroute for real centres until backfilled (§7.3). Never silently default the state.
- **PAN/GSTIN leakage:** new sensitive fields entering logs/audit/PII scans — masking rules (§5) are acceptance criteria, not polish.
- **Transition breakage:** swapping the inventory guard mid-pilot can strand tickets with legacy releases — grandfather rule (§3 Slice A.5) is mandatory.
- **Approval-rule replacement regression:** ticket/material approvals share `approval_rules` today; Slice C must prove old shapes unchanged.
- **Boundary debt:** new COM services must not replicate `commercial.py`’s 3 standing violations; either accept primitive parameters (no `api_schemas` import) or explicitly baseline with justification in the same change.

## 9. Slice A implementation record — 2026-12-06

Implemented: Slice A §3 items 1–6 (backend) — `app/finance/gst.py` (pure calculator: rate-group half-up rounding, largest-remainder line allocation, GSTIN format/state + PAN validation, state-name→code map, PAN masking); migration `0007` (`quotations`, `quotation_lines`, `purchase_orders`, `purchase_order_lines` incl. `discount_paise`, `parts_releases`, `quotation_number_counters`; `materials` +HSN/GST/part/barcode; `centres` +GSTIN/PAN); quotation lifecycle (create/Draft-edit/issue with FY numbering under counter-row lock/accept/reject/amend/lazy-expiry) with the §4 algorithm as corrected above; PO capture (per-centre number uniqueness, PAN/GSTIN validation, document attachment on the ticket) and approval with mismatch-exception + creator≠approver separation; per-line parts releases (cumulative quoted-qty enforcement, on-hand read-back, warranty/AMC exception path) wired into the inventory guard with the legacy free-text gate grandfathered; additive OpenAPI (69 operations, COM registry + table-ownership manifests updated); Android DTOs/Retrofit/repository wrappers + contract test.

Recorded deviations (deliberate, with reasons):
- **GSTIN checksum not enforced** (superseded 2026-12-29: manual QA requested full GSTIN/PAN/PIN validation; `app/finance/gst.py` now enforces the GSTN mod-36 checksum, PAN holder-type structure and specific field messages across backend, dashboard and Android).
- **PO mismatch is enforced at approval, not capture** — the PO is stored Draft with `mismatch_paise` exposed; approval without an exception reason is refused (`PO_MISMATCH`). Capture-time rejection would lose the auditable record US-009 wants.
- **PO document reuses existing attachment kinds** (`other`) — no new `AttachmentKind`/enum-constraint migration in this slice.
- **Insufficient stock** returns `409 RELEASE_BLOCKED` with no release row (Slice C adds blocked-release records/compensation).
- **Android screens deferred to Slice B** (with the register/list surface); DTOs + API + repository landed and compile/test-verified now.

**Verification 2026-12-06:** backend **230 passed** (221 prior + 9 new in `tests/test_commercial_quotations.py`: calculator intra/inter/allocation, intra issue+numbering+edit guards, inter-state IGST, GSTIN/HSN/POS guards, PO mismatch/duplicate/SoD, release gating + idempotent replay, stock-blocked + exception path, centre tax-id masking, amend-versioning); migration chain exercised by `test_cli` in-suite; `scripts/tests` **131 passed**; OpenAPI strict PASS 0/0 after snapshot+registry regeneration; table-ownership/API/event registries, consumer contracts, parity PASS; Android `:app:testDebugUnitTest` BUILD SUCCESSFUL; dashboard boundary PASS; backend boundary unchanged at the same 4 pre-existing violations (no new edges — GST code lives in `app/finance`, outside the service graph).

**Still open:** finance sign-off on rounding + unregistered-customer rule and the approved PDF template/seller identity (D-03), D-05 item-master extract, OQ-08 signature (due 2026-12-11), PD-11 email provider, Slices B (PDF/register/delivery) and C (configurable approvals, release records/compensation, event emission).

## 10. Slice B implementation record — 2026-12-06

Implemented: Slice B §3 items 1–4.

| Area | Change |
|---|---|
| PDF renderer | `integrations/pdf/quotation.py` (reportlab; added to requirements): versioned template `quotation-v1-2026-12-06` stamped in PDF metadata, footer and `quotations.pdf_template_version`; Appendix-J field layout (seller GSTIN/address from config, buyer, meta, HSN lines, CGST/SGST-or-IGST summary, Indian-system amount-in-words via `finance/amount_words.py`, signatory block). Finance-approved template later = layout swap + version bump; issued PDFs keep their stamped version |
| Generation lifecycle | Migration `0008` (`pdf_status/storage_key/sha256/template_version/error_code/generated_at` + register indexes + `commercial_delivery_events`). Issue attempts generation best-effort (`try_generate_quotation_pdf`): failure leaves the quote Issued with `pdf_status=pending` + error code, never fails issue; `POST /quotations/{id}/pdf` (strict, `force` regen) → `502 PDF_FAILED` on failure. Storage via existing content-addressed adapter |
| Download | `GET /quotations/{id}/pdf`: view-scoped; 307 redirect to the adapter signed URL (S3) or streamed bytes (local adapter, whose signed URLs are unsupported) with attachment filename; `409 PDF_NOT_READY` until ready |
| Delivery log | `commercial_delivery_events` (append-only, recipient masked). `POST /quotations/{id}/send`: interim **signed link** (event + URL + expiry returned); `channel:"email"` → `409 DELIVERY_PROVIDER_PENDING` until PD-11 lands. `GET /quotations/{id}/deliveries` lists sends newest-first; resend = new row |
| Register | `GET /v1/commercial/register`: ticket-scoped filters (centre/engineer/CRM/status/PO-status/date/value), cursor pagination reusing `services/pagination`, latest-PO conversion fields (`po_number/status/value`, `mismatch_paise`), role-scoped visibility mirroring the ticket list (service = all, approver = own+team+managed, visitor = own). Dashboard: `/commercial` register page (status + PO-status filter chips, next-page cursor) + nav entry; page follows the existing baselined app→infrastructure pattern (2 baseline edges added, documented debt) |

**Verification 2026-12-06:** backend **235 passed** (230 prior + 5 new in `tests/test_commercial_slice_b.py`: amount-words golden cases, issue-time PDF + streamed download + cross-user 403, renderer-failure pending→regenerate recovery, signed-link send/log/resend + email-pending, register filters/scope/cursor pagination); `scripts/tests` **131 passed**; OpenAPI strict PASS 0/0 after regeneration (74 operations, COM registry + table-ownership updated: `commercial_delivery_events` owned by COM); event registry + consumer contracts + parity PASS; backend boundary back to the same 4 pre-existing violations (one new *allowed* edge `commercial→pagination` for the shared cursor helper); dashboard boundary PASS (37 baseline incl. the 2 new page edges above); **dashboard production build PASS** (`npm ci && npm run build`, `/commercial` route compiled — first verified dashboard build in this clone), vitest 9 passed, lint clean.

**Still open:** D-03 approved template + finance rounding/unregistered-customer sign-off (template swap is versioned), PD-11 email/send provider (email channel + receipts), OQ-08 signature, Slice C (configurable approvals US-008, blocked/compensation release records, blocked-family event emission).

## 11. Slice C implementation record — 2026-12-06

Implemented: Slice C §3 items 1–3.

| Area | Change |
|---|---|
| Configurable approvals (US-008/TRD-15) | `approval_rules` extended (`scope`, `threshold_type/value`, `sequence`; migration `0009`, legacy ticket rules backfilled `scope=ticket` and legacy evaluation explicitly ignores non-ticket scopes — caught by test, see below). Admin CRUD (`POST/PATCH /v1/approval-rules`, master-data/system-admin only for user tokens, audited, applies to new submissions). `approval_decisions` append-only pending rows created per submission **batch** with role snapshotted; `POST /v1/approval-decisions/{id}/decision` enforces sequence order (same-sequence = parallel step), role-or-delegation eligibility, and creator self-approval block. Quotation issue with matched rules → `pending_approval` (no number yet); final approval assigns the FY number + `quotation.issued` audit/event; rejection returns the quote to Draft and re-issue opens a new batch. PO approval follows the same chain (`pending_approval` → approved by final decider). No matched rules → Slice A direct paths unchanged |
| Delegation | `approval_delegations` (role-scoped, time-boxed): delegator must hold the role; delegate decisions record `decided_by` + `on_behalf_of` delegator; create/list endpoints |
| Release hardening | Insufficient stock now persists `blocked` release rows with reasons before the `409 RELEASE_BLOCKED` (atomic refusal, no approved rows); consumptions (`used/damaged/replaced`/decrease adjustments) link to their covering release via `inventory_transactions.parts_release_id`; `POST /v1/releases/{id}/reverse` writes a compensating `reversed` row (originals immutable, double-reversal refused) and the guard + cumulative checks are net-of-reversals, so reversed quantity can be re-released |
| Events | `commercial_outbox_events` written transactionally at issue/accept/PO-capture/release with payloads shaped **exactly** to the frozen schemas (`total_minor`, no PAN/GSTIN anywhere); `dispatch_pending_commercial_events` + CLI `dispatch-commercial-events` publish only when `COMMERCIAL_EVENTS_ENABLED=true` — deliberately gated because the four families remain blocked on unevidenced D-03 conditions in the registry. Reversals emit no event (schema has no reversed marker; internal audit/record only) |
| Clients | Android DTOs + Retrofit + repository wrappers for rules/delegations/decisions/chains/reverse (compile-verified); dashboard approval inbox UI deferred (register + API are the Slice B/C surfaces; approval actions are API-complete) |

**Verification 2026-12-06:** backend **242 passed** (235 prior + 7 new in `tests/test_commercial_slice_c.py`: sequential chain + out-of-sequence + self-approval + finalize, reject→draft→batch-2, delegation on-behalf-of, admin guards + discount-threshold matching/patch-applies-to-new, PO chain, blocked-record→reverse→re-release + txn linkage, outbox payload-shape + gated dispatch) — the chain tests initially caught legacy ticket-approval scope leakage, fixed by scoping legacy evaluation to `scope=ticket`; `scripts/tests` **131 passed**; OpenAPI strict PASS 0/0 after regeneration (83 operations, COM registry + table ownership updated: decisions/delegations/outbox owned by COM); event registry still blocked-family by design; backend boundary back to the same 4 pre-existing violations; Android `:app:testDebugUnitTest` BUILD SUCCESSFUL.

**Still open (external gates, unchanged):** D-03 finance sign-off (rounding/unregistered rule/templates), D-05 item-master extract, OQ-08 signature, PD-11 email provider + enabling `COMMERCIAL_EVENTS_ENABLED` once D-03 evidence exists.

## 12. Android screens follow-on (2026-12-09)

Implements the deferred Android screens (Slice A "screens deferred to Slice B", never landed). No backend/contract changes — the existing COM API is sufficient (`GET /commercial/register?ticket_id=` is the list surface; there is no per-ticket quotation list endpoint):

- **Ticket → Quotations list:** register items for the ticket (number/draft, status, total, PO conversion + mismatch Δ), empty state, entry from ticket detail's Commercial card and completed/approved/in-progress tickets.
- **Quotation create/edit:** line editor — part lines are added from a material search that prefills description/HSN-SAC/rate/GST/unit from the material master; service lines blank; qty/rate/discount (₹→paise half-up)/GST % editable per line; optional valid-until. Draft edit reuses the same form via PATCH. Customer GSTIN is intentionally not collected (server defaults it from the centre GSTIN at create); totals are server-computed, never previewed client-side.
- **Quotation detail:** server tax split + lines, PDF state, approvals-chain summary when `pending_approval`; actions by status — Issue (+ Edit draft) from draft; Record acceptance, Capture PO, Reject (optional reason) and Amend from issued; Capture/View PO and Amend from accepted; Amend from rejected/expired. Backend problem detail (GSTIN_INVALID, HSN_REQUIRED, PO_MISMATCH, …) is surfaced verbatim over generic status text.
- **PO capture + detail:** PO number/date + lines prefilled from the quotation (editable — the customer's PO rarely matches), server value/mismatch visibility, approver-only Approve with exception reason required on mismatch (creator self-approval refused server-side). Parts-release creation stays off Android (approver-only server-side, no list endpoint); release state reaches engineers via the chargeable-part guard messages.

**Verification 2026-12-09:** Android `:app:testDebugUnitTest` **53 passed** (8 new in `CommercialFormsTest`: ₹/paise and %/bp parsing incl. caps, material prefill, backend-mirroring line validation, create/edit request building, PO prefill from quotation lines) and `:app:assembleDebug` **BUILD SUCCESSFUL**; lint unchanged (2 pre-existing `themes.xml` errors only); architecture boundary Android 0 new violations. **Still open (unchanged):** dashboard approval inbox UI (landed below), offline quotation creation (online-only by design), D-03/D-05/OQ-08/PD-11 external gates above.

## 13. Approval inbox follow-on (2026-12-09)

Implements the Slice C-deferred dashboard approval inbox, plus the backend list surface it needs (no queue existed for commercial decisions):

- **Backend:** `GET /v1/commercial/approval-inbox` returns the pending steps the caller can decide *right now*, mirroring `decide_approval` exactly in SQL: sequence-ready only (no earlier pending step in the batch), role-held or actively delegated only, and never the caller's own quotation/PO (creator exclusion for both entity types). A pure workload caller sees every sequence-ready step (operations view). Items carry decision metadata plus joined context (ticket code, centre, quotation number/total, PO number/value/mismatch, delegator name when matched via delegation), oldest-first with cursor pagination.
- **Dashboard:** `/commercial/approvals` (linked from the register; approver/admin-gated page + server action): per-step Approve/Reject with optional reason (required to reject, ≤500 chars), friendly mapping of already-decided/out-of-sequence/forbidden refusals, decided/error banners. Decisions post to the existing `POST /v1/approval-decisions/{id}/decision` with the signed-in manager as actor (idempotency-keyed server action).

**Verification 2026-12-09:** backend **281 passed** (277 prior + 4 new in `tests/test_approval_inbox.py`: two-step chain sequence/role/creator filters across manager/admin/engineer/pure-service, delegation visibility + delegator naming + cursor pagination, creator exclusion with matching role, PO-step context incl. mismatch 0); dashboard vitest 21 passed, typecheck/lint clean, production build PASS (`/commercial/approvals` compiled); OpenAPI strict PASS (**93 ops, +1 additive**, registries regenerated); scripts **131 passed**; dashboard boundary 0 new violations (+4 baselined page/action edges).
