---
title: "API Contract Registry and Service OpenAPI"
subtitle: "Anita Field Service Platform — 12 service contracts, operation partition and freeze blockers"
author: "Architect / Backend lead"
date: "Version 1.0 · 27 November 2026"
subject: "P0-02 API contract baseline, registry and per-service OpenAPI generation"
keywords: "OpenAPI, contract registry, service boundary, breaking change, freeze, P0-02"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-46-API |
| Document version | 1.0 |
| Status | **Baseline implemented — 12 service contracts; signed freeze pending P0-01 decisions** |
| Date | 27 November 2026 |
| Owner | Architect / Backend lead |
| Registry | `architecture/api_contract_registry.json` |
| Contracts | `contracts/openapi/*.yaml` (12 files) |
| Source snapshot | `docs/openapi.json` — SHA-256 `7b3ed8ae…32a61a93` |
| Checker | `scripts/check_api_contract_registry.py` |
| Generator | `scripts/generate_service_openapi.py` |
| Related | Doc 17 (contract baseline), Doc 19 (contract harness), Doc 42 (Gate 0) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 27 Nov 2026 | Architect / Backend lead | P0-02 registry, 12 service contracts, operation partition and CI checks |

---

# 1. Outcome

P0-02 now has a machine-readable API contract baseline:

```text
docs/openapi.json (46 paths / 56 operations)
        │
        ▼
architecture/api_contract_registry.json
        │  partition + freeze state + owners + consumers
        ▼
contracts/openapi/*.yaml (12 service contracts)
        │
        ▼
generator --check + registry checker + 10 tests (CI)
```

| Measure | Result |
|---|---:|
| Services registered | **12** (9 first-cut + 3 later) |
| Per-service OpenAPI contracts | **12** |
| Snapshot operations | **56** |
| Operations assigned to services | **49** |
| Platform operations | **3** |
| Legacy/deprecated operations | **4** |
| Operations unassigned or duplicated | **0** |
| Contracts frozen | **0** — all blocked by unsigned decisions |
| Registry tests | **10 passed** |

**Verdict:** the API contract baseline and registry are complete at task scope. No service is frozen: the freeze is a Gate 0 act that needs the ADR and business decisions signed and P0-03 completed. P0-02 is therefore Done as a baseline, while the Gate 0 `CONTRACT-FREEZE` critical item remains open.

Doc 45 recorded 28 of 31 Phase 0 rows Done at `1d3e7f0`. P0-02 raises the current count to **29 Done, 1 in progress (P0-03) and 1 todo (P0-01)**.

---

# 2. Deliverables

| Artifact | Purpose |
|---|---|
| `architecture/api_contract_registry.json` | Source hash, policy, 12 services, owners, consumers, operation lists, planned surface and freeze blockers |
| `contracts/openapi/*.yaml` | One self-contained OpenAPI 3.1 document per service, generated from the committed snapshot |
| `scripts/api_contract_registry.py` | Shared validation and rendering model |
| `scripts/generate_service_openapi.py` | Deterministic writer and `--check` drift gate |
| `scripts/check_api_contract_registry.py` | Registry, partition and contract-file checker |
| `scripts/tests/test_api_contract_registry.py` | 10 tests for the partition, freeze and drift rules |
| `.github/workflows/architecture.yml` | CI steps for the registry and generated contracts |

No endpoint is invented. Every service contract operation must exist in `docs/openapi.json`, and the registry cannot add a path that the backend does not expose.

---

# 3. Registry model

## 3.1 Source ratchet

The registry stores the SHA-256 of `docs/openapi.json` and the snapshot's path and operation counts. The checker fails if the snapshot changes without the registry and contracts being regenerated. This makes the snapshot review a deliberate part of a contract change, not an accidental side effect.

## 3.2 Service entry

Each service records:

| Field | Meaning |
|---|---|
| `phase` | Extraction phase from Doc 17 (0 platform, 1–5 service phases) |
| `extraction` | `first-cut` (9 deployables) or `later` (SUB, COM, RPT) |
| `owner` | Accountable service owner |
| `consumers` | Known clients: Android, Dashboard, Website, Services, All producers |
| `contract_file` | Generated contract under `contracts/openapi/` |
| `contract_version` | Contract document version |
| `contract_state` | `baseline` today; `frozen` only after signed freeze |
| `freeze_state` | `blocked` or `frozen` |
| `blocking_decisions` | ADR/D/PD items that must be signed before freeze |
| `implemented_operations` | Exact `METHOD /path` labels present in the snapshot |
| `planned_surface` | Named future surface from Doc 17; metadata, not live endpoints |

## 3.3 Freeze rule

A service may set `freeze_state: frozen` only when its `blocking_decisions` are all present in `signed_decisions` and `contract_state` is `frozen`. The checker rejects any frozen contract without that evidence. No service currently claims frozen status.

## 3.4 Operation buckets

Every snapshot operation belongs to exactly one bucket:

- **Service** — owned by one of the 12 contracts.
- **Platform** — `GET /health`, `GET /ready`, `GET /v1/config`.
- **Legacy** — deprecated prototype endpoints retained until the Android client migrates.

The checker rejects unassigned operations, duplicates, unknown operations and unexpected legacy/platform entries.

---

# 4. Service coverage

| Service | Phase | Class | Ops | Consumers | Freeze blockers | Contract |
|---|---:|---|---:|---|---|---|
| IAM | 1 | first-cut | 5 | Android, Dashboard, Website, Services | ADR-003/004/008/009/010 | `iam.yaml` |
| DOC | 1 | first-cut | 6 | Android, Dashboard | ADR-007/012, PD-12 | `doc.yaml` |
| NTF | 1 | first-cut | 0 | All producers | ADR-011/013, PD-11 | `ntf.yaml` |
| AUD | 1 | first-cut | 0 | Dashboard, Services | ADR-008/009 | `aud.yaml` |
| GW | 0 | first-cut | 0 | Android, Dashboard, Website | ADR-004/006 | `gw.yaml` |
| SUB | 2 | later | 4 | Android | ADR-011, PD-11 | `sub.yaml` |
| MST | 2 | first-cut | 16 | Android, Dashboard, Website, Services | D-02, ADR-007 | `mst.yaml` |
| TKT | 3 | first-cut | 5 | Android, Dashboard | D-01/02/07, ADR-007/010 | `tkt.yaml` |
| INV | 3 | first-cut | 8 | Android, Dashboard | D-05, ADR-007 | `inv.yaml` |
| COM | 4 | later | 0 | Android, Dashboard | D-03, ADR-010/014 | `com.yaml` |
| CMP | 4 | first-cut | 5 | Android, Dashboard | D-03/04/07, ADR-012/013 | `cmp.yaml` |
| RPT | 5 | later | 0 | Dashboard, Website | D-06, ADR-007 | `rpt.yaml` |

**Coverage:** seven services have implemented operations; NTF, AUD, GW, COM and RPT have empty contract documents with their planned surface recorded in `info.x-anita-planned-surface`. The empty documents are deliberate: they establish ownership and freeze state without inventing endpoints.

---

# 5. Operation partition

| Bucket | Count | Detail |
|---|---:|---|
| IAM | 5 | login, me, user register/resolve/get |
| DOC | 6 | attachment metadata/content and submission/ticket attachments |
| SUB | 4 | submission create/get/patch and extract |
| MST | 16 | addresses, centres, change requests, equipment, models, service types |
| TKT | 5 | ticket list/create/get, decision, status |
| INV | 8 | materials, ticket materials, balances, transactions, decisions |
| CMP | 5 | verification status/issue, verify code, complete, feedback |
| Platform | 3 | `/health`, `/ready`, `/v1/config` |
| Legacy | 4 | `/v1/extract`, `/v1/visits` (POST/GET), `/v1/visits/{visit_id}` DELETE |
| **Total** | **56** | matches the committed snapshot |

**Legacy handling:** `POST /v1/extract` points to its live successor `POST /v1/submissions/{submission_id}/extract`. The `/v1/visits` prototype endpoints have no service successor; they remain deprecated until the Android client migrates.

---

# 6. Generation and drift control

The generator is deterministic:

```bash
backend/.venv/bin/python scripts/generate_service_openapi.py --check
backend/.venv/bin/python scripts/generate_service_openapi.py --write
```

- `--check` fails if any service contract is missing or differs from a fresh render.
- `--write` regenerates all 12 documents.
- The renderer copies only the operations assigned to a service and the component schemas reachable through `$ref`.
- Contract metadata carries the source SHA, contract state, freeze state, blockers, consumers and planned surface.
- The shared model validates service fields, phases, consumers, operation labels, the partition, legacy successors and frozen-state evidence.

The registry checker runs in CI after the OpenAPI snapshot check:

```bash
backend/.venv/bin/python scripts/check_api_contract_registry.py
backend/.venv/bin/python scripts/generate_service_openapi.py --check
```

Breaking changes remain governed by the existing `check_openapi_contract.py` snapshot diff. The registry does not replace that diff; it adds per-service ownership and a freeze ratchet on top of it.

---

# 7. Freeze status

| Freeze order | Contract set | Status |
|---:|---|---|
| 1 | IAM/session, gateway/error, audit/idempotency | Blocked — ADR-003/004/008/009/010 unsigned |
| 2 | Master data + identifiers | Blocked — D-02 unsigned |
| 3 | Ticket + job status | Blocked — D-01/D-02/D-07 unsigned |
| 4 | Inventory + commercial | Blocked — D-03/D-05 unsigned |
| 5 | Completion + notification | Blocked — D-03/D-04/D-07/PD-11 unsigned |
| 6 | Reporting + catalogue | Deferred — D-06 unsigned |

All 12 services are `contract_state: baseline` and `freeze_state: blocked`. This is intentional: P0-02 can complete the technical registry before P0-01 signs the decisions, but it must not declare a contract frozen without the signatures.

Gate 0's `CONTRACT-FREEZE` item therefore stays open for two reasons:

1. The service contracts are not signed/frozen.
2. P0-03's event schema registry is still in progress.

---

# 8. Verification

| Check | Result |
|---|---|
| Registry checker | **PASSED** — 12 services, 49 implemented, 3 platform, 4 legacy, 56 total |
| Generated contracts | **12 current** — `--check` passes |
| Registry tests | **10 passed** |
| Full script harness | **90 passed** (80 existing + 10 new) |
| Backend tests | **147 passed** |
| OpenAPI snapshot check | **PASSED** |
| Consumer contracts | **PASSED** |
| Android/backend parity | **PASSED** |
| PII scan | **0 findings** |

---

# 9. Limitations and residual risk

1. **Subsets, not deployables.** The service contracts are generated subsets of the monolith snapshot. They prove ownership and operation shape, not independent service deployment or gateway routing.
2. **Planned surface is metadata.** Future paths in `x-anita-planned-surface` are not OpenAPI operations and cannot be consumed yet.
3. **Five empty contracts.** NTF, AUD, GW, COM and RPT own no public operation in the current snapshot; their contracts are placeholders with freeze blockers.
4. **No signed freeze.** Gate 0 re-entry still needs the ADR/business decisions and P0-03.
5. **Consumer coverage is partial.** Only the dashboard consumer manifest exists; Android parity is checked through the model parity test, and website consumers start in R3.
6. **Legacy endpoints remain.** The `/v1/visits` and `/v1/extract` prototype routes are still served until the Android client migrates.

---

# 10. Next actions

| # | Action | Owner | Depends on |
|---|---|---|---|
| 1 | Sign ADR-003/004/008/009/010 and the D decisions in the freeze order | Architect / PO | P0-01 |
| 2 | Complete the P0-03 event schema registry | Backend / Architect | P0-02 baseline |
| 3 | Freeze contracts in order and record `signed_decisions` | Architect / Backend lead | Action 1 |
| 4 | Add consumer manifests for Android and Website flows | QA / client leads | Contract freeze |
| 5 | Re-run Gate 0 after the contract freeze and staging evidence | PO / Architect | Actions 1–3 |

**Status:** P0-02 is complete as an unsigned baseline and registry. The signed contract freeze remains a Gate 0 re-entry condition, not a hidden assumption.
