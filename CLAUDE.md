# CLAUDE.md — Anita Field Service (TPO / engineering working guide)

This repository is the Anita Medical field-service platform: a FastAPI backend, a Next.js 15 dashboard, an Android field app, and a website/catalogue surface. This file is the project-level entry point for Claude/TPO work. It is documentation only; it does not change application behaviour.

## 1. Product in one paragraph

Field engineers capture centre visits, unknown equipment/models, material usage and visit evidence from Android. The backend extracts/validates submissions, routes centre proposals and service tickets through approval, tracks inventory movements and holds against stock locations, issues service reports, and exposes commercial quotation/PO/release workflows with a finance handoff export. The dashboard is the internal operations console for approvals, tickets, inventory, centres, reports, master data and administration. The website/catalogue projection is planned (R3) and not implemented.

## 2. Repository map

| Path | Role |
|---|---|
| `backend/` | FastAPI + SQLAlchemy + Alembic service (`app/api/v1`, `app/services`, `app/db/models`, `app/api_schemas`, `app/security`). Pytest in `backend/tests/`. |
| `dashboard/` | Next.js App Router dashboard (server components + server actions + BFF route handlers). `app/(app)/` = internal pages; `app/api/` = binary/export proxies; `infrastructure/` = auth/API/OIDC/session; `domain/` = types + zod schemas; `components/` = UI; `lib/` = formatting/filter helpers. |
| `android/` | Field app; not the subject of the dashboard audit. |
| `contracts/` | Frozen OpenAPI fragments per module (`contracts/openapi/*.yaml`) and event contracts. |
| `docs/` | BRDs, delta HLD/LLD/addenda, SDLC backlog/defects/reviews, OpenAPI snapshot (`docs/openapi.json`). |
| `architecture/` | Table ownership, module boundaries, API contract registry. |
| `scripts/` | Contract/boundary/PII/doc-count checks and their tests (`scripts/tests/`). |
| `deploy/` | Local Docker dev stack, Helm, observability configs. No root `Makefile`; run per-folder commands. |

Top-level docs to read before product decisions:

- `README.md` — run/quick-start overview.
- `docs/build-brds/01_Dashboard_BRD_v1.0.md` — **approved baseline**, do not edit in place.
- `docs/build-brds/delta/01_Dashboard_Delta_HLD_v1.0.md` / `01_Dashboard_Delta_LLD_v1.0.md` — dashboard delta design (treat status labels as a point-in-time snapshot; verify code).
- `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md` — independent PO addendum for misleading/unintended behaviour and rectified target workflows.
- `docs/audit/dashboard-functional-audit.md` — live as-built dashboard audit at `HEAD e7bd264`.
- `docs/audit/materials-menu-workflow-exercises.md` — interactive real-time Materials menu workflow exercises (M-01–M-14) with pass/fail evidence sheet.
- `docs/build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md` — Materials → Inventory PO+UX master spec v1.1 (personas/devices, role matrix, movement taxonomy, journeys, screens S1–S13, UAT, migration); per-issue standalone docs in `docs/build-brds/delta/materials-inventory-workflow/` (index `00_Index_v1.0.md`, issues `MW-01`–`MW-20`, resolved decisions `DEC-01`–`DEC-10`).
- `docs/sdlc/pending-functional-tasks.md` — T1–T14 status (T1–T9/T14 DONE; T10–T13 NOT STARTED).
- `docs/sdlc/23-defect-register.md` — backend defect register (read current-state sections §6–§8; do not re-file fixed defects).
- `docs/sdlc/brd-traceability-audit-2026-12-13.md` — FR/NFR/UAT traceability snapshot.
- `docs/build-brds/delta/25_Dashboard_Session_BFF_Spec_v1.0.md`, `27_Threat_Model_v1.0.md`, `06_Production_Readiness_Control_Book_v1.0.md` — BFF/session/security constraints.

## 3. Stack and commands

### Backend (`backend/`)

