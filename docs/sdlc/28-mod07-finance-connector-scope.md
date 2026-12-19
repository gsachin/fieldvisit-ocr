> **Lens:** PO (scope/funding) · TPO (acceptance) · Architect + Finance (boundary/SoR) · **Inputs:** `05-modularization.md` MOD-07, `06-erpnext-feasibility-impact.md` (ERP-04/ERP-11), `09-microservices-architecture.md` ERP-CONN, `13-m0-decision-pack.md` (OQ-08/D-06/OQ-ERP-01), ADR-014, ADR-002, `25-mod04-commercial-scope.md` · **Engagement:** Brownfield · **Status:** PHASE 0 IMPLEMENTED (conditional, R3; OQ-08/OQ-ERP-01 recorded 2026-12-13; Phases 1–2 remain D-06-gated) · **Date:** 2026-12-13 · **Phase 0 landed:** 2026-12-09 (§9)

# MOD-07 — Finance Connector Scope (ERP-CONN, conditional)

## 1. Decisions on record

| Decision | State | Consequence for this scope |
|---|---|---|
| D-06 / ADR-014 (signed) | Catalogue funded only; **billing remains out of committed scope; no invoice or payment fields in COM** | MOD-07 is **conditional (R3)**. Nothing in this scope may create Anita-owned invoices/payments/GL entries. If billing is ever funded, the decision is revisited explicitly — external integration (Option C), never build-in-Anita (Option B rejected in `13-m0-decision-pack.md` §2) |
| OQ-08 (SIGNED 2026-12-13 — Option A) | System-of-record split approved: Anita operational SoR; finance owns tax rates + GL; quotations/POs Anita-owned, mirrored; invoices/payments external-owned | Mapping/SoR wording is now approved. Phase 0 reads remain safe; Phase 1 writes still need D-06 billing funding (currently out) |
| OQ-ERP-01 (ANSWERED 2026-12-13 — ERPNext) | Existing finance/ERP product is **ERPNext**; version/modules/API/auth/sandbox/hosting/GSP/ownership remain follow-up inputs | Target is known (ERPNext Accounts if billing is funded); remaining questionnaire inputs still need Anita IT/Finance before any Phase 1 adapter work |
| ERPNext feasibility (2026-12-05, re-validated) | ERPNext modules cannot be "replayed" standalone; integrate externally over REST/webhooks or reimplement on the Anita stack. Accounting = integrate-only-if-D-06; India Compliance/GSP likewise conditional | No ERPNext code, DocTypes, or runtime inside Anita. ERP-CONN is an adapter + mapping/checkpoint store only |
| ADR-002 (signed, condition) | India primary/backup; subprocessors need DPIA/DPA | Any hosted finance/E-invoice processor is a named subprocessor — legal gate, not just config |

Boundary rules already on record: **COM never talks to a finance API directly** — it emits facts/events and MOD-07 owns the external protocol, retries and mapping (`05-modularization.md`); only ERP-CONN holds ERP credentials (`09-microservices-architecture.md`); ERP-CONN owns `external_refs`, `sync_checkpoints`, reconciliation (`09` §service table — note `05` assigns `external_refs` to MOD-06; Phase 0 below resolves this by keeping the table generic and COM/ERP-CONN-written, MOD-06/NTF mechanics reused).

## 2. Current state (evidence, 2026-12-06)

| Area | Today |
|---|---|
| Finance code | **None.** No invoice/payment/GL models, routes, or ERP client anywhere in `backend/app` (grep: only GST calculation for quotations). `integrations/` contains storage, PDF, notifications, geocoding, OCR — no finance adapter |
| Contracts | No `ERP-CONN` service in `api_contract_registry.json` (12 services, none finance); no invoice/payment event families in `event_contract_registry.json` (`09` requires adding them with schemas/producers/consumers *before* emission — do not reuse domain event names for finance concepts) |
| Facts available to send | MOD-04 now records quotations/POs/releases with GSTIN/HSN/place-of-supply/totals, and Slice C writes `quotation.issued/approved`, `po.received`, `parts.released` to `commercial_outbox_events` (publication gated off pending D-03). `ticket.completed` is still blocked-family (D-03/D-07) |
| Reference data | Centres carry GSTIN/PAN (Slice A); materials carry HSN/GST/price (D-05 extract still external). No customer/vendor master sync exists |
| Credentials | Only ERP-CONN may hold them (per `09`) — today there are none to hold |

