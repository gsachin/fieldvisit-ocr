# Anita Field Service Platform — Low-Level Design

| | |
|---|---|
| Version | 1.0 |
| Date | 1 November 2026 |
| Status | Approved for implementation, steps 1–2 |
| Related | [`hld.md`](hld.md), [`brd-traceability.md`](brd-traceability.md) |

This document is the implementation contract. Where the HLD names a component, this document
names the file, table, column, endpoint, payload and test. Items marked **S1** belong to step 1
(foundation), **S2** to step 2 (centre capture), **L** to later steps.

## 1. Repository layout

Target layout. Existing extraction modules remain in place during the transition and are marked
frozen; they are imported by the new services rather than copied.

```
backend/
  app/
    main.py                     # app factory, lifespan, router mounting
    config.py                   # Settings
    auth.py                     # legacy bearer (frozen)
    rate_limit.py               # in-process limiter (frozen)
    storage.py                  # legacy VisitStore (frozen)
    llm.py                      # OpenAI-compatible client (extended, S1)
    prompt.py                   # legacy card prompt (frozen)
    schemas.py                  # legacy card schemas (frozen)
    validation.py               # legacy card validation (frozen)

    db/                         # S1
      __init__.py
      base.py                   # Base, naming convention, JSON type
      session.py                # engine, SessionLocal, get_db
      models/
        __init__.py
        identity.py             # users, roles, user_roles, teams, team_members
        intake.py               # submissions, attachments
        master.py               # addresses, centres, centre_change_requests, models, equipment
        service.py              # service_types, tickets, ticket_events, verification_codes
        inventory.py            # materials, inventory_transactions
        control.py              # approval_rules, notifications_outbox, audit_log, idempotency_keys

    api_schemas/                # Pydantic API models, S2
      common.py
      identity.py
      submissions.py
      extraction.py
      addresses.py
      centres.py

    api/
      deps.py                   # service auth, actor, db, pagination
      errors.py                 # problem+json, error codes
      idempotency.py            # begin/finish helpers
      v1/
        __init__.py             # APIRouter aggregation
        identity.py
        submissions.py
        extraction.py
        addresses.py
        centres.py
        change_requests.py
        notifications.py        # L
        tickets.py              # L
        inventory.py            # L
        admin.py                # L

    services/
      audit.py
      identity.py
      submissions.py
      extraction.py
      addresses.py
      matching.py
      centres.py
      change_requests.py
      notifications.py          # L
      tickets.py                # L
      inventory.py              # L

    extraction/                 # S2
      centre_prompt.py
      centre_schema.py
      centre_validation.py

    integrations/
      ocr/base.py, passthrough.py, paddle.py
      geocoding/base.py, null.py, nominatim.py
      storage/base.py, local.py

  migrations/                   # Alembic, S1
    env.py
    script.py.mako
    versions/0001_initial.py
  alembic.ini
  tests/
    conftest.py                 # S1 fixtures
    test_api.py                 # legacy, stays green
    test_contract_parity.py     # legacy
    test_identity.py            # S2
    test_auth.py                # S3
    test_submissions.py         # S2
    test_centre_extraction.py   # S2
    test_matching.py            # S2
    test_centres.py             # S2
    test_idempotency.py         # S2
    test_addresses.py           # S2
```

Dashboard (S3):

```
dashboard/
  app/
    layout.tsx, globals.css, icon.svg
    login/page.tsx, login/actions.ts
    (app)/layout.tsx            # session guard and sidebar
    (app)/queue/page.tsx
    (app)/queue/[id]/page.tsx, actions.ts
    (app)/submissions/[id]/page.tsx
    (app)/centres/page.tsx, (app)/centres/[id]/page.tsx
    (app)/no-access/page.tsx
    api/attachments/[id]/route.ts   # authenticated attachment proxy
  components/                    # Badge, pill, diff table, evidence, decision form
  lib/api.ts                     # server-side API client with service key
  lib/auth.ts                    # JWT cookie verification and role gates
  lib/format.ts, lib/types.ts
  scripts/smoke.mjs              # browser smoke test
```

Legacy routes `/v1/extract` and `/v1/visits` stay mounted and deprecated until the centre slice is
verified. They use the old bearer token; new routes use the service key. New code never imports
`VisitStore`.

## 2. Runtime configuration

Added to `Settings`:

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./data/anita.db` | SQLAlchemy URL; Postgres in production |
| `AUTO_CREATE_TABLES` | `true` in development, `false` otherwise | Dev/test bootstrap; production uses Alembic |
| `AUTO_ACTIVATE_REGISTRATION` | `true` in the pilot | New accounts become active immediately; set `false` for controlled verification |
| `SERVICE_API_KEY` | `dev-service-key-change-me` | Dashboard BFF shared secret; never shipped in the app |
| `REQUIRE_SERVICE_AUTH` | `true` | Disable only in local tests |
| `ACTOR_PHONE_HEADER` | `X-Actor-Phone` | Trusted actor identity from an authenticated caller |
| `OCR_PROVIDER` | `passthrough` | `passthrough` or `paddle` |
| `OCR_MAX_BYTES` | `10485760` | Upload cap |
| `OCR_LANGUAGES` | `en,hi,mr` | Provider hint |
| `GEOCODER_PROVIDER` | `null` | `null` or `nominatim` |
| `GEOCODER_USER_AGENT` | `anita-field-service` | Nominatim policy requirement |
| `ATTACHMENT_DIR` | `data/attachments` | Local storage root |
| `IDEMPOTENCY_TTL_HOURS` | `72` | Replay window |
| `MATCH_THRESHOLD` | `0.55` | Candidate cut-off |
| `MATCH_LIMIT` | `5` | Candidates returned |
| `MANDATORY_CENTRE_FIELDS` | `centre_name,phones,address.line1,address.pin,address.district` | Configurable completion gate |
| `JWT_SECRET` | `dev-jwt-secret-change-me` | Signs dashboard sessions; must match the dashboard |
| `JWT_ISSUER` | `anita-field-service` | Token issuer claim |
| `JWT_TTL_MINUTES` | `480` | Session lifetime |
| `LOGIN_RATE_LIMIT_PER_MINUTE` | `10` | Login attempts per phone per minute |

`DATABASE_URL` accepts `postgresql+psycopg://user:pass@host/db`. SQLite is supported for tests and
single-user development only.

## 3. Database schema

Conventions: UUID primary keys, `timestamptz` timestamps in UTC, `JSONB` on PostgreSQL and `JSON`
on SQLite, soft state via status columns, no hard deletes for master data. Every table has
`created_at`; mutable tables also have `updated_at`.

### 3.1 Identity

**users**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| phone | VARCHAR(20) | UNIQUE NOT NULL, E.164 |
| name | VARCHAR(200) | NOT NULL |
| email | VARCHAR(320) | UNIQUE NULL |
| employee_code | VARCHAR(50) | UNIQUE NULL |
| password_hash | VARCHAR(255) | NULL, Argon2id |
| status | VARCHAR(24) | NOT NULL, default `pending_verification` |
| created_at / updated_at / last_login_at | TIMESTAMPTZ | |
| Indexes | phone, status | |

