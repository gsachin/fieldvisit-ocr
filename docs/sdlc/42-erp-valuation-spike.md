# ERP / valuation adapter — spike (no code)

> **Lens:** Architect + Finance · **Status:** SPIKE ONLY — not build-ready · **Date:** 2026-12-13
> **Inputs:** OQ-08 Option A (signed 2026-12-13), OQ-ERP-01 = ERPNext (answered 2026-12-13), D-06 Option A (billing out of committed scope), ADR-014, `28-mod07-finance-connector-scope.md`, `13-m0-decision-pack.md`
> **Scope:** design only. This page creates no finance models, migrations, endpoints or events and authorizes no ERPNext code or runtime.

## 1. Decision and invariants

| Domain | Owner |
|---|---|
| Centres, equipment, materials, operational stock ledger, quotations/customer POs, tickets/service reports | **Anita** (operational SoR) |
| Financial stock valuation, invoices, payments, GL, statutory tax rates | **ERPNext** (financial SoR) |

- Anita never stores valuation and never owns invoices, payments or GL entries.
- Never dual-write stock or money: Anita writes operational facts; ERPNext writes financial facts.
- `ERP-CONN` is the only credential holder; INV/TKT/COM never call ERPNext synchronously.
- While **D-06 Option A** stands, billing is out of committed scope: no invoice/payment fields in COM and no invoice-request emission.
- Every external write is idempotent, audited and committed with its outbox row; there is no distributed transaction.

## 2. Adapter interface (conceptual, ERP-CONN only)

| Operation | Direction | Contract |
|---|---|---|
| `submit_invoice_request(payload, idempotency_key)` | Anita → ERPNext | Returns an `external_ref`; 4xx is permanent, 5xx/timeout retries with backoff |
| `get_invoice_status(external_ref)` | Anita → ERPNext | Returns invoice number/status/IRN/payment state; poll or webhook |
| `record_payment_status(external_ref, status)` | ERPNext → Anita | Updates `external_refs.external_status` only; no local payment ledger |
| `reconcile(period)` | Anita → ERPNext | Returns totals/status mismatches for the period |
| `get_tax_rates(effective_date)` | ERPNext → Anita | Finance-owned rate snapshot; Anita caches effective values |

Timeouts, bounded retries, circuit breaker, request/response hashing, and a sandbox-only first environment. Credentials live in ERP-CONN's secret store, never in the repo or another service.

## 3. `external_refs` writers

The existing generic table (`0014`) is the only bridge; no new finance table is needed for a first slice.

Columns: `owner_service`, `entity_type`, `entity_id`, `provider`, `external_id`, `external_status`, `payload_hash` (+ timestamps). Unique keys already enforce one mapping per `(owner_service, entity_type, entity_id, provider)` and per `(provider, external_id)`.

- **Only ERP-CONN writes** `external_refs`; INV/COM/TKT read none of ERPNext's database.
- Write the reference in the same transaction as the outbox row; the provider call happens after commit and is retried idempotently.
- `payload_hash` proves the request that produced the reference; `external_status` mirrors provider state only.
- Callbacks update status by `(provider, external_id)`; unknown references become an exception, never a new local invoice.

## 4. Invoice-request mapping (dormant under D-06 A)

Source facts: accepted quotation + approved customer PO + approved parts releases (+ service report if billing is funded).

| Group | Fields |
|---|---|
| Header | Quotation number, centre/customer, customer GSTIN, place of supply, currency, seller identity (config), PO reference |
| Lines | Material code/part number, description, HSN/SAC, quantity, unit, rate, discount, GST rate, line taxable/tax/total |
| Totals | Taxable, CGST/SGST/IGST, round-off, grand total |
| Response | ERPNext invoice id/number, status, IRN/e-invoice state, payment status (reference only) |

Anita does not allocate a local invoice number, post tax, store a receivable, or compute valuation. A mapping failure is an audited exception; it never triggers a local invoice.

## 5. Reconciliation

- Period reconciliation compares Anita's accepted commercial facts with ERPNext invoice/payment status and totals.
- Output is a mismatch report (missing reference, amount/tax/status drift); mismatches are investigated, not auto-corrected in Anita's operational ledger.
- Financial stock valuation is reconciled externally by Finance/ERPNext; Anita contributes quantities and references only.
- Retention and audit follow the financial system's policy; Anita keeps the audit trail for the reference/status writes.

## 6. Registry / event-freeze steps (before any code)

1. Add the `ERP-CONN` service to `architecture/api_contract_registry.json` (extraction later; not in the current 12 frozen services).
2. Add its OpenAPI operations/contracts, snapshot hash and counts; run the strict/registry/generator gates.
3. Add finance event families and schemas to `architecture/event_contract_registry.json` (e.g. invoice-requested/recorded, payment-recorded, reconciliation-mismatch); no silent names and no emission before the freeze record.
4. Record the freeze in `docs/build-brds/delta/49_Contract_Freeze_Record_v1.0.md`; add the decision/ADR entries and producers/consumers.
5. Outbox + idempotent consumer; payload validation against the committed schemas.
6. Security: DPA/DPIA for the ERPNext subprocessor, egress allow-list, sandbox credentials, no secrets in code.

## 7. Open inputs (must not be guessed)

- ERPNext version, live modules, REST/webhook support, auth (SSO/OIDC/API key/VPN), sandbox, hosting region, contract owner/renewal, GSP/e-invoice provider, integration points, annual cost.
- D-06 billing scope: currently **out**; a future funding decision must explicitly revise D-06 before Phase 1.
- DPA/security review for the ERPNext environment.

## 8. Explicit non-goals

No ERPNext install, DocTypes, code or runtime inside Anita; no finance models, migrations, endpoints or events in this change; no valuation ledger; no invoice/payment fields in COM; no dual-write; no cross-service database reads. A future implementation starts only after D-06 is revised and the registry/event-freeze steps above are approved.