## 3. Target scope (phased; Phase 2 is decision-gated)

### Phase 0 — Finance-ready read surface (buildable now, no ERP choice, no writes)

1. **Finance handoff export:** authenticated, role-gated read-only export of commercial facts for manual finance entry/reconciliation — `GET /v1/commercial/finance-export?from=&to=&format=json|csv` returning quotations (number, centre GSTIN, place of supply, taxable/tax/total split), approved POs, and releases, each row carrying stable Anita IDs (`quotation_id`, `po_id`, `release_id`) as the future mapping keys. **No invoice/payment fields are created in Anita** (ADR-014): the export is a handoff document, and any invoice numbers finance returns are Phase 1 reference data.
2. **`external_refs` table** (generic, MOD-06-owned mechanics, ERP-CONN-written in the target): `(owner_service, entity_type, entity_id, provider, external_id, external_status, payload_hash, created_at, updated_at)` with unique `(provider, external_id)` and `(owner_service, entity_type, entity_id, provider)`. Phase 0 writes nothing external; the table lands empty-but-owned so Phase 1 mapping has a home and the table-ownership registry stays honest.
3. **Outbox consumption report:** admin/CLI visibility over pending commercial outbox facts earmarked for finance (counts by type, age) — reuses Slice C rows, publishes nothing.

### Phase 1 — Vendor-neutral adapter scaffolding (config-gated, no live vendor)

Precondition: OQ-08 signed (SoR matrix) — contract wording, not code shape, depends on it.

1. **Adapter** in `integrations/finance/`: generic REST client (configurable base URL, Bearer/HMAC credential styles selected by config, idempotency-key header on creates, timeouts, bounded retry via the calling dispatcher), mirroring the SMS-adapter pattern. ERPNext Frappe REST (`/api/resource/...`) and Tally/Zoho shapes differ enough that vendor mapping modules sit *behind* this interface in Phase 2.
2. **Invoice-request mapping (outbound):** from an Accepted quotation + Approved PO (+ releases), ERP-CONN builds an invoice-*request* DTO (buyer GSTIN/address, HSN lines, tax split, PO reference) and records an `external_refs` row (status `requested`) plus a pending finance outbox event. Anita never assigns invoice numbers or tax-document content beyond the quotation facts finance already approved in COM.
3. **Inbound status webhook:** `POST /v1/finance/webhooks/{provider}` behind HMAC signature verification (shared secret config, timestamp tolerance, replay-id dedupe table/`external_refs` status transitions), updating mirrored reference status only (`external_invoice_no`, `payment_status`, `irn` if/when finance supplies them — stored as *references with source timestamps*, never edited locally). Publication of new finance event families (`invoice.*`, `payment.*` — to be registered with schemas first, per `09`) stays gated by its own enable flag until D-06 is re-decided.
4. **Kill switch:** `FINANCE_CONNECTOR_ENABLED=false` default; enabling requires base URL + credentials + webhook secret (production-guard pattern used by SMS/JWKS). COM/INV flows must be provably unaffected when disabled or when the provider is down (queue-and-alert, never block release — `09` degradation row).

### Phase 2 — Live integration (external gates)

ERPNext-Accounts / Tally / Zoho-specific adapter behind the Phase 1 protocol, e-invoice IRN/GSP exchange if finance confirms applicability, sandbox→production credential rotation, reconciliation job + dashboard finance view (external refs, ageing, mismatch queue), Gate 0 staging evidence. Indicative band only: `09` Phase 4 (RPT + ERP-CONN extraction) is 6–10 weeks for the phase — MOD-07 alone depends entirely on the vendor API surface the OQ-ERP-01 answers reveal.