**roles** — id UUID PK, code VARCHAR(40) UNIQUE, label VARCHAR(100).
Seeded: `field_visitor`, `reporting_manager`, `master_data_admin`, `inventory_user`,
`website_admin`, `system_admin`.

**user_roles** — id UUID PK, user_id FK users, role_id FK roles, UNIQUE(user_id, role_id).

**teams** — id UUID PK, name VARCHAR(120), manager_user_id FK users NULL, created_at.

**team_members** — team_id FK teams, user_id FK users, PK(team_id, user_id).

### 3.2 Intake

**submissions**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| message_id | VARCHAR(128) | UNIQUE NOT NULL |
| sender_phone | VARCHAR(20) | NOT NULL |
| user_id | UUID | FK users NULL |
| kind | VARCHAR(20) | NOT NULL: centre, equipment, material, feedback |
| status | VARCHAR(20) | NOT NULL, default `received` |
| raw_ocr | TEXT | NULL |
| ocr_confidence | NUMERIC(5,4) | NULL |
| extraction | JSONB | NULL |
| warnings | JSONB | NOT NULL, default `[]` |
| auto_fixes | JSONB | NOT NULL, default `[]` |
| missing_fields | JSONB | NOT NULL, default `[]` |
| location_lat / location_lon | NUMERIC(9,6) | NULL |
| location_accuracy | NUMERIC(8,2) | NULL |
| location_shared_at | TIMESTAMPTZ | NULL |
| captured_at | TIMESTAMPTZ | NULL |
| received_at | TIMESTAMPTZ | NOT NULL, default now |
| updated_at | TIMESTAMPTZ | NOT NULL |
| Indexes | sender_phone, status, received_at | |

**attachments**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| submission_id | UUID | FK submissions NULL |
| ticket_id | UUID | FK tickets NULL |
| kind | VARCHAR(30) | NOT NULL |
| storage_key | VARCHAR(255) | NOT NULL |
| sha256 | CHAR(64) | NOT NULL |
| mime | VARCHAR(100) | NOT NULL |
| size_bytes | BIGINT | NOT NULL |
| original_filename | VARCHAR(255) | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |
| Indexes | submission_id, ticket_id, sha256 | |

### 3.3 Master data

**addresses**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| line1 | VARCHAR(255) | NOT NULL |
| line2 | VARCHAR(255) | NULL |
| locality | VARCHAR(120) | NULL |
| district | VARCHAR(120) | NULL |
| state | VARCHAR(120) | NULL |
| pin | VARCHAR(10) | NULL, CHECK 6 digits when present |
| post_office | VARCHAR(120) | NULL |
| post_office_name | VARCHAR(120) | NULL |
| latitude / longitude | NUMERIC(9,6) | NULL |
| source | VARCHAR(30) | NOT NULL: ocr, geocoder, manual |
| verification_status | VARCHAR(20) | NOT NULL, default `unverified` |
| created_at / updated_at | TIMESTAMPTZ | |
| Indexes | pin, district, (latitude, longitude) | |

**centres**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| centre_name | VARCHAR(200) | NOT NULL |
| centre_code | VARCHAR(60) | UNIQUE NULL |
| owner_name | VARCHAR(200) | NULL |
| contact_name | VARCHAR(200) | NULL |
| phones | JSONB | NOT NULL, default `[]` |
| address_id | UUID | FK addresses NOT NULL |
| latitude / longitude | NUMERIC(9,6) | NULL |
| services | JSONB | NOT NULL, default `[]` |
| working_hours | VARCHAR(200) | NULL |
| status | VARCHAR(20) | NOT NULL, default `active` |
| source_submission_id | UUID | FK submissions NULL |
| version | INTEGER | NOT NULL, default 1 |
| approved_at | TIMESTAMPTZ | NOT NULL |
| approved_by | UUID | FK users NULL |
| created_at / updated_at | TIMESTAMPTZ | |
| Indexes | lower(centre_name), address_id, status, centre_code | |

**centre_change_requests**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| centre_id | UUID | FK centres NULL; NULL only when kind=create |
| kind | VARCHAR(20) | NOT NULL: create, update, merge |
| previous_values | JSONB | NULL |
| proposed_values | JSONB | NOT NULL |
| reason | TEXT | NULL |
| requester_user_id | UUID | FK users NOT NULL |
| submission_id | UUID | FK submissions NULL |
| status | VARCHAR(20) | NOT NULL, default `pending` |
| reviewer_user_id | UUID | FK users NULL |
| decision_comment | TEXT | NULL |
| decided_at | TIMESTAMPTZ | NULL |
| created_at / updated_at | TIMESTAMPTZ | |
| Indexes | status, centre_id, requester_user_id, created_at | |

**models**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| product_code | VARCHAR(80) | UNIQUE NOT NULL |
| name | VARCHAR(200) | NOT NULL |
| brand | VARCHAR(120) | NULL |
| family | VARCHAR(120) | NULL |
| active | BOOLEAN | NOT NULL, default true |
| public_description | TEXT | NULL |
| website_published | BOOLEAN | NOT NULL, default false |
| created_at / updated_at | TIMESTAMPTZ | |

**equipment**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| centre_id | UUID | FK centres NOT NULL |
| make | VARCHAR(120) | NULL |
| model_id | UUID | FK models NULL |
| model_text | VARCHAR(200) | NULL, manual entry when unmatched |
| serial_number | VARCHAR(120) | NULL, indexed but not unique |
| asset_ref | VARCHAR(120) | NULL |
| status | VARCHAR(20) | NOT NULL, default `active` |
| install_date / warranty_until | DATE | NULL |
| metadata | JSONB | NOT NULL, default `{}` |
| created_at / updated_at | TIMESTAMPTZ | |

Serial uniqueness is deliberately not enforced: BRD open question 7 has not been answered.
Duplicate serials raise a master-data warning.

### 3.4 Service

**service_types** — id UUID PK, code VARCHAR(40) UNIQUE, label VARCHAR(120), active BOOLEAN,
requires_approval BOOLEAN, checklist JSONB default `[]`, created_at, updated_at.
Seeded: `amc`, `preventive`, `ad_hoc`, `breakdown`, `business_development`, `other`.

**tickets**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| code | VARCHAR(32) | UNIQUE NOT NULL, `TKT-{YYYY}-{8 hex}` |
| centre_id | UUID | FK centres NOT NULL |
| equipment_id | UUID | FK equipment NULL |
| visitor_user_id | UUID | FK users NOT NULL |
| service_type_id | UUID | FK service_types NOT NULL |
| status | VARCHAR(30) | NOT NULL, default `draft` |
| approval_state | VARCHAR(20) | NOT NULL, default `not_required` |
| manager_user_id | UUID | FK users NULL |
| location_lat / location_lon / location_accuracy | | NULL |
| summary / completion_notes | TEXT | NULL |
| feedback_rating | SMALLINT | NULL, CHECK 1–5 |
| feedback_text | TEXT | NULL |
| created_at / submitted_at / approved_at / started_at / completed_at / cancelled_at | TIMESTAMPTZ | |
| Indexes | centre_id, visitor_user_id, status, manager_user_id, created_at | |

