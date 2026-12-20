---
name: backend-fastapi-domain
description: Use when tracing or changing FastAPI routes, SQLAlchemy services, Pydantic schemas, role dependencies, idempotency/audit, and domain lifecycles in backend/app for Anita Field Service.
---

# Backend FastAPI Domain

Use this skill to understand the backend's real contracts before judging dashboard/PO behaviour. Backend is the source of truth for server-side enforcement, but it can also contain latent gaps (scope bypass, missing validations).

## 1. Architecture and mounts

- App factory/lifespan: `backend/app/main.py`; settings `backend/app/config.py`; DB session/models under `app/db/`; migrations `backend/migrations/alembic`.
- API v1 assembly: `backend/app/api/v1/__init__.py`.
  - Public `/v1` router: `auth`.
  - `client` router (dependency `require_client`): `identity`, `submissions` + `submissions.attachments_router`, `addresses`, `centres`, `change_requests`, `masters`, `tickets`, `commercial`, `inventory`, `iam`, `reports`, `exports`.
- Services in `backend/app/services/`: `tickets`, `centres`, `inventory`, `commercial`, `masters`, `submissions`, `identity`, `reports`, `history`, `verification`, `audit`, `notifications`, `matching`, `extraction`, `pagination`.
- Schemas in `backend/app/api_schemas/*`; contract snapshot `docs/openapi.json`; frozen fragments `contracts/openapi/*.yaml`; registry `architecture/api_contract_registry.json`.
- Integration adapters: `app/integrations/{ocr,pdf,storage,notifications,geocoding}`, `app/security/workload.py`, `app/finance/`.

## 2. Auth dependencies (`backend/app/api/deps.py`)

- `require_client`: accepts valid service key when `service_key_auth_enabled`, a user JWT, or a verified workload JWT. Workload token callers are `ClientAuth(kind="service")`; `resolve_actor` derives the end user later from `X-User-Token`/`X-Actor-Id`/`X-Actor-Phone`.
- Role dependencies return early for `service`:
  - `require_approver_or_service` (`APPROVER_ROLES` = reporting_manager, master_data_admin, system_admin)
  - `require_inventory_or_service` (`INVENTORY_ROLES` = inventory_user, master_data_admin, system_admin)
  - `require_master_data_or_service` (`MASTER_DATA_ROLES` = master_data_admin, system_admin)
  - `require_system_admin_or_service` (`system_admin`)
  - `TICKET_APPROVER_ROLES` (reporting_manager, system_admin) is applied inline in ticket/commercial routes.
- `resolve_actor(request, db, phone=None)`: user JWT path validates body/header match and active status; workload path resolves `X-User-Token` when user auth mode is `oidc`, otherwise phone/actor headers; service key disabled in production.
- **Scope pitfall**: many read routes check `if auth.kind == "service": return` (ticket `_ensure_view`, commercial `_ensure_view`, change-request list, register, reports/export `report_scope`, attachment access). Through the BFF/workload caller this yields unrestricted scope. Mutations may also skip role checks for service, relying on `resolve_actor` and route-specific actor role checks.

## 3. Contract and mutation conventions

- Pydantic v2 `ConfigDict(extra="forbid")` on most write schemas; validation errors become app errors via handlers. Check `AppError` codes in routes/services before relying on UI messages.
- **Idempotency**: `app/api/idempotency.py`; `Idempotency-Key` header is required for POST/PUT/PATCH/DELETE routes that call `idempotency_key(request)`. Flow is claim-first (`get_replay` claims a committed `processing` row, service commits internally, `save_result` finalizes). Missing key → 400 `IDEMPOTENCY_KEY_REQUIRED`. Check per-route: not every write calls it (e.g. service-types, models, IAM PATCH, material image PUT/DELETE, model-review).
- **Audit**: `audit.record(db, entity=..., entity_id=..., action=..., actor_user_id=..., before=..., after=..., request_id=...)`; write with the service transaction where possible. Ticket events `TicketEvent` drive the dashboard timeline. Dashboard has no audit viewer API.
- **Pagination**: `services/pagination.py` cursor encode/decode; endpoints return `{items, next_cursor}`. Limits vary: tickets max 200, reports 500, exports 10,000, materials 200, centres 200, register 500, users 200.
- **Money/quantity**: amounts stored in paise/minor units; material sale price `unit_price_minor`; GST rates in basis points (`gst_rate_bp`); stock quantities decimal/float with condition buckets. Never infer rounding beyond service code.
- **Notifications**: enqueue via `services/notifications` templates (keys in `integrations/notifications/templates.py`); no push delivery (T13 not started).
- **Audit of views**: reports record `report.viewed` / `report.exported`; finance export records `finance_exported`.

## 4. Domain routes/contracts worth checking first

| Module | Route facts |
|---|---|
| Tickets | `POST/GET /v1/tickets`; `PATCH /tickets/{id}/status` (rejects direct `completed`); `POST /tickets/{id}/decision` (approve/reject/return, comment optional server-side); `POST /tickets/{id}/complete` (outcome + notes, completion report); `GET/POST /tickets/{id}/verification`, `POST /verify-code`; feedback; materials; attachments; service-report endpoints; versions. No assignment endpoint. |
| Centres | `POST /centres/match`, `POST /centres/proposals`, list/get centres, `POST /centres/{id}/change-requests`, contact verification GET/POST/verify; `GET/POST /change-requests`, decision (return comment required server-side). |
| Inventory | `GET/POST/PATCH /materials`, image GET/PUT/DELETE, `GET /stock-locations`, create/PATCH, txns list/get/decision, balances, availability, holds create/release, barcode lookup, opening stock/adjustment endpoints (see `api/v1/inventory.py`). Decision supports `allow_negative` + required `override_reason`; negative stock check `NEGATIVE_STOCK_BLOCKED`. |
| Commercial | Quotations CRUD/issue/accept/reject/amend/PDF/send, purchase orders create/PATCH/approve, releases create/reverse, approval rules/delegations/inbox/decisions, commercial register, finance-export, outbox-report. All user-facing reads often unscoped for service callers. |
| Masters | Service types create/PATCH, models list/POST/PATCH, equipment list/get/POST/history/model-review, admin config GET. |
| Reports | `GET /reports/{visits,materials}` (≤500), `GET /exports/{visits,materials}` CSV/JSON (≤10k); scoped own/team/admin unless service caller; role allow-list is not enforced on the backend route. |

## 5. Testing and checks

From `backend/`: `pytest -q` or targeted `pytest tests/test_tickets.py -q`. Look for tests matching route/behaviour (`test_admin.py`, `test_reports.py`, `test_exports.py`, `test_inventory.py`, `test_commercial.py`, `test_tickets.py`, `test_workload_identity.py`, `test_equipment_history.py`).

From repo root:

- `python3 scripts/check_openapi_contract.py --strict`
- `python3 scripts/check_api_contract_registry.py`
- `python3 scripts/check_architecture_boundaries.py --strict-modules`
- `python3 scripts/check_pii.py --all`
- `python3 scripts/generate_service_openapi.py --check`

Boundary rules live in `architecture/boundaries.json`; module ownership in `architecture/table_ownership.json`. Avoid adding cross-module service imports without checking the boundary script.