## 4. Data model (proposed)

Phase 0: `external_refs` (above). Phase 1 adds: `finance_webhook_receipts` (provider, provider_event_id unique, signature-verified flag, received_at, processed_at) for inbound idempotency; sync checkpoints live in `external_refs` + outbox attempts (no separate checkpoint table until a vendor sync API demands cursor state). **No** `invoices`/`payments` tables in Anita — that is the ADR-014 line.

## 5. Acceptance criteria

| Condition | Evidence |
|---|---|
| ADR-014 line held | No invoice/payment/GL entities or fields created in Anita; `grep` + schema review; finance export is read-only facts |
| Single credential holder | Only ERP-CONN config carries ERP credentials; domain services emit facts only (boundary check: no finance imports outside the connector) |
| Idempotent outbound | Same invoice-request replayed → one external ref, one provider create (provider idempotency key = Anita entity id) |
| Signed inbound only | Unsigned/stale/replayed webhooks rejected + audited; verified status transitions recorded once |
| Degradation | Provider down/disabled → releases and quotations unaffected; queued facts visible in outbox/admin counts |
| SoR honesty | Contract/registry wording matches the *signed* OQ-08 matrix; until signature, exports label the handoff as manual |

## 6. Open decisions (owner · gates)

| # | Decision | Owner | Gates |
|---|---|---|---|
| 1 | OQ-08 SoR matrix signature | PO + Finance | Phase 1 wording/writes |
| 2 | D-06 re-decision: fund billing integration (Option C) or stay catalogue-only | Business owner + Finance | Phase 1 enablement |
| 3 | Finance target selection + OQ-ERP-01 answers (product, API, sandbox, region, e-invoice/GSP live?) | Anita IT/Finance | Phase 1 adapter specifics, Phase 2 |
| 4 | Invoice/tax-document content ownership (finance-issued templates; Anita supplies facts only) | Finance | Phase 1 mapping |
| 5 | E-invoice applicability (turnover thresholds, GSP choice) | Finance (statutory) | Phase 2 |
| 6 | Webhook auth scheme per vendor + secret rotation | Architect + IT | Phase 1 |
| 7 | Reconciliation ownership/cadence + mismatch queue operations | Finance ops | Phase 2 |
| 8 | Subprocessor/DPA + India residency for the chosen finance processor (ADR-002) | Legal/IT | Phase 2 go-live |

## 7. Out of scope

Building a GL, invoicing, payments, credit notes or outstanding management in Anita (ADR-014) · ERPNext module replay or any ERPNext code/runtime inside Anita · supplier procurement/buying (ERP-02 not applicable — FR-057 is *customer* POs) · stock valuation/FIFO (finance ledger only) · multi-currency finance (COM is INR-only for R1.2) · direct finance calls from COM/INV/TKT services.

## 8. Risks

- **Dual-ledger drift** is the classic ERP-integration failure: two systems of record for money. Mitigate: Anita owns operational facts, finance owns money documents, `external_refs` is the only bridge, reconciliation is scheduled, and Phase 0's manual handoff proves the data quality before any automation.
- **Scope creep into billing:** the fastest way to fail ADR-014 is incremental "just a payment_status field" additions that become a shadow ledger. The Phase 1 mirrored-reference design keeps the line explicit: statuses are references with provenance, never editable financial data.
- **Vendor API churn/rate limits:** adapter isolation + queue/backoff per `09` (external quota row); no domain service may retry against the vendor directly.
- **Credential blast radius:** ERP credentials in more than one deployable, or in git/dashboards. Single holder (ERP-CONN), managed secrets, rotation runbook.
- **Decision dependency:** building Phase 1 writes before OQ-08/D-06 signatures risks rework of exactly the mapping/ownership this module exists to encode — hence config-gated, default-off, and Phase 0 read-only first.

## 9. Phase 0 implementation record (2026-12-09)

All three Phase 0 items landed (backend only; no dashboard/Android surface — the finance dashboard view is Phase 2):