**ticket_events** — id UUID PK, ticket_id FK NOT NULL, event_type VARCHAR(30) NOT NULL,
from_status / to_status VARCHAR(30) NULL, actor_user_id FK users NULL, comment TEXT NULL,
payload JSONB default `{}`, created_at. Index (ticket_id, created_at).

**verification_codes** — id UUID PK, ticket_id FK UNIQUE NOT NULL, centre_id FK NOT NULL,
code_hash VARCHAR(255) NOT NULL, expires_at TIMESTAMPTZ NOT NULL, attempts INTEGER default 0,
max_attempts INTEGER default 5 (CHECK 1–10; ADR-013), verified_at TIMESTAMPTZ NULL,
result VARCHAR(20) NULL, created_at.

### 3.5 Inventory

**materials** — id UUID PK, code VARCHAR(80) UNIQUE NOT NULL, name VARCHAR(200) NOT NULL,
unit VARCHAR(20) NOT NULL, active BOOLEAN default true, default_stock_location VARCHAR(120) NULL,
created_at, updated_at.

**inventory_transactions**

| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| material_id | UUID | FK materials NOT NULL |
| ticket_id | UUID | FK tickets NULL |
| transaction_type | VARCHAR(20) | NOT NULL: used, damaged, returned, replaced, adjustment |
| quantity | NUMERIC(12,3) | NOT NULL, CHECK > 0 |
| unit | VARCHAR(20) | NOT NULL |
| reason | TEXT | NULL |
| evidence_attachment_id | UUID | FK attachments NULL |
| status | VARCHAR(20) | NOT NULL, default `proposed` |
| submitted_by | UUID | FK users NOT NULL |
| approved_by | UUID | FK users NULL |
| approved_at | TIMESTAMPTZ | NULL |
| stock_location | VARCHAR(120) | NULL |
| created_at / updated_at | TIMESTAMPTZ | |
| Indexes | material_id, ticket_id, status, created_at | |

### 3.6 Control

**approval_rules** — id UUID PK, service_type_id FK service_types NULL, condition JSONB NOT NULL
default `{}`, approver_role VARCHAR(40) NOT NULL, priority INTEGER default 100, active BOOLEAN
default true, created_at, updated_at.

**notifications_outbox** — id UUID PK, phone VARCHAR(20) NOT NULL, template_key VARCHAR(80) NOT NULL,
payload JSONB NOT NULL default `{}`, status VARCHAR(20) NOT NULL default `pending`, attempts INTEGER
default 0, next_attempt_at TIMESTAMPTZ NULL, created_at, sent_at TIMESTAMPTZ NULL.
Index (status, next_attempt_at).

**audit_log** — id UUID PK, entity VARCHAR(60) NOT NULL, entity_id UUID NOT NULL,
action VARCHAR(40) NOT NULL, actor_user_id FK users NULL, request_id VARCHAR(64) NULL,
before JSONB NULL, after JSONB NULL, created_at. Index (entity, entity_id), created_at.

**idempotency_keys** — scope VARCHAR(80) NOT NULL, key VARCHAR(128) NOT NULL,
request_hash CHAR(64) NOT NULL, response_status INTEGER NOT NULL, response_body JSONB NOT NULL,
created_at, expires_at. PK(scope, key). Index expires_at.

### 3.7 Enumerations

| Enum | Values |
|---|---|
| UserStatus | pending_verification, active, suspended |
| RoleCode | field_visitor, reporting_manager, master_data_admin, inventory_user, website_admin, system_admin |
| SubmissionKind | centre, equipment, material, feedback |
| SubmissionStatus | received, extracted, corrected, proposed, rejected |
| DocumentType | centre_card, nameplate, material_slip |
| AttachmentKind | centre_photo, serial_photo, material_slip, completion_evidence, other |
| AddressVerification | unverified, suggested, confirmed |
| CentreStatus | active, inactive, merged |
| ChangeRequestKind | create, update, merge |
| ChangeRequestStatus | pending, approved, rejected, returned |
| TicketStatus | draft, submitted, pending_approval, approved, in_progress, awaiting_information, completed, rejected, cancelled |
| ApprovalState | not_required, pending, approved, rejected, returned |
| InventoryTxnType | used, damaged, returned, replaced, adjustment |
| InventoryTxnStatus | proposed, approved, rejected |
| NotificationStatus | pending, sent, failed |

Enums are stored as `VARCHAR` with CHECK constraints (`native_enum=False`) so SQLite and
PostgreSQL behave identically and migrations stay simple.

## 4. API conventions

### 4.1 Headers

| Header | Required | Purpose |
|---|---|---|
| `X-Service-Key` | service clients | Dashboard BFF and admin authentication |
| `Authorization` | app clients | `Bearer <JWT>` from `POST /v1/auth/login` |
| `X-Actor-Phone` | service clients only | Trusted actor phone for admin/BFF impersonation |
| `Idempotency-Key` | all POST/PATCH/DELETE except read-only POSTs | Replay protection |
| `X-Request-ID` | optional | Echoed; generated when absent |

`X-Actor-Phone` is trusted only because `X-Service-Key` authenticated the caller. App requests
resolve the actor from the JWT; they never send the service key. If an app request includes a body
phone, it must match the token user. The API never accepts an actor from an unauthenticated request.

### 4.2 Idempotency

- Scope = route operation name, for example `submissions.create`.
- Request hash = SHA-256 of the canonical JSON body.
- Same key + same hash → stored response replayed with header `Idempotent-Replay: true`.
- Same key + different hash → `409 IDEMPOTENCY_CONFLICT`.
- Missing key on a required route → `400 IDEMPOTENCY_KEY_REQUIRED`.
- Rows expire after `IDEMPOTENCY_TTL_HOURS`; a cleanup job removes them (L).

### 4.3 Errors

`Content-Type: application/problem+json`.

```json
{
  "type": "https://anita.local/problems/validation",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_FAILED",
  "detail": "One or more fields are invalid.",
  "fields": [{"field": "phone", "message": "Use E.164 format, e.g. +919876543210."}],
  "allowed_actions": ["correct_fields"],
  "request_id": "c0ffee..."
}
```

`allowed_actions` tells the app what to offer next. `fields` is present only for field errors.

### 4.4 Pagination

`?limit=50&cursor=...`; response `{"items": [...], "next_cursor": "..."}`. Cursor is
base64(`created_at|id`) and is opaque to clients.

### 4.5 Time and money

UTC ISO 8601. Money is not stored in steps 1–2. When introduced, it is minor units plus currency.
Quantities are `numeric(12,3)`.

## 5. Endpoint catalogue — steps 1–5

