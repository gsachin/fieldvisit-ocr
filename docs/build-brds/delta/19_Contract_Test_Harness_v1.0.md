---
title: "Contract Test Harness"
subtitle: "Anita Field Service Platform — OpenAPI snapshot, breaking-change gate and consumer manifests"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Contract testing for the backend, Android and dashboard"
keywords: "contract testing, OpenAPI, consumer-driven, CI, breaking change, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-19-CTH |
| Document version | 1.0 |
| Status | **Implemented — CI gate active** |
| Date | 26 November 2026 |
| Owner | Backend lead / QA |
| Scope | OpenAPI snapshot, breaking-change diff, Android model parity, dashboard consumer manifest |
| Artifacts | `docs/openapi.json`, `scripts/check_openapi_contract.py`, `scripts/check_consumer_contracts.py`, `contracts/consumers/dashboard.json` |
| Related | [Contract Baseline](17_Phase0_Contract_and_Boundary_Baseline_v1.0.md), [CI Boundary Checks](18_CI_Boundary_Checks_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | OpenAPI snapshot, diff rules, consumer manifest and CI gate |

---

# 1. Outcome

P0-06 is implemented. The backend OpenAPI document is the producer contract; CI fails when a consumer-breaking change ships without a versioned contract.

| Check | What it protects | Result |
|---|---|---|
| OpenAPI snapshot | Path, operation, parameter, request/response and schema compatibility | 46 paths, 56 operations, 81 schemas — PASS |
| Android model parity | `ApiModels.kt` fields, shape and nullability | PASS |
| Dashboard consumer manifest | Minimum fields the console renders | 6 operations — PASS |
| Harness tests | Removed path/property, required field, type/enum, consumer-field, Android module-rule and dashboard layer detection | 16 tests — PASS |
| CI workflow | Runs on every PR and `main` | Active |

**The snapshot is exact.** `--strict` fails if the current app differs at all, so an additive change requires `--update` and a reviewed snapshot diff. This prevents silent drift.

---

# 2. Components

| Component | Purpose |
|---|---|
| `docs/openapi.json` | Committed OpenAPI 3.1 snapshot generated from the FastAPI app |
| `scripts/check_openapi_contract.py` | Generates current OpenAPI, diffs against the snapshot, classifies breaking/additive changes |
| `scripts/check_consumer_contracts.py` | Validates consumer manifests against the snapshot |
| `contracts/consumers/dashboard.json` | Dashboard's minimum response fields for login, centres, tickets, ticket detail, inventory balances and change requests |
| `scripts/check_contract_parity.py` | Compares `ApiModels.kt` with OpenAPI schemas |
| `.github/workflows/architecture.yml` | Runs harness tests, snapshot check, consumer check and Android parity |

---

# 3. Breaking-change rules

The diff treats these as **breaking**:

- a path or HTTP operation is removed;
- `operationId` changes;
- a required parameter is removed, or a required parameter is added;
- a request body becomes required, or a request/response property is removed;
- a property becomes required;
- a type, `$ref`, nullability or `anyOf/oneOf/allOf` composition changes;
- an enum value is removed;
- a response status code or security scheme is removed.

These are **additive** and allowed, but require the snapshot update:

- new path or operation;
- optional parameter or property;
- optional request body;
- new response status code or schema;
- new enum value;
- field no longer required (reported as additive; consumers should still be checked).

Descriptions, summaries, tags and examples are ignored.

---

# 4. Consumer coverage

## 4.1 Android

`scripts/check_contract_parity.py` checks nine shared payload classes:

`CustomerData`, `Contact`, `Office`, `VisitPayload`, `ExtractRequest`, `ExtractMeta`, `ExtractResponse`, `HealthResponse`, `VisitUploadResponse`.

It compares field names, shape (array/object/scalar), nullability and extra/missing fields.

## 4.2 Dashboard

The dashboard manifest checks the minimum fields rendered by the console:

| Operation | Required top-level | Required item fields |
|---|---|---|
| `POST /v1/auth/login` | access_token, token_type, expires_in, user | — |
| `GET /v1/centres` | items, next_cursor | id, centre_name, status, address |
| `GET /v1/tickets` | items, next_cursor | id, code, centre_id, visitor_user_id, service_type_id, status, approval_state, events |
| `GET /v1/tickets/{ticket_id}` | the rendered ticket fields | — |
| `GET /v1/inventory/balances` | items | material_id, material_code, on_hand, proposed |
| `GET /v1/change-requests` | items, next_cursor | id, centre_id, status, proposed_values, created_at |

## 4.3 Not yet covered

- Dashboard write actions (POST/PATCH) — follow-up P0-06 expansion.
- Website/catalogue consumer — R3.
- Runtime Pact broker — not required for the monolith; static OpenAPI + manifests are the Phase 0 gate.
- Generated clients/SDKs — P0-02/P0-03 follow-up.

---

# 5. How to run

```bash
backend/.venv/bin/python scripts/check_openapi_contract.py --strict
backend/.venv/bin/python scripts/check_consumer_contracts.py
backend/.venv/bin/python scripts/check_contract_parity.py
backend/.venv/bin/python -m pytest scripts/tests -q
```

Expected results:

```text
OpenAPI contract PASSED
Consumer contracts PASSED
Contract parity OK
16 passed
```

## 5.1 Updating the snapshot

1. Make the API change with its test.
2. Run `check_openapi_contract.py --update`.
3. Review the snapshot diff: confirm only the intended additions.
4. Run `--strict` and the consumer checks.
5. Commit the code, tests and snapshot together.

**Do not** run `--update` to hide a breaking change. A breaking change needs `/v2` or a compatible migration.

---

# 6. CI

`.github/workflows/architecture.yml` runs:

1. architecture boundary checker;
2. harness unit tests;
3. OpenAPI snapshot check (`--strict`);
4. consumer manifest check;
5. Android model parity.

A failed job blocks merge. The workflow requires no production secrets.

---

# 7. Limitations and next steps

- The OpenAPI snapshot is one document for the modular monolith. Per-service OpenAPI is P0-02/P0-03 work.
- Dashboard manifest is a static minimum, not a runtime contract test. Expand it to write actions and error shapes.
- Android parity covers the shared extraction/visit models, not every `/v1` response.
- Website has no consumer contract until R3.
- A Pact broker should be added only when independent service teams need consumer-driven deployment gates.

---

# 8. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-06 Contract test harness | **Done** | OpenAPI snapshot + diff, consumer manifests, Android parity, tests and CI |

**Result:** a producer contract change now fails CI unless it is additive and the snapshot is updated, or it is a deliberate versioned change. Consumers have an explicit minimum field set.