| Item | Implementation |
|---|---|
| Finance handoff export | `GET /v1/commercial/finance-export?from=&to=&format=json\|csv`. Quotations: **issued/accepted** only (numbered, live facts; window on `issued_at`), carrying number, quotation-snapshot GSTIN **and** centre GSTIN, place of supply, and the full paise split (taxable/CGST/SGST/IGST/tax/total). POs: **approved** only (window on `approved_at`) with value, quotation total + mismatch. Releases: **non-blocked** rows (approved + reversal compensations netting via `reversal_of_id`; window on `released_at`) with material code and quoted/PO numbers. Every row carries its stable Anita id (`quotation_id`/`po_id`/`release_id`). Amounts stay **paise** (COM convention). CSV is one file with a `record_type` discriminator and union columns (`event_at` = issued/approved/released per section). Role-gated: manager/admin roles (`APPROVER_ROLES`); a pure workload caller with no end-user actor is allowed as the future ERP-CONN automation path, but any resolvable actor (incl. present-both BFF) is gated. Every export is audited (`commercial_finance_export` / `finance_exported`, counts + window + format). Sections are capped at 10,000 rows (422 "narrow the window" beyond that). Inverted windows and unknown formats are 422. **No invoice/payment fields exist in request or response (ADR-014) — asserted in tests.** |
| `external_refs` table | Migration `0014`; model `app/db/models/finance.py`. Columns exactly per §3.2 plus timestamps; uniques `(provider, external_id)` and `(owner_service, entity_type, entity_id, provider)`; `entity_id` is a plain UUID with no FK (generic across services); `external_id` nullable so Phase 1 `requested` refs can precede provider assignment. **No writers in Phase 0.** Ownership registered to COM in the monolith (write path COM) with the ERP-CONN Phase 1 target noted; 36 tables owned. |
| Outbox consumption report | `GET /v1/commercial/outbox-report` (same reader gate; `events_enabled` echoed from settings) **and** CLI `python -m app.cli commercial-outbox-report`: per-type pending/published/failed counts, oldest-pending timestamp + age. Read-only — publication stays gated off (D-03) and nothing is published. |

**Verification 2026-12-09:** backend **277 passed** (269 prior + 8 new: JSON rows incl. draft-exclusion and audit row, CSV record types/columns, window inclusivity + inverted/format 422s, role gate engineer-403/manager-200/pure-service-200, outbox report pending+published, `external_refs` uniqueness incl. NULL-external-id coexistence, CLI report); `scripts/tests` **131 passed**; OpenAPI strict PASS (**92 ops, +2 additive, 0 breaking**), registry/parity/consumer contracts PASS, table ownership PASS (36 tables); architecture boundary unchanged (same 4 pre-existing violations, no new edges).

**Phase 1 unchanged:** still preconditioned on OQ-08 signature (design decision #1) and gated by its own enable flag + D-06 (decision #2); `external_refs` now has its Phase 1 home.

## 10. Dashboard follow-on (2026-12-09)

The Phase 0 manual handoff is usable without curl: approver/admin-gated page at `/commercial/finance-export` (linked from the commercial register) with a window form, per-section counts/value summary (preview = one audited JSON export), and CSV/JSON downloads via the BFF proxy `/api/commercial/finance-export` (session + `APPROVER_ROLES` checked in the route; allow-listed `from`/`to`/`format` only; signed-in manager forwarded as actor so backend gating/audit attribute; backend problem detail surfaced on errors). The commercial-outbox report renders on the same page (per-type counts, oldest-pending age, publication gate state). **Verification:** vitest **21 passed** (6 new: date-window validation incl. impossible dates, query allow-listing, age formatting), typecheck + lint clean, production build PASS (`/commercial/finance-export` + API route compiled), dashboard boundary 0 new violations (2 baselined page edges, following the existing page pattern), scripts dashboard/boundary tests pass. This is Phase 0's operator surface only — the Phase 2 finance dashboard (external refs, ageing, mismatch queue) remains gated as scoped.