| Method | Path | Auth | Idempotent | Purpose | BRD |
|---|---|---|---|---|---|
| POST | `/v1/auth/login` | public | optional | App/dashboard sign-in; returns a JWT session | §4, NFR-01 |
| GET | `/v1/auth/me` | bearer | — | Resolve the current session user | FR-002 |
| POST | `/v1/users/resolve` | service | optional | Resolve phone to user and roles | FR-002 |
| POST | `/v1/users/register` | service | required | Controlled registration | FR-002 |
| GET | `/v1/users/{id}` | service | — | User detail | FR-002 |
| POST | `/v1/submissions` | client | required | Create intake record | FR-001, FR-003, FR-004 |
| GET | `/v1/submissions/{id}` | client | — | Submission with extraction state | FR-007, FR-008 |
| PATCH | `/v1/submissions/{id}` | client | required | Apply user corrections | FR-007 |
| GET | `/v1/submissions/{id}/attachments` | client | — | List evidence for a submission | FR-003 |
| POST | `/v1/submissions/{id}/attachments` | client | required | Upload evidence | FR-003, FR-013 |
| GET | `/v1/attachments/{id}` | client | — | Attachment metadata | FR-003 |
| GET | `/v1/attachments/{id}/content` | client | — | Authorised content | FR-003 |
| POST | `/v1/submissions/{id}/extract` | client | required | OCR + LLM centre or nameplate extraction | FR-006, FR-014 |
| POST | `/v1/address/resolve` | client | optional | Reverse geocode / normalise address | FR-005, FR-011 |
| POST | `/v1/centres/match` | client | optional | Duplicate candidates with scores | FR-009 |
| POST | `/v1/centres/proposals` | client | required | Propose a new centre | FR-008, FR-010 |
| GET | `/v1/centres` | client | — | Approved centre list/search | FR-012 |
| GET | `/v1/centres/{id}` | client | — | Approved centre detail | FR-012 |
| POST | `/v1/centres/{id}/change-requests` | client | required | Propose an update | FR-010 |
| GET | `/v1/change-requests` | service/approver | — | Review queue | FR-020 |
| GET | `/v1/change-requests/{id}` | service/approver | — | Proposal detail with before/after | FR-010 |
| POST | `/v1/change-requests/{id}/decision` | service/approver | required | Approve, reject, return | FR-010, FR-020 |
| GET | `/v1/service-types` | client | — | Active service purposes and checklists | FR-017 |
| GET | `/v1/models` | client | — | Search active models | FR-015, FR-016 |
| POST | `/v1/models` | approver/service | — | Create a model master record | FR-016 |
| GET | `/v1/equipment` | client | — | List equipment, optionally by centre | FR-013, FR-015 |
| POST | `/v1/equipment` | client | required | Register equipment at an approved centre | FR-013, FR-015 |
| GET | `/v1/equipment/{id}` | client | — | Equipment detail | FR-013 |
| POST | `/v1/tickets` | client | required | Create a ticket; evaluates approval rules | FR-018, FR-019 |
| GET | `/v1/tickets` | client | — | Own tickets for field users; all for approvers | FR-018, FR-022 |
| GET | `/v1/tickets/{id}` | client | — | Ticket with event history | FR-018, FR-022 |
| PATCH | `/v1/tickets/{id}/status` | client | required | Lifecycle transition | FR-022 |
| POST | `/v1/tickets/{id}/decision` | approver/service | required | Approve, reject or return | FR-019–FR-021 |
| GET / POST | `/v1/tickets/{id}/attachments` | client | list — / upload required | Ticket evidence (material slip, completion) | FR-023, FR-028 |
| GET / POST | `/v1/tickets/{id}/materials` | client | list — / create required | Material line items | FR-024 |
| GET / POST | `/v1/tickets/{id}/verification` | client | status — / issue — | Owner-code status or issue | FR-027 |
| POST | `/v1/tickets/{id}/verify-code` | client | — | Verify the six-digit owner code | FR-027 |
| POST | `/v1/tickets/{id}/complete` | client | required | Completion gate | FR-028 |
| POST | `/v1/tickets/{id}/feedback` | client | required | Rating and comment after completion | FR-029 |
| GET | `/v1/equipment/{id}/history` | client | — | Visits, materials, evidence and completion | FR-026 |
| GET / POST | `/v1/materials` | client / inventory | search — / create required | Material master | FR-024 |
| GET | `/v1/inventory/transactions` | inventory | — | Material movement queue | FR-025 |
| GET | `/v1/inventory/transactions/{id}` | inventory | — | Movement detail and evidence | FR-025 |
| POST | `/v1/inventory/transactions/{id}/decision` | inventory/service | required | Approve or reject stock movement | FR-025 |
| GET | `/v1/inventory/balances` | inventory | — | Approved on-hand and proposed quantities | FR-025 |

Step 6 adds reports, exports, catalogue publication/sync and configuration endpoints. Their tables
exist in the initial migration.

## 6. Payloads

### 6.1 `POST /v1/users/resolve`

```json
{"phone": "+919876543210"}
```

```json
{
  "registered": true,
  "user": {
    "id": "6f1c...",
    "name": "Rahul Sharma",
    "phone": "+919876543210",
    "status": "active",
    "roles": ["field_visitor"],
    "team": {"id": "...", "name": "Pune Service"}
  },
  "allowed_actions": ["create_submission", "create_ticket"]
}
```

Unregistered:

```json
{"registered": false, "allowed_actions": ["register"]}
```

### 6.2 `POST /v1/users/register`

```json
{"phone": "+919876543210", "name": "Rahul Sharma", "employee_code": "AMS-0142"}
```

`201` returns the user with role `field_visitor`. The pilot uses
`AUTO_ACTIVATE_REGISTRATION=true`, so the status is `active`; with the setting off, it is
`pending_verification`. A second registration for the same phone returns
`409 USER_ALREADY_REGISTERED`.

### 6.3 `POST /v1/submissions`

```json
{
  "message_id": "wamid.HBgM...",
  "sender_phone": "+919876543210",
  "kind": "centre",
  "ocr_text": null,
  "location": {
    "latitude": 18.5204,
    "longitude": 73.8567,
    "accuracy": 12.5,
    "shared_at": "2026-11-01T09:15:00Z"
  },
  "captured_at": "2026-11-01T09:14:30Z"
}
```

`201`:

```json
{
  "id": "0b7a...",
  "message_id": "wamid.HBgM...",
  "status": "received",
  "kind": "centre",
  "received_at": "2026-11-01T09:15:04Z"
}
```

If `message_id` already exists, return the existing submission with `200` and
`Idempotent-Replay: true`. The app can retry safely.

### 6.4 `PATCH /v1/submissions/{id}`

```json
{
  "data": {"centre_name": "Shree Diagnostics", "phones": ["+919876543210"]},
  "warnings": []
}
```

`data` is merged into the stored extraction. Only submissions in `received`, `extracted` or
`corrected` may be patched. A correction sets `status=corrected` and writes an audit row.

### 6.5 `POST /v1/submissions/{id}/extract`

```json
{"document_type": "centre_card", "locale": "en-IN"}
```

`200`:

```json
{
  "submission_id": "0b7a...",
  "document_type": "centre_card",
  "data": {
    "centre_name": "Shree Diagnostics",
    "owner_name": "Dr. A. Kulkarni",
    "contact_name": null,
    "phones": ["+919876543210"],
    "services": ["CT scan", "X-ray"],
    "working_hours": "9 AM to 8 PM",
    "centre_code": null,
    "address": {
      "line1": "12 MG Road",
      "line2": null,
      "locality": "Shivajinagar",
      "district": "Pune",
      "state": "Maharashtra",
      "pin": "411001",
      "post_office": "Pune City",
      "post_office_name": "Pune City"
    },
    "visit_date": "2026-11-01"
  },
  "warnings": ["PIN was not clearly printed; please confirm."],
  "auto_fixes": ["Formatted a phone number as +91XXXXXXXXXX."],
  "missing_fields": [],
  "confidence": {"ocr": 0.87},
  "meta": {"model": "llama3.2:3b", "prompt_version": "centre-v1", "latency_ms": 1840}
}
```

Errors: `422 NO_TEXT_FOUND`, `503 OCR_UNAVAILABLE`, `502 MODEL_OUTPUT_INVALID`, `504 MODEL_TIMEOUT`.

### 6.6 `POST /v1/address/resolve`

Reverse:

```json
{"latitude": 18.5204, "longitude": 73.8567}
```

Forward:

```json
{"query": "12 MG Road, Shivajinagar, Pune"}
```

`200`:

```json
{
  "address": {
    "line1": "12 MG Road",
    "line2": null,
    "locality": "Shivajinagar",
    "district": "Pune",
    "state": "Maharashtra",
    "pin": "411001",
    "post_office": "Pune City",
    "post_office_name": "Pune City",
    "latitude": 18.5204,
    "longitude": 73.8567
  },
  "source": "nominatim",
  "verification_status": "suggested"
}
```

With `GEOCODER_PROVIDER=null`, reverse geocoding returns `503 GEOCODER_NOT_CONFIGURED`. A forward
query is echoed as `source: "manual"`, `verification_status: "unverified"` so the flow can continue.

### 6.7 `POST /v1/centres/match`

```json
{
  "centre_name": "Shree Diagnostics",
  "phones": ["+919876543210"],
  "pin": "411001",
  "address_text": "12 MG Road Shivajinagar Pune",
  "latitude": 18.5204,
  "longitude": 73.8567
}
```

`200`:

```json
{
  "threshold": 0.55,
  "candidates": [
    {
      "centre_id": "9c2e...",
      "centre_name": "Shree Diagnostic Centre",
      "phones": ["+919876543210"],
      "address": "12 MG Road, Shivajinagar, Pune 411001",
      "score": 0.86,
      "reasons": ["exact phone", "name token overlap 0.67", "same PIN"]
    }
  ]
}
```

No candidates returns `{"threshold": 0.55, "candidates": []}` with `200`.

### 6.8 `POST /v1/centres/proposals`

```json
{
  "submission_id": "0b7a...",
  "requested_by_phone": "+919876543210",
  "centre": {
    "centre_name": "Shree Diagnostics",
    "owner_name": "Dr. A. Kulkarni",
    "contact_name": null,
    "phones": ["+919876543210"],
    "services": ["CT scan", "X-ray"],
    "working_hours": "9 AM to 8 PM",
    "centre_code": null
  },
  "address": {
    "line1": "12 MG Road",
    "line2": null,
    "locality": "Shivajinagar",
    "district": "Pune",
    "state": "Maharashtra",
    "pin": "411001",
    "post_office": "Pune City",
    "post_office_name": "Pune City"
  },
  "location": {"latitude": 18.5204, "longitude": 73.8567},
  "duplicate_candidate_id": null,
  "reason": null
}
```

`201`:

```json
{
  "id": "d41d...",
  "kind": "create",
  "status": "pending",
  "proposed_values": {"centre": {"..."}, "address": {"..."}, "location": {"..."}},
  "created_at": "2026-11-01T09:20:00Z"
}
```

Rules:

- The actor must exist and hold `field_visitor` or `master_data_admin`.
- The submission must belong to the actor and be in `extracted` or `corrected`.
- Mandatory fields are checked with `MANDATORY_CENTRE_FIELDS`; missing fields are returned in the
  `422` problem `fields` array.
- If `duplicate_candidate_id` is supplied, the request records it and the reviewer sees it; the
  master is still not written until approval.

### 6.9 `POST /v1/centres/{id}/change-requests`

```json
{
  "requested_by_phone": "+919876543210",
  "changes": {
    "centre_name": "Shree Diagnostics & Imaging",
    "phones": ["+919876543210", "+912012345678"]
  },
  "address": null,
  "reason": "Centre expanded and added a landline."
}
```

`previous_values` is captured server-side from the approved centre. `changes` is the proposed delta;
`address`, when present, replaces the linked address on approval. The request starts `pending`.

### 6.10 `GET /v1/change-requests`

Filters: `status` (default `pending`), `kind`, `centre_id`, `requester_phone`, `limit`, `cursor`.
Response items include the submission summary, proposed values, previous values and age in hours
(for the ageing report).

### 6.11 `POST /v1/change-requests/{id}/decision`

```json
{
  "decision": "approve",
  "comment": "Verified against the signboard photo.",
  "reviewer_phone": "+919812345678"
}
```

`200` returns the request and the resulting `centre_id`.

Rules:

- Reviewer must hold `master_data_admin` or `reporting_manager`.
- Only `pending` may be decided; otherwise `409 INVALID_STATE_TRANSITION`.
- `approve` + `kind=create` → insert `addresses`, insert `centres`, set `approved_at/by`,
  link `source_submission_id`, status `approved`, audit, outbox notification.
- `approve` + `kind=update` → update centre fields, increment `version`, audit previous/after,
  status `approved`, outbox notification.
- `reject` / `return` → status set, comment required for `return`, outbox notification.
- Decision is transactional: master write, audit and outbox commit together.

### 6.12 Authentication

`POST /v1/auth/login`

```json
{"phone": "+919812345678", "password": "the-account-password"}
```

```json
{
  "access_token": "eyJ...",
  "token_type": "bearer",
  "expires_in": 28800,
  "user": {
    "id": "6cc5...",
    "name": "Meera Joshi",
    "phone": "+919812345678",
    "status": "active",
    "roles": ["master_data_admin"],
    "team": null
  }
}
```

Wrong credentials return `401 INVALID_CREDENTIALS` without revealing whether the phone exists.
Login is public (the app cannot hold the service key) and rate-limited per phone. `GET /v1/auth/me`
accepts `Authorization: Bearer <token>` and returns the same user envelope. The dashboard BFF and
admin scripts continue to use `X-Service-Key`.

### 6.13 `POST /v1/tickets` and decision

Headers: `Authorization: Bearer <JWT>` or `X-Service-Key` plus `X-Actor-Phone`, and
`Idempotency-Key`.

```json
{
  "centre_id": "b8b7...",
  "equipment_id": "2c1a...",
  "service_type_id": "4d22...",
  "summary": "Annual maintenance visit",
  "location": {"latitude": 18.5204, "longitude": 73.8567}
}
```

The service type decides the initial state:

- `amc`, `preventive`, `ad_hoc`, `breakdown` and `other` require approval →
  `pending_approval`, `approval_state=pending`.
- `business_development` does not → `approved`, `approval_state=not_required`.
- An active `approval_rules` row with an empty condition, `{"always": true}`, or a matching
  `service_types` list also forces approval; a row may be scoped by `service_type_id`.

