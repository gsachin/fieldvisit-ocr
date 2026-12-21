---
name: centre-master-data-reports
description: Use when working on or auditing centres, submissions, equipment/models/service-types, centre change requests and contact verification, equipment review/history, reports and CSV/JSON exports, and admin IAM/config in Anita Field Service.
---

# Centres, Master Data, Reports & Administration

Covers centres/submissions, proposal/change-request approvals and contact verification, equipment review/history, master data (models, service types, materials cross-ref), reports/exports, admin users/teams/config. Backend routes: `backend/app/api/v1/{centres,change_requests,masters,reports,exports,iam,submissions,addresses}.py`, services `services/{centres,submissions,masters,reports,identity}.py`. Dashboard: `dashboard/app/(app)/{queue,centres,submissions,admin,equipment,reports}/**`, `dashboard/app/api/exports/[kind]/route.ts`.

## 1. Route map (verified 2026-12-19)

Centres: `POST /v1/centres/match`, `POST /v1/centres/proposals`, `GET /v1/centres` (`status`, `q`, limit, cursor), `GET /v1/centres/{id}`, `POST /v1/centres/{id}/change-requests`, contact-verification `GET/POST /v1/centres/{id}/contact-verification`, `POST .../verify`; other routes at lines 181/210/235 (approve/verify helpers — read `centres.py` for names).
Change requests: `GET /v1/change-requests` (`status`, limit, cursor), `GET /v1/change-requests/{id}`, `POST /v1/change-requests/{id}/decision`. Return requires non-blank comment **server-side** in `services/centres.py .decide` (unlike tickets/materials).
Submissions: `POST /v1/submissions`, `GET/PATCH /v1/submissions/{id}`, `GET/POST /v1/submissions/{id}/attachments`, `POST /v1/submissions/{id}/extract`; attachments router `GET /v1/attachments/{id}`, `GET /v1/attachments/{id}/content`.
Masters: `GET/POST /v1/service-types`, `PATCH /v1/service-types/{id}`; `GET/POST /v1/models` (POST gate `require_approver_or_service`, PATCH `require_master_data_or_service`), `PATCH /v1/models/{id}`; `GET/POST /v1/equipment`, `GET /v1/equipment/{id}`, `POST /v1/equipment/{id}/model-review`, `GET /v1/equipment/{id}/history`; `GET /v1/admin/config` (read-only env-authoritative, T14 Option B).
Reports: `GET /v1/reports/visits`, `GET /v1/reports/materials` (≤500 rows, scoped for app users via `report_scope`; global for service callers; record `report.viewed`).
Exports: `GET /v1/exports/visits`, `GET /v1/exports/materials` (CSV/JSON, ≤10,000 rows; record `report.exported`).
IAM: `GET/POST /v1/users` (`POST` create user), `PATCH /v1/users/{id}` (name/status/roles/team only), `GET/POST /v1/teams`, `PATCH /v1/teams/{id}` (name/manager).

## 2. Dashboard surfaces (live)

| Route | Gate | Live behaviour | Gaps / misleading behaviour |
|---|---|---|---|
| `/queue` | `APPROVER_ROLES` | Centre proposals/change requests list `/v1/change-requests?status=…&limit=100`; tabs per status | Only `status` filter forwarded; no pagination beyond 100 |
| `/queue/[id]` | `APPROVER_ROLES` | Diff/evidence/OCR/duplicates via `/v1/centres/match`; `DecisionForm` approve/return/reject with return comment required client-side; actions send `Idempotency-Key` | matches backend return-comment rule |
| `/centres` | `INTERNAL_ROLES` | Active centre search/list limit 100, read-only | No centre create/edit, no change-request submission UI (backend API exists), no contact-verification UI (backend exists) |
| `/centres/[id]` | `INTERNAL_ROLES` | Read-only detail | same gaps; no versions/contact verification |
| `/submissions/[id]` | `INTERNAL_ROLES` | Read-only extraction/address/evidence/OCR/missing fields/warnings/auto-fixes | No re-extract/edit UI |
| `/equipment/review` | `MODEL_REVIEW_ROLES` | Pending queue + link/approve_text/reject action to `/v1/equipment/{id}/model-review`; no idempotency key (backend route doesn't require) | No equipment list/detail/history page despite backend `GET /v1/equipment` + history (DB-09) |
| `/admin/models` | `MASTER_DATA_ROLES` | Edit-only list (`limit=200&include_inactive=true`) | No create UI though `POST /v1/models` exists |
| `/admin/service-types` | `MASTER_DATA_ROLES` | List/create/update | no idempotency keys (backend routes don't require) |
| `/admin/users` | `SYSTEM_ADMIN_ROLES` | Create user with idempotency key; update name/status/roles/team (no key on PATCH); list limit 200 + teams | No phone/email/employee_code edit, password reset/revoke, last sign-in, audit view, pagination |
| `/admin/teams` | `SYSTEM_ADMIN_ROLES` | Create with key; update name+manager without key; list + users limit 200 | No pagination |
| `/admin/config` | `SYSTEM_ADMIN_ROLES` | Read-only env-backed config (`runtime_editable:false`) | none (T14 Option B) |
| `/reports` | `REPORT_VIEW_ROLES` | Visits/Materials tabs; filters date_from/date_to/district/status or transaction_type/status; rows only + cursor; CSV/JSON via `/api/exports/[kind]` (allow-list 11 filters, private/no-store/nosniff) | No on-screen totals, no PDF/Excel, no ticket/quotation/PO/service-report/engineer reports (not in backend either); backend cap 500/10,000. Service/workload callers see global scope via report_scope |

Missing whole modules: `/audit` (DB-24; no audit read API), `/admin/import` (DB-27; no API), `/catalogue` (DB-28; R3 no API), `/notifications` (DB-29; only commercial outbox-report), `/billing` (DB-30 decision), `/quotes`, `/quotes/[id]`, `/purchase-orders` (backend commercial APIs exist), `/equipment` list/detail, `/inventory/materials` separate page, `/inventory/availability` separate page.

## 3. PO/audit questions

1. Centre correction loop: field/admin staff need change-request submission and contact verification in dashboard? Backend ready → UI-only work. Confirm roles (INTERNAL_ROLES vs `require_approver_or_service` on centre change-request/contact routes).
2. Equipment lifecycle: should `GET /v1/equipment` + history be surfaced (DB-09)? Model create UI?
3. Users admin: what fields are legally/operationally editable (phone/email/employee code)? Role assignment guardrails (who can grant `system_admin`?) — verify backend checks in `iam.py` for role elevation.
4. Reports scope: is global report visibility through BFF intended? The BRD expects role-scoped data; service/workload reads leak global scope (AUD-01).
5. Missing modules: confirm which are decisions vs backlog (T-numbers) vs out of scope; avoid re-filing.
6. `master_data_admin` sees `/queue`/`/centres` (APPROVER/INTERNAL) but not `/tickets`; commercial register rows link into `/tickets/[id]`. Rectify role/route alignment.

## 4. Tests

Backend from `backend/`: `pytest -q tests/test_centres.py tests/test_matching.py tests/test_centre_extraction.py tests/test_centre_contact_verification.py tests/test_submissions.py tests/test_masters.py tests/test_equipment_history.py tests/test_reports.py tests/test_exports.py tests/test_admin.py tests/test_identity.py`.

Dashboard from `dashboard/`: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

Root: `python3 scripts/check_openapi_contract.py --strict`, `python3 scripts/check_api_contract_registry.py`, `python3 scripts/check_pii.py --all`.
