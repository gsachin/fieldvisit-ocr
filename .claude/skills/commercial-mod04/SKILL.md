---
name: commercial-mod04
description: Use when working on or auditing commercial quotations, purchase orders, part releases/reversals, approval rules, delegations, approval inbox/decisions, commercial register, finance handoff export and outbox report in Anita Field Service.
---

# Commercial (Mod 04)

Covers quotation and PO lifecycle, part releases/reversals, approval-chain/delegation/decision workflows, the commercial register, finance handoff export and outbox report. Backend: `backend/app/api/v1/commercial.py`, `backend/app/services/commercial.py` (plus approval services), schemas in `backend/app/api_schemas/commercial.py`, models in `backend/app/db/models/commercial.py` (+ control models for approval rules). Dashboard: `dashboard/app/(app)/commercial/**`, `dashboard/app/api/commercial/finance-export/route.ts`, `dashboard/lib/finance-export.ts`.

## 1. Backend route map (verified 2026-12-19, `app/api/v1/commercial.py`)

- Approval rules: `GET/POST /v1/approval-rules`, `PATCH /v1/approval-rules/{id}`.
- Delegations: `POST/GET /v1/approval-delegations`.
- Inbox/decisions: `GET /v1/commercial/approval-inbox`, `POST /v1/approval-decisions/{decision_id}/decision` (body `reason` optional in schema — check `ApprovalDecisionRequest` in `api_schemas/commercial.py`).
- Approval chains: `GET /v1/quotations/{id}/approvals`, `GET /v1/purchase-orders/{id}/approvals`.
- Quotations: `POST/GET /v1/quotations`, `GET/PATCH /v1/quotations/{id}`, `POST .../issue`, `.../accept`, `.../reject`, `.../amend` (201), `POST .../pdf`, `GET .../pdf`, `POST .../send`, `GET .../deliveries`.
- Purchase orders: `POST/GET /v1/purchase-orders`, `GET/PATCH /v1/purchase-orders/{id}`, `POST .../approve`.
- Releases: `POST /v1/releases`, `POST /v1/releases/{id}/reverse`.
- Register: `GET /v1/commercial/register` — filters `ticket_id`, `centre_id`, `engineer_id`, `crm_id`, `status` (quotation statuses draft/issued/accepted/rejected/expired), `po_status` (draft/approved/rejected), `from_date`, `to_date`, `min_value`, `max_value`, `limit` (backend max 500), cursor.
- Finance handoff: `GET /v1/commercial/finance-export` (`from_date`/`to_date`/format etc.); records `finance_exported` audit event.
- Outbox report: `GET /v1/commercial/outbox-report`.

Check exact statuses/enums in `api_schemas/commercial.py` and `services/commercial.py` before relying on labels.

## 2. Domain rules to verify in service layer

- Quotation lifecycle: draft → issued → accepted/rejected/expired; `amend` creates a new revision (201) rather than mutating an issued quote.
- PO lifecycle: draft → approved/rejected; approval gated by approval rules/roles.
- Release/reversal: releasing parts decrements reserved/stock via inventory integration; reverse restores. Ensure test coverage exists (`test_commercial_slice_b/c.py`, `test_release_pdf_golden.py`).
- Approval rules carry `approver_role` (see `backend/app/db/models/control.py`); defect register #9 noted approval rules were not enforced for tickets at one point — verify current commercial logic in `services/commercial.py`/approval service.
- Delegations allow temporary approver replacement; decisions should resolve delegated approver and record original actor.
- Finance export: read-only handoff snapshot; CSV/JSON via backend; BFF proxy allow-lists `from`/`to`/format and checks `APPROVER_ROLES`, sets private/no-store/nosniff.
- Auth nuance: backend read routes often check `_ensure_view(db, auth, ticket)` which returns early for `auth.kind == "service"` (BFF/workload caller) — see audit AUD-01/AUD-02. Mutation role checks for user JWTs: `require_approver_or_service`/`TICKET_APPROVER_ROLES`/service. Check each handler.

## 3. Dashboard surfaces (live)

| Route | Gate | Implemented | Missing vs BRD / backend |
|---|---|---|---|
| `/commercial` | `APPROVER_ROLES` | Register list via `/v1/commercial/register` with `status`, `po_status`, cursor (`limit=50`); rows link to `/tickets/{ticket_id}` | Only 2 of backend's filters forwarded (`ticket_id`, `centre_id`, `engineer_id`, `crm_id`, dates, min/max value unused). **No quote create/edit/issue/accept/reject/amend/PDF/send UI; no PO create/edit/approve UI; no release/reverse UI; no delivery view.** Register ticket links dead-end at `/no-access` for `master_data_admin` because `/tickets/[id]` gate is `TICKET_APPROVER_ROLES` |
| `/commercial/approvals` | `APPROVER_ROLES` | Inbox (`limit=50` + cursor), approve/reject with reason (client/action requires reason on reject), sends idempotency key | Backend `reason` optional server-side. No approval-rules or delegations admin UI. |
| `/commercial/finance-export` | `APPROVER_ROLES` | Read-only Phase 0 finance handoff: from/to validation, CSV/JSON via BFF proxy, counts + outbox panel | No finance role exists (`RoleCode` has 6 roles); gate is `APPROVER_ROLES` |

BRD expectations: DB rows for commercial register, approvals inbox, finance export; check `01_Dashboard_BRD_v1.0.md` §3/§4 and `01_Dashboard_PO_Rectification_Addendum_v1.0.md` for rectified target workflows.

## 4. PO/audit questions

1. Which roles can create/issue/accept quotations and approve POs in the BRD? Is there a finance/commercial role decision pending? (Currently six `RoleCode`s only.)
2. Are approval rules/delegations operable by product owners without a UI? If not, what is the workaround?
3. Is the register filter set sufficient to find a quote/PO by ticket, centre, engineer, CRM id, date range or value?
4. Does reject approval require a reason as a business rule? If yes, move enforcement server-side.
5. Does finance handoff need a distinct finance role and export access log view?
6. What is the audit trail for decisions and exports (backend events only; no `/audit` UI or audit read API)?
7. Cross-module: quotes/PO relate to ticket, centre, engineer, inventory release; verify joins and scope in `services/commercial.py`.

## 5. Tests & checks

Backend from `backend/`: `pytest -q tests/test_commercial_quotations.py tests/test_commercial_slice_b.py tests/test_commercial_slice_c.py tests/test_approval_inbox.py tests/test_finance_export.py tests/test_release_pdf_golden.py tests/test_gst_golden.py`.

Dashboard from `dashboard/`: `npm run typecheck`, `npm run lint`, `npm run test` (includes `lib/finance-export.test.ts`), `npm run build`.

Root checks after contract changes: `python3 scripts/check_openapi_contract.py --strict`, `python3 scripts/check_api_contract_registry.py`, `python3 scripts/check_contract_parity.py`.