`PATCH /v1/tickets/{id}/status` moves a ticket through the lifecycle. A field user may change only
their own ticket; an approver or service caller may change any. Invalid transitions return
`409 INVALID_TICKET_TRANSITION`. A ticket in `pending_approval` can only be cancelled through this
endpoint; approval uses the decision endpoint.

| From | Allowed to |
|---|---|
| draft | submitted, cancelled |
| submitted | in_progress, cancelled |
| pending_approval | cancelled |
| approved | in_progress, cancelled |
| in_progress | awaiting_information, completed, cancelled |
| awaiting_information | pending_approval, cancelled |
| completed / rejected / cancelled | — |

A returned ticket is corrected and moved back to `pending_approval`; approval is required again.

```json
{"decision": "approve", "comment": "Approved for the AMC visit.", "reviewer_phone": "+919812345678"}
```

`approve` → `approved`/`approved`; `reject` → `rejected`/`rejected`; `return` →
`awaiting_information`/`returned`. The reviewer must be a reporting manager, master-data admin or
system admin, or the service caller. Every create, transition and decision writes a `ticket_events`
row, an audit row, and visitor/manager notifications to `notifications_outbox`.

Completion is currently allowed from `in_progress`. The step-5 completion validator will require
mandatory fields, evidence, materials approval and owner-code verification before `completed`.

### 6.14 Nameplate extraction

`POST /v1/submissions/{id}/extract` with an equipment submission:

```json
{"document_type": "nameplate", "locale": "en-IN"}
```

```json
{
  "submission_id": "c21e...",
  "document_type": "nameplate",
  "data": {
    "make": "ANITA",
    "model": "ANITA-CT-64",
    "serial_number": "AMS-2024-778812",
    "equipment_type": "Contrast injector"
  },
  "warnings": [],
  "auto_fixes": [],
  "missing_fields": [],
  "confidence": {"ocr": null},
  "meta": {"model": "qwen2.5:1.5b-instruct", "prompt_version": "nameplate-v1", "latency_ms": 640, "usage": null}
}
```

Make, model, serial number and equipment type are extracted separately; the prompt forbids using
the model as the serial or the serial as the model. A value not grounded in the OCR text is dropped
with a warning and auto-fix note, and the field appears in `missing_fields`. The app must let the
visitor confirm or re-enter every value before equipment is saved.

### 6.15 Materials, inventory, verification and completion

Ticket material creation:

```json
{
  "material_id": "b33e...",
  "transaction_type": "used",
  "quantity": 2,
  "unit": "pcs",
  "reason": "Replaced the CT filter",
  "evidence_attachment_id": "2c1a...",
  "stock_location": "Pune store"
}
```

- `transaction_type` is `used`, `damaged`, `returned`, `replaced` or `adjustment`.
- The unit must match the material master. Evidence, when supplied, must be an attachment on the
  same ticket with kind `material_slip` or `other`.
- Every movement starts `proposed`. Inventory approves or rejects it; only approved movements change
  stock.
- Ledger sign: `used`, `damaged` and `replaced` reduce on-hand; `returned` and `adjustment` add.
  Balances group by material and stock location.

Owner code:

```json
{"code": "123456"}
```

`POST /v1/tickets/{id}/verification` issues a new code while the ticket is in progress. It returns
`code`, `expires_at`, `max_attempts` and `delivery: "show_to_owner"` once. Only an HMAC is stored;
the code is never in audit or outbox. The app shows it to the owner, who reads it back into
`POST /v1/tickets/{id}/verify-code`. Wrong attempts return `verified: false` with the remaining
attempts; expiry and lockout require a new code. Verification is independent of manager and
inventory approval.

Completion:

```json
{"completion_notes": "Replaced the filter and checked the scanner."}
```

`POST /v1/tickets/{id}/complete` requires: notes of at least 3 characters, at least one
`completion_evidence` attachment, a verified owner code, no `proposed` material movement, and an
approved or not-required manager approval. A failure returns `422 COMPLETION_INCOMPLETE` with
`missing_fields` and a readable detail. `PATCH /status` cannot set `completed`; it returns
`409 COMPLETION_ENDPOINT_REQUIRED`.

Feedback is accepted once, only on a completed ticket:

```json
{"rating": 5, "text": "Quick and tidy service."}
```

## 7. Validation rules

### 7.1 Phone

- Accept `+91`, `91`, `0` prefixes and spaced/hyphenated forms.
- Normalise mobiles to `+91XXXXXXXXXX`; landlines keep the STD code after `+91`.
- Reject values with fewer than 7 or more than 15 digits.
- Deduplicate by digits.
- A phone that is not groundable in the OCR text is kept but warned.

### 7.2 PIN and address

- PIN must be 6 digits, first digit 1–9. Invalid PIN → warning and null.
- `line1` must contain at least one letter and one digit or a locality token; a bare number is
  rejected as an address.
- `district`, `state` and `pin` are grounded against OCR or geocoder output. Ungrounded values are
  warnings, not silent truth.
- `verification_status` starts `unverified`; geocoder output is `suggested`; reviewer confirmation
  makes it `confirmed`.

### 7.3 Centre

- `centre_name` 2–200 characters, at least one letter, not a phone number.
- At least one phone.
- `services` and `working_hours` must be grounded in OCR text; ungrounded services are dropped
  with an auto-fix note.
- `centre_code`, when present, is 2–60 characters and must be grounded.
- Owner/contact names are kept only when they do not duplicate the centre name or a designation.

### 7.4 Submission and change-request state

| From | Action | To |
|---|---|---|
| received | extract | extracted |
| extracted | patch | corrected |
| received/extracted/corrected | propose | proposed |
| received | reject | rejected |
| pending | approve/reject/return | approved/rejected/returned |

Any other transition returns `409 INVALID_STATE_TRANSITION`.

### 7.5 Mandatory fields

Defaults: `centre_name`, `phones` (at least one), `address.line1`, `address.pin`, `address.district`.
The list is configuration, not code. Missing fields are returned to the app, which asks for them.

### 7.6 Equipment and ticket

- Equipment belongs to an existing approved centre. The model is an active `models` row or a
  free-text model; at least one is required. A model id fills `model_text` with the model name and
  `make` with the brand when omitted.
- A serial number is unique within a centre (case-insensitive). A duplicate returns
  `409 EQUIPMENT_ALREADY_EXISTS`. Serial numbers are not globally unique.
- A ticket may reference equipment only when the equipment belongs to the same centre.
- Ticket centre, service type and equipment are validated together before insert.
- A nameplate value that is not grounded in the OCR text is nulled with a warning; model and serial
  are treated as operationally significant and are never guessed.

### 7.7 Materials, verification and completion

- Material quantity is greater than zero and at most 1,000,000. The unit must match the master.
- A material movement can be proposed only while the ticket is approved, in progress or awaiting
  information. It starts `proposed` and cannot be decided twice.
- The owner code is six digits, expires after 15 minutes and allows three attempts by default.
  Attempts, expiry and the outcome are logged without the code.
- Completion requires notes, completion evidence, verified owner code, no pending material
  movements and manager approval. Missing items are returned in `missing_fields`.