- Python 3.12, FastAPI, SQLAlchemy, Alembic, Pydantic v2, PyJWT/JWKS, pytest.
- Run from `backend/`: `pytest -q` (or `python -m pytest tests -q`). Environment setup is in `backend/README.md` and `deploy/local/`.
- Route mounts are in `backend/app/api/v1/__init__.py`: public `/v1/auth`; everything else is behind `require_client` and split across `identity`, `submissions` + `attachments`, `addresses`, `centres`, `change_requests`, `masters`, `tickets`, `commercial`, `inventory`, `iam`, `reports`, `exports`.

### Dashboard (`dashboard/`)

- Next.js 15.5 App Router, React 19, TypeScript, jose, zod 4, vitest, Playwright, ESLint.
- Run from `dashboard/`: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e`, `npm run smoke`, `npm run smoke:local`.
- No `middleware.ts` / `proxy.ts`: page guards are per-page `requireRole(...)` calls; all server actions repeat the role gate. Layout only calls `requireSession()`.

### Repo checks (root)

- `python3 scripts/check_openapi_contract.py --strict`
- `python3 scripts/check_api_contract_registry.py`
- `python3 scripts/check_architecture_boundaries.py --strict-modules`
- `python3 scripts/check_pii.py --all`
- `python3 scripts/check_contract_parity.py`
- `python3 scripts/update_doc_counts.py --check` / `--write`
- `python3 scripts/generate_service_openapi.py --check`

Last recorded baseline in `docs/sdlc/pending-functional-tasks.md` (2026-12-13) was 410 backend / 165 script tests, OpenAPI 97 paths / 123 operations / 162 schemas; re-run rather than trusting stale counts.

## 4. Auth, roles and scope model

### Dashboard session

- `dashboard/infrastructure/auth.ts` verifies the HTTP-only `anita_session` JWT with `jose.jwtVerify` against `DASHBOARD_SESSION_SECRET ?? JWT_SECRET`; accepts issuers `JWT_ISSUER ?? "anita-field-service"` and `DASHBOARD_SESSION_ISSUER ?? "anita-dashboard"`.
- `requireSession()` redirects to `/login`; `requireRole(allowed)` redirects to `/no-access` if no role matches. Role claims come from the token; backend re-reads roles from DB on API calls.
- Cookie options are in `session-policy.ts`: `SESSION_ABSOLUTE_SECONDS = 8h`, `SESSION_IDLE_SECONDS = 30m` (defined but **not enforced anywhere**).
- Login: password mode posts `/v1/auth/login`; OIDC mode uses `/auth/callback` with PKCE/state/nonce, mints a dashboard session and stores the IdP access token in `IDP_TOKEN_COOKIE`.

### BFF identity modes

- `dashboard/infrastructure/api.ts`: `BFF_IDENTITY_MODE` defaults to `service_key` (`X-Service-Key` + `X-Actor-Phone`). `workload_identity` sends a 5-minute HS256 workload JWT or OIDC client-credentials token in `Authorization`, plus `X-Actor-Id` and optional `X-User-Token` (present-both).
- `backend/app/api/deps.py`: `require_client` accepts a valid service key (when enabled), an app user JWT, or a verified workload token. A verified workload token is represented as `ClientAuth(kind="service")`; actor resolution for writes happens later in `resolve_actor()` from `X-Actor-Id`/`X-Actor-Phone` or `X-User-Token`.
- **Critical audit consequence:** read routes that branch on `auth.kind == "service"` (tickets, commercial register, change requests, reports/exports, file downloads) get unrestricted scope when called through the dashboard BFF, because the BFF is a service/workload caller and most read handlers do not call `resolve_actor()`. See audit findings `AUD-01` and `AUD-02`.

### Role sets (dashboard mirrors backend)

| Constant | Roles | Used for |
|---|---|---|
| `APPROVER_ROLES` | `reporting_manager`, `master_data_admin`, `system_admin` | `/queue`, `/commercial*`, centre change-request decisions |
| `TICKET_APPROVER_ROLES` | `reporting_manager`, `system_admin` | `/tickets`, `/tickets/[id]`, service report actions |
| `INVENTORY_ROLES` | `inventory_user`, `master_data_admin`, `system_admin` | `/inventory*` and material transaction decisions |
| `MASTER_DATA_ROLES` / `MODEL_REVIEW_ROLES` | `master_data_admin`, `system_admin` | `/admin/materials`, `/admin/models`, `/admin/service-types`, `/equipment/review` |
| `SYSTEM_ADMIN_ROLES` | `system_admin` | `/admin/users`, `/admin/teams`, `/admin/config` |
| `REPORT_VIEW_ROLES` | `reporting_manager`, `master_data_admin`, `system_admin`, `inventory_user` | `/reports`, `/api/exports/[kind]` |
| `INTERNAL_ROLES` | all approver/ticket roles + `inventory_user`, `website_admin` | `/centres`, `/centres/[id]`, `/submissions/[id]` |

Backend nuance:
- `require_approver_or_service` = `APPROVER_ROLES` (includes master_data for centres, not tickets).
- `require_inventory_or_service` = `INVENTORY_ROLES` — backend allows `inventory_user` to mutate materials, but `/admin/materials` UI excludes them.
- `POST /v1/models` uses `require_approver_or_service`, while `PATCH /v1/models/{id}` uses `require_master_data_or_service` even though no dashboard create UI exists.
- `require_master_data_or_service` / `require_system_admin_or_service` bypass role checks for `auth.kind == "service"`.

### Role leakage in navigation

`dashboard/components/NavLinks.tsx` renders the base links `/queue`, `/tickets`, `/commercial`, `/inventory`, `/centres` for **every** authenticated role; reports/master/system links are role-filtered. Hiding a nav link is not a security control — server page gates still reject direct URLs.

## 5. Key domain invariants and lifecycle facts

- **Centre proposal/change request**: pending → approve/return/reject. Return requires a non-blank comment server-side (`services/centres.py .decide`); approve creates/updates the centre and address/version; change request API for centres exists (`POST /v1/centres/{id}/change-requests`), no dashboard UI. Contact verification API exists (`GET/POST /v1/centres/{id}/contact-verification`, `POST .../verify`), no dashboard UI.
- **Ticket**: created `pending_approval` (or `approved` when service type doesn't require approval); decision `approve|reject|return`; `PATCH /v1/tickets/{id}/status` rejects direct `completed` and illegal moves; completion is via `POST /v1/tickets/{id}/complete` with outcome (`complete|incomplete|under_observation|parts_awaited`), completion notes, optional reason/follow-up. Dashboard displays job outcome if present but has no UI to set it. No assignment/reassignment endpoint exists.
- **Ticket scope**: ticket list/detail/decisions are team/assigned-manager scoped when the caller is an app user; becomes global for a workload/service caller (see BFF issue). Ticket rejects do **not** require a comment in the backend, only the dashboard client/action checks it; centre returns do.
- **Inventory/materials**: movement ledger has proposed → approved/rejected; approval applies signed quantity to balance and condition buckets in the same transaction. Negative projected stock is blocked with `NEGATIVE_STOCK_BLOCKED` unless `allow_negative=true` + nonblank `override_reason` by an override-authorised role (`inventory_user`/`system_admin`; service always). Dashboard decision form has no override/negative fields. Holds reserve stock (reduce `available`, not `on_hand`). `unit_price_minor` is accepted by backend material create/update and returned in `MaterialOut`, but the admin UI has no sale-price field.
- **Commercial**: backend has quote create/update/issue/accept/reject/amend/PDF/send, PO create/update/approve, releases/reverse, approval rules/delegations/inbox/decisions, register filters and finance export/outbox. Dashboard surfaces only register (status/po_status + cursor), approvals inbox + decide, and read-only finance export/outbox. No quote/PO creation/edit/release UI; no finance role exists (`RoleCode` has 6 roles).
- **Reports/exports**: `/reports` has Visits and Materials tabs with date/district/status or transaction_type/status filters; exports are CSV/JSON via `/api/exports/[kind]` with an allow-list of 11 filters, private/no-store/nosniff. Backend caps 500 rows (reports) / 10,000 (exports), audits views/exports, and scopes app-user callers (own/team/admin; inventory sees all materials). Service/workload callers get global scope (`report_scope` returns admin). No ticket/quotation/PO/service-report/engineer reports, no PDF/Excel, no on-screen totals.
- **Service reports**: `GET /tickets/{id}/service-report`, PDF generate/download, signed-copy upload/download, amend, versions list exist. Dashboard shows report number/version/PDF status/signed copy, download/regenerate/upload/amend. Contract (`ServiceReportOut`) has no signatures, replacement photos or missing-evidence fields. `ServiceReportVersionOut` exists but no UI.
- **Master data**: materials/models/service-types have admin pages; models lack create UI; equipment list/history and review queue: review queue exists (`/equipment/review`), equipment detail/history page does not. `GET /v1/admin/config` is read-only env-authoritative (T14 Option B).
- **Missing whole modules**: `/audit`, `/admin/import`, `/catalogue`, `/notifications`, `/billing`, `/quotes`, `/quotes/[id]`, `/purchase-orders`, `/inventory/materials`, `/inventory/availability`, equipment list/detail. Some have backend APIs (quotes/PO, equipment, centre change requests/contact verification); others have no API or are decisions.

## 6. Documentation conventions and guardrails

- **Approved BRD v1.0 is source of record; never overwrite it.** Capture audit/PO deltas in `docs/build-brds/delta/` with a numbered addendum and cross-reference the audit.
- Do not duplicate defects already in `docs/sdlc/23-defect-register.md` or tasks in `pending-functional-tasks.md`; map new findings to existing DB/FR/T/defect IDs.
- Distinguish live-code facts from BRD/LLD claims. LLD status labels and README claims can be stale.
- For documentation-only audit requests: create/modify docs under `.claude/skills/`, `CLAUDE.md`, `docs/audit/`, `docs/build-brds/delta/`; do not touch app code.
- All UI actions are Next server actions; always check both the page `requireRole` and the action `requireRole`, plus backend gate. A UI-only validation is not a backend rule.
- BFF proxies: `/api/attachments/[id]`, `/api/materials/[id]/image`, `/api/service-reports/...` check only `getSession()`; `/api/exports/[kind]` checks `REPORT_VIEW_ROLES`; `/api/commercial/finance-export` checks `APPROVER_ROLES`. Only exports/finance proxy set private/no-store/nosniff. `fetchAttachmentContent`/`fetchServiceReportFile` omit actor forwarding, leaving backend in service context (record-level scope bypass; tracked in DISC-032/T-03 and audit `AUD-02`).
- Smoke/E2E and contract checks are point-in-time evidence; run before release claims.

## 7. Skills

Load the matching skill from `.claude/skills/<name>/SKILL.md` before working in that area:

| Skill | When to use |
|---|---|
| `tpo-product-delivery` | Turning BRD/LLD/backlog into product decisions, audits, acceptance criteria, scope/priority calls. |
| `dashboard-nextjs-bff` | Any dashboard page/action/proxy/session/nav change or review; Next.js App Router + BFF contracts. |
| `backend-fastapi-domain` | FastAPI routes/services/schemas/domain rules, lifecycle, idempotency, audit trail. |
| `inventory-materials` | Materials, stock locations, holds, ledger, negative-stock override, availability/barcode. |
| `commercial-mod04` | Quotations, POs, releases, approval chains/delegations, register, finance handoff/export. |
| `completion-service-reports` | Ticket completion/job status, verification, feedback, service report PDF/signed copy/amend. |
| `security-rbac-identity` | Role sets, route guards, BFF identity, actor scoping, attachment/export authorisation, session policy. |
| `centre-master-data-reports` | Centres/submissions/equipment/models/service-types, change requests/contact verification, reports/exports. |
| `audit-methodology` | Running a repeatable as-built audit with independent second-pass verification and traceability mapping. |

## 8. Known audit anchors (as of the 2026-12-19 audit)

- Live audit: `docs/audit/dashboard-functional-audit.md` (findings `AUD-01`–`AUD-18`).
- PO rectification addendum: `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md` (principles `MP-01`–`MP-14`, target workflows `WF-*`).
- Prior traceability: `docs/sdlc/brd-traceability-audit-2026-12-13.md`; defect register `docs/sdlc/23-defect-register.md`; pending tasks T1–T14.