## 8. Duplicate matching

Normalisation:

- Name: casefold, strip punctuation, collapse whitespace, remove legal suffixes
  (`pvt`, `ltd`, `llp`, `and`, `&`), remove generic words (`centre`, `center`, `clinic`,
  `diagnostics`, `hospital`) only for token comparison, not for display.
- Phone: digits only, last 10 digits for Indian numbers.
- Address: casefold, token set.
- PIN: exact.

Score:

| Signal | Weight | Rule |
|---|---|---|
| Name | 0.40 | exact normalised = 1.0; otherwise token Jaccard |
| Phone | 0.30 | any exact normalised phone = 1.0 |
| PIN | 0.15 | exact = 1.0 |
| Address | 0.10 | token Jaccard |
| Distance | 0.05 | ≤ 50 m = 1.0, ≤ 250 m = 0.5 |

Overrides:

- Exact phone → candidate, score at least 0.70.
- Exact name + exact PIN → candidate, score at least 0.75.
- Distance ≤ 50 m and name Jaccard ≥ 0.5 → candidate, score at least 0.65.

Return candidates with `score >= MATCH_THRESHOLD`, sorted descending, limit `MATCH_LIMIT`. Each
candidate lists human-readable `reasons`. The app shows the top match and asks whether to request an
update; it must not auto-merge.

Blocking for scale: query active centres filtered by any of (normalised phone, PIN, name token).
For the pilot, score the filtered set in Python; add `pg_trgm` indexes when the master exceeds
10,000 rows.

## 9. Extraction pipeline

```
submission
  │ ocr_text present?
  ├─ yes ──────────────► use it
  └─ no ─► OCR provider ─► text + confidence
                              │
                              ▼
                    prompt by document type
                 centre-v1 / nameplate-v1
                              │
                              ▼
                 LLM JSON-schema call (reused client)
                              │
                              ├─ invalid → one repair retry
                              ▼
                 validation / normalisation by type
                              │
                              ▼
            extraction JSON + warnings + auto_fixes + missing_fields
```

- `document_type` selects the prompt, schema and validator: `centre_card` (`centre-v1`) or
  `nameplate` (`nameplate-v1`).
- Prompt versions are stored with the submission extraction metadata.
- The prompts treat OCR text as untrusted, forbid invention, and require all schema keys.
- Each JSON schema has `additionalProperties: false`; every field is required and nullable.
- Centre validation handles phones, PIN, address and grounding. Nameplate validation separates
  make, model and serial, drops values that the OCR does not support, and reports missing fields.
- Validation separates actionable warnings from corrections the backend already applied.
- Re-extraction overwrites `extraction` but writes an audit row with the previous value.
- No OCR text or extracted PII is logged.

## 10. Attachments

- `multipart/form-data`: `file` plus `kind`.
- Accepted: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`.
- Maximum size `OCR_MAX_BYTES` (10 MB default). Larger returns `413 ATTACHMENT_TOO_LARGE`.
- SHA-256 is computed while streaming; the storage key is
  `attachments/{sha[:2]}/{sha}{ext}`.
- Duplicate content returns the existing attachment row (same hash and submission) instead of
  writing a second file.
- Content is served only through an authenticated endpoint. No directory listing, no public URL.
- Filenames are stored for display only and never used as a path.

## 11. Audit and notifications

Audit rows are written in the same transaction as the change:

| Action | Entity | Before / after |
|---|---|---|
| `submission.created` | submission | after = payload summary |
| `submission.extracted` | submission | before/after extraction |
| `submission.corrected` | submission | before/after changed fields |
| `change_request.created` | change_request | after = proposed values |
| `change_request.approved` / `rejected` / `returned` | change_request | before/after status |
| `centre.created` / `centre.updated` | centre | before/after |
| `attachment.uploaded` | attachment | after = metadata |

Notifications are transactional outbox rows, not direct push calls:

```json
{
  "phone": "+919876543210",
  "template_key": "centre_proposal_approved",
  "payload": {"centre_name": "Shree Diagnostics", "request_id": "d41d..."}
}
```

A notification worker (or the app) polls `GET /v1/notifications?status=pending` (L) and acknowledges
delivery. The backend never includes verification codes in the outbox payload.

## 12. Dashboard

Next.js App Router, TypeScript, server-side session cookie, BFF route handlers. The BFF holds the
service key; the browser never sees it.

Implemented in `dashboard/` with Next.js 15.5.28, React 19 and TypeScript. Sign-in posts to
`POST /v1/auth/login`; the JWT is stored in an HTTP-only cookie and verified with `jose`.
Every page calls `requireSession` or `requireRole`. The BFF adds `X-Service-Key` and
`X-Actor-Phone` to API calls. `GET /api/attachments/{id}` proxies evidence without exposing the
service key. `npm run smoke` drives Chrome through sign-in, proposal review, approval and the
centre master.

| Screen | Role | Data |
|---|---|---|
| Approval queue | manager, master-data admin | `GET /v1/change-requests?status=pending` |
| Proposal detail | manager, master-data admin | `GET /v1/change-requests/{id}`, decision endpoint |
| Submission review | master-data admin | `GET /v1/submissions/{id}`, attachment content |
| Centre search/detail | all internal roles | `GET /v1/centres`, `GET /v1/centres/{id}` |
| Duplicate candidates | master-data admin | `POST /v1/centres/match` |
| Ticket detail | manager, inventory | `GET /v1/tickets/{id}`, materials, attachments |
| Inventory queue | inventory user | `GET /v1/inventory/transactions`, decision endpoint |
| Inventory balances | inventory user | `GET /v1/inventory/balances` |
| Reports | manager, sysadmin | later endpoints |
| Configuration | sysadmin | service types, approval rules, mandatory fields |

Role gates are enforced in the BFF and re-checked by the API on every write.

## 13. Error catalogue

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHORIZED` | 401 | Missing or invalid service key |
| `FORBIDDEN` | 403 | Actor lacks the required role |
| `NOT_FOUND` | 404 | Resource does not exist |
| `VALIDATION_FAILED` | 422 | Field-level validation errors |
| `MANDATORY_FIELDS_MISSING` | 422 | Proposal cannot be submitted yet |
| `NO_TEXT_FOUND` | 422 | OCR produced no usable text |
| `INVALID_STATE_TRANSITION` | 409 | Workflow transition not allowed |
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | Header missing on a mutating route |
| `IDEMPOTENCY_CONFLICT` | 409 | Same key, different body |
| `USER_ALREADY_REGISTERED` | 409 | Duplicate registration |
| `ATTACHMENT_TOO_LARGE` | 413 | Upload exceeds the cap |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | File type not allowed |
| `OCR_UNAVAILABLE` | 503 | OCR provider not configured or down |
| `GEOCODER_NOT_CONFIGURED` | 503 | Reverse geocoding requested without a provider |
| `MODEL_TIMEOUT` | 504 | LLM timed out |
| `MODEL_OUTPUT_INVALID` | 502 | Model output unusable after one repair |
| `RATE_LIMITED` | 429 | Too many requests |

## 14. Test plan

| Level | Tests |
|---|---|
| Unit | Phone/PIN/centre validation; matching weights and overrides; state transitions |
| API | Every step-2 route, auth required, validation errors, pagination |
| Idempotency | Replay returns stored response; different body conflicts; missing header rejected |
| Auth | Login success/failure, inactive account, token verification, service-key requirement |
| Mobile auth | App JWT can create a submission and proposal; sender mismatch is rejected; app users cannot call admin routes; service key still works |
| Browser smoke | Sign in, open a create proposal, approve, verify the centre master, check failed network responses |
| Integration | Proposal approval creates address + centre + audit + outbox in one transaction |
| Integration | Update approval increments version and preserves previous values |
| Regression | Existing 20 legacy tests stay green |
| UAT mapping | See [`brd-traceability.md`](brd-traceability.md) |

Fixtures use an in-memory SQLite database with `StaticPool`, a fake LLM returning a fixed centre
payload, a fake OCR provider, and a null geocoder. No network calls in tests.

## 15. Step 1–2 implementation checklist

**Step 1**

- [x] Add `sqlalchemy`, `alembic`, `psycopg[binary]`, `python-multipart` to requirements.
- [x] Add DB settings and session factory.
- [x] Add SQLAlchemy models for all tables in §3.
- [x] Add initial Alembic migration.
- [x] Add test fixtures for an isolated database.
- [x] Keep legacy tests green.

**Step 2**

- [x] Service-key auth and actor resolution.
- [x] Problem+JSON errors and error codes.
- [x] Idempotency helper and table usage.
- [x] Identity endpoints.
- [x] Submission create/read/patch and attachment upload.
- [x] Centre extraction prompt, schema and validation.
- [x] Address provider interface and endpoint.
- [x] Matching service and endpoint.
- [x] Centre proposal, change-request list/detail/decision.
- [x] Audit and outbox writes on decisions.
- [x] Tests listed in §14.

**Step 3**

- [x] Argon2id password hashing, JWT sessions and a per-phone login rate limit.
- [x] `POST /v1/auth/login`, `GET /v1/auth/me` and the `create-user` CLI.
- [x] Next.js console with HTTP-only session cookie and role gates.
- [x] Approval queue, proposal detail with current-versus-proposed values.
- [x] Evidence preview, OCR text, duplicate candidates, submission review.
- [x] Approved centre search and detail.
- [x] Browser smoke test with a real Chrome instance.

**Step 4 (backend)**

- [x] Model master create/search; service-type list.
- [x] Equipment registration with centre/model validation and per-centre serial duplicate check.
- [x] Nameplate prompt, schema, validation and extraction dispatch (`nameplate-v1`).
- [x] Ticket create/list/detail with field-user scoping and approver visibility.
- [x] Approval-rule evaluation, manager approve/reject/return, transition validator.
- [x] Ticket events, audit rows and notification outbox entries.
- [x] Tests: models/equipment, nameplate extraction, ticket lifecycle and approvals.
- [x] Android nameplate/equipment and ticket screens.
- [x] Dashboard ticket queue and decision screen.

**Step 5**

- [x] Material master, ticket materials, ticket evidence and inventory ledger.
- [x] Inventory decision endpoint and signed balances.
- [x] Owner-code issue/verify with HMAC storage, expiry and attempt limits.
- [x] Completion gate and feedback.
- [x] Equipment history.
- [x] Tests: inventory, verification, completion, feedback and history.
- [x] Android start visit, materials, completion and feedback.
- [x] Dashboard inventory queue, balances and ticket materials/evidence/feedback.

## 16. Deferred design

The following are designed but not implemented: report filters and exports, catalogue publication
and sync, configuration screens, notification polling/ack and owner-code SMS/push delivery.
Inventory, verification, completion and feedback are implemented in step 5. Their tables exist so
the initial migration does not churn. Each has a traceability row with its target phase.

## 17. Android client

The PDF BRD selects the native app. The existing source at `android/` (Kotlin/Compose 0.9.0) is the
client; it targets the v1 centre, equipment, ticket, material and completion flow.

Reuse:

- CameraX capture and gallery import.
- ML Kit Latin and Devanagari OCR.
- Room and WorkManager offline queue.
- Design system (`AnitaComponents`, theme, status pills, form fields).
- FusedLocation and Android Geocoder.

Change:

- Remove the static pilot token and the Settings token entry. Add a login screen calling
  `POST /v1/auth/login`; store the JWT in DataStore for the pilot and in
  Keystore/EncryptedSharedPreferences before production. Add `Authorization: Bearer` to every
  request.
- Replace `/v1/extract` and `/v1/visits` with the centre flow:
  1. Capture and run ML Kit OCR.
  2. `POST /v1/submissions` with a client UUID, sender phone, OCR text and location.
  3. `POST /v1/submissions/{id}/attachments`.
  4. `POST /v1/submissions/{id}/extract`.
  5. Review centre/address fields, warnings and missing fields; `PATCH` corrections.
  6. `POST /v1/centres/match` and show candidates.
  7. `POST /v1/centres/proposals` and show the request status.
- Add a "My proposals" list. This needs a `requester_phone` filter on `GET /v1/change-requests`.
- Retire the old visit/card screens once the centre flow is verified.

Auth boundary:

- App: user JWT only. Never ship `SERVICE_API_KEY`.
- Dashboard BFF: service key plus actor phone.
- User provisioning: `create-user` CLI today; an admin screen later.

Offline:

- Queue submissions and proposal writes in Room with a client-generated idempotency key.
- WorkManager retries; the server's unique message ID prevents duplicates.
- OCR and review work offline; extraction and proposal submission need connectivity.

Screens:

- Login, Home (centre capture and my proposals), Capture, Centre review, Duplicate candidates,
  Proposal status, Settings (endpoint only), Profile/sign-out.
- Step 4 adds: centre search, equipment list, nameplate capture/review, service-ticket form,
  My tickets and ticket detail.
- Step 5 adds: start visit, material search and line item with slip, completion notes and
  evidence, owner code, completion and feedback.

**Step 3.5 checklist**

- [x] Backend: public login, user-token client auth, sender ownership, requester filter.
- [x] Backend tests: app-token path, sender mismatch, service-key path, own-request scoping.
- [x] Android: login/session, v1 API client, centre submission/upload/extract/review/proposal.
- [x] Android: My proposals, settings and sign-out; 14 unit tests; debug build passes.
- [x] Emulator flow verified: sign-in, capture, extraction fallback, proposal, My proposals.
- [ ] Offline queue and push notifications for the v1 flow.

**Step 4 client checklist**

- [x] Android: centre search and equipment list.
- [x] Android: nameplate capture, extraction review, equipment save.
- [x] Android: service-ticket form, My tickets and ticket detail.
- [x] Dashboard: ticket queue, detail and approve/reject/return.

**Step 5 client checklist**

- [x] Android: start visit, material line item and material-slip upload.
- [x] Android: completion notes, evidence, owner-code issue/verify, completion.
- [x] Android: post-completion feedback.
- [x] Dashboard: inventory queue, movement decision and stock balances.
- [x] Dashboard: ticket materials, evidence, completion and feedback.
