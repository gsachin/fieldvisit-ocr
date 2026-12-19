# MM Tasks — Material Management, microservices-based draft

> **Lens:** Architect (service boundaries, HLD/LLD) · TPO (deployables, feasibility, platform ownership) · BA (requirements, use cases) · PO (stories, acceptance)
> **Status:** DRAFT for review — **not build-ready** until §14 decisions are signed
> **Date:** 2026-12-13 · **Baseline:** HEAD `47cace2` + uncommitted T1–T9/T14 work
> **Target:** the existing 12-service microservices model (`docs/sdlc/09-microservices-architecture.md`), **not** a new service family
> **Reality check:** the code runs as a modular monolith today; extraction is gated (G1, DR-01…DR-08). This plan defines **service-shaped contracts and data ownership now**, so material management is extraction-ready and can run in the monolith behind the same interfaces until the gate opens.
> **Sources:** BRD v2.2, `modules/MOD-03-inventory.md`, `09-microservices-architecture.md`, `08-microservices-dry-run-report.md`, `28-mod07-finance-connector-scope.md`, `brd-traceability-audit-2026-12-13.md`, and the code.

---

## 1. Service stance

| Principle | Decision | Rationale |
|---|---|---|
| Service catalog | Reuse **MST, INV, RPT, NTF, AUD, GW, IAM, TKT**; add **ERP-CONN** only when OQ-08 opens | No new material service; the domain already has owners |
| Data ownership | One database per service; no shared tables, no cross-service joins | Standard boundary rule; the monolith currently shares one DB and must not encode that in contracts |
| Material reads in INV | INV keeps a local **material projection** fed by `material.changed` events | Avoids a synchronous MST call on every availability read |
| Consistency | No distributed transactions; single-service transactions + idempotent commands + outbox | Opening-stock import is split by owner rather than two-phase |
| Async by default | Audit, notifications, projections, low-stock alerts are event-driven | Loose coupling, replayable |
| Sync where needed | Availability, decisions, master writes | Latency and immediate feedback |
| ERP | ERP-CONN is the only credential holder; no ERPNext code/runtime | OQ-08/ADR-014 |
| Compatibility | Additive OpenAPI/event contracts, registry + freeze process | Existing governance |

### 1.1 Target runtime

```mermaid
flowchart TB
  subgraph Edge
    GW[GW — gateway]
    IAM[IAM — auth/roles]
  end
  subgraph Clients
    AND[Android]
    WEB[Dashboard BFF]
  end
  subgraph Domain services
    MST[MST — material master, images, requests, material import]
    INV[INV — ledger, balances, holds, availability, locations, opening-stock import]
    TKT[TKT — tickets; commands movements]
    RPT[RPT — reports, low-stock read, exports]
    NTF[NTF — notifications]
    AUD[AUD — audit log]
    COM[COM — quotations/POs]
  end
  ERP[ERP-CONN — gated]
  MDB[(MST DB)]
  IDB[(INV DB)]
  RDB[(RPT DB)]
  ST[(Object storage)]
  BUS[(Event bus / outbox)]

  AND --> GW --> IAM
  WEB --> GW
  GW --> MST & INV & TKT & RPT
  MST --> MDB & ST
  INV --> IDB
  RPT --> RDB
  TKT --> INV
  MST --> BUS
  INV --> BUS
  TKT --> BUS
  BUS --> RPT & NTF & AUD
  ERP -.-> COM
  ERP -.-> BUS
```

---

## 2. Service catalogue

| Service | Material-management responsibility | Owns data | Sync API exposed | Events produced | Events consumed | Scale unit | Failure / degradation |
|---|---|---|---|---|---|---|---|
| **MST** | material master, images, minimum level, material requests, materials CSV import | `materials`, image columns, `material_requests`, `import_batches_materials` | `/v1/materials*`, `/v1/material-requests*`, `/v1/imports/materials*` | `material.changed`, `material_request.created`, `material_request.resolved`, `import.applied` | — | 10k materials; image egress | MST down → search/barcode/master writes fail; Android uses last cached list, movement proposal blocked |
| **INV** | ledger, balances, holds, availability, locations, opening-stock import | `inventory_transactions`, `inventory_balances`, `inventory_holds`, `stock_locations`, `material_projection` | `/v1/inventory/*`, `/v1/stock-locations*`, `/v1/exports/inventory` (or via RPT) | `inventory.movement.proposed/approved/rejected`, `inventory.hold.changed`, `inventory.low_stock.detected`, `inventory.import.applied` | `material.changed` | 2k tickets/mo × lines; availability reads | INV down → no proposals/approvals/availability; field work queues offline |
| **TKT** | ticket movement command origin | tickets | `/v1/tickets/{id}/materials` (edge alias → INV command) | `ticket.material.requested` | `inventory.movement.*` | per visit | TKT down → no new tickets; existing movements unaffected |
| **RPT** | reports, inventory export, low-stock read model | read models, export jobs (future) | `/v1/reports/*`, `/v1/exports/*` | — | `inventory.movement.*`, `material.changed` | export 10k cap | RPT down → exports/reports unavailable; operations continue |
| **NTF** | low-stock alerts, request notifications | outbox/templates | — | delivery results | `inventory.low_stock.detected`, `material_request.*` | alert volume | NTF down → queued alerts, bounded retry |
| **AUD** | audit trail, FR-065 viewer | audit log | `/v1/audit` (read) | — | `audit.recorded` | high append volume | AUD down → outbox backlog; writes succeed, audit eventually |
| **GW** | routing, authn edge | — | — | — | — | RPS | 5xx/route fail → client retry |
| **IAM** | roles/teams/users | users/roles | existing | — | — | auth RPS | fail closed (401) |
| **ERP-CONN** (gated) | external ERP/finance mapping | `external_refs` | future | invoice request/result | COM facts | batch/day | ERP down → outbox/retry; manual CSV remains |

**No new service is introduced for material management.** Material requests and material CSV import belong to MST; opening stock belongs to INV; reporting/export to RPT.

---

## 3. Service boundaries and ownership

| Capability | Service | Why not another service |
|---|---|---|
| Material master + image | MST | Master data owns part/centre/model identity; images are master content |
| Material request | MST | It is a request to change master data, resolved by linking a material |
| Materials import | MST | Writes only MST-owned tables |
| Opening-stock import | INV | Must post ledger adjustments in the INV database |
| Ledger/balances/holds/locations | INV | Operational stock truth; no other service writes stock |
| Low-stock alert | INV emits, NTF delivers | Detection needs balances; delivery is NTF's job |
| Inventory export/report | RPT | Reporting surface; reads via events/API, owns no stock data |
| Finance/ERP | ERP-CONN | Single credential holder; COM/INV emit facts only |

**Forbidden:** INV reading MST tables; RPT reading INV tables directly; MST writing stock; COM calling finance.

---

## 4. Communication contracts

### 4.1 Sync (REST, gateway)

| Caller | Callee | Operation | Why sync |
|---|---|---|---|
| Dashboard BFF | MST | material CRUD, image upload/read, requests, materials import | operator feedback |
| Dashboard BFF | INV | availability, decisions, holds, locations, opening-stock import | immediate state |
| Android | MST | material search, barcode lookup, image | field UX (≤1 s barcode) |
| Android | INV | availability, propose movement | needs current stock |
| TKT | INV | propose movement (command, idempotent) | one owner of stock |
| INV | MST | **never at request time** (projection instead); fallback on projection miss only | avoid coupling |
| RPT | INV/MST | only via read models/events; no live join | isolation |

### 4.2 Async (events, outbox → bus)

| Event | Producer | Consumers | Payload (minimum) |
|---|---|---|---|
| `material.changed` | MST | INV (projection), RPT | material_id, code, name, part_number, category, unit, active, version, occurred_at |
| `material_request.created` | MST | NTF, AUD | request_id, barcode, requested_by, occurred_at |
| `material_request.resolved` | MST | NTF, AUD | request_id, status, material_id, resolved_by |
| `inventory.movement.proposed` | INV | RPT, NTF, AUD | transaction_id, ticket_id, material_id, qty, type, status |
| `inventory.movement.approved/rejected` | INV | RPT, TKT, NTF, AUD | transaction_id, status, balances delta |
| `inventory.hold.changed` | INV | RPT, AUD | hold_id, material_id, location_id, status |
| `inventory.low_stock.detected` | INV | NTF, RPT | material_id, location_id, on_hand, minimum_level, shortage |
| `inventory.import.applied` | INV | RPT, AUD | batch_id, row_count |
| `import.applied` | MST | RPT, AUD | batch_id, kind, row_count |
| `audit.recorded` | all | AUD | entity, entity_id, action, actor, before/after, request_id |

**Event rules:** CloudEvents envelope; `event_id` for idempotency; `occurred_at` for ordering; producers use the transactional outbox; consumers are idempotent. New event families require the event-freeze process — **none are allowed to be silently added**.

### 4.3 Read model: `material_projection` (INV)

| Column | Type | Source |
|---|---|---|
| material_id | UUID PK | MST |
| code, name, part_number, category, unit | text | MST |
| active | boolean | MST |
| version | integer | MST (`material.changed`) |
| updated_at | timestamptz | event time |

Availability joins this **local** table. Staleness SLO: ≤ 60 s; on miss, return ID-only row and log `MATERIAL_PROJECTION_MISS` — never block the availability read on MST.

---

## 5. Requirements by service

### 5.1 MST — Material master (FR-051, FR-052 data, FR-053 requests, FR-068 materials)

**API (additive):**

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/v1/materials` | any client | list/search |
| POST/PATCH | `/v1/materials[/{id}]` | inventory | code immutable; barcode unique |
| PUT/GET/DELETE | `/v1/materials/{id}/image` | inventory / any / inventory | storage + ETag |
| GET | `/v1/materials/by-barcode/{code}` | any | 404 `BARCODE_NOT_FOUND` |
| POST | `/v1/material-requests` | field | creates request |
| GET/PATCH | `/v1/material-requests[/{id}]` | inventory | queue/resolve |
| POST | `/v1/imports/materials` | inventory | dry-run/apply materials CSV |
| GET | `/v1/imports/materials/{id}` | inventory | batch + errors |

**DB (MST DB, migration equivalent):** `materials` + `description`, `minimum_level`, `image_*`; `material_requests`; `import_batches` (kind=`materials`) + errors.

**Stories:** US-MM-03/04/05 (master/image), US-MM-07/08 (requests), US-MM-13/14 (materials import).

**Outbox:** every write emits `material.changed` (version++), `material_request.*`, `import.applied`, `audit.recorded`.

### 5.2 INV — Ledger, balances, holds, availability (FR-023/024/025, FR-050, FR-054)

**Current code:** ledger/balances/holds/locations/availability already implemented in one module; it becomes the INV service unchanged in behaviour.

**Critical fix (DG-MM-01):** buckets currently mean added/consumed; FR-050 needs condition. Add `inventory_transactions.condition` (new|used) and derive balances from condition + type; rebuild must reproduce.

**API:** existing paths; add transaction filters (`transaction_type`, `location_id`, `centre_id`, `date_from/to`), keep availability as-is.

**DB (INV DB):** existing tables + `material_projection`; optional `condition` column; no direct MST tables.

**Events:** movement/hold/low-stock/audit as above. Low-stock detection runs after an approved movement changes on-hand below `minimum_level` (read from projection; level itself comes from `material.changed`).

**Stories:** US-MM-00 (buckets), US-MM-01/02 (views; UI lives in clients), US-MM-12 (holds UI consumes API), US-MM-09/11 (filters/export — export may live in RPT; see 5.3).

### 5.3 RPT — Reporting and export (FR-054, FR-035)

**API:** `GET /v1/reports/*` (existing), `GET /v1/exports/inventory` (new), `GET /v1/inventory/low-stock` can be served by INV or RPT; choose **INV** for live stock and **RPT** for historical reports. Export is RPT-owned (consistent with T9).

**Data:** read models fed by `inventory.movement.*` and `material.changed`; no direct INV DB access. Export cap 10k, audited.

**Stories:** US-MM-10 (dashboard uses INV/RPT), US-MM-11 (export).

### 5.4 NTF — Low-stock and request notifications

Consumes `inventory.low_stock.detected` and `material_request.created`; uses the reviewed template registry (add `inventory_low_stock`, `material_request_received`). No push in R1.2 (T13).

### 5.5 AUD — Audit viewer (FR-065)

Consumes `audit.recorded`; exposes `GET /v1/audit` for system admins (filters, cursor). Immutable storage. This makes material/hold/import changes verifiable.

### 5.6 ERP-CONN (gated)

Only after OQ-08/OQ-ERP-01/D-06. Adapter, invoice-request mapping from accepted quotation + approved PO + releases, `external_refs` writers, reconciliation. **No ERPNext code/runtime.** Adding the service requires registry/contract/event freeze changes.

---

## 6. Consistency and sagas

| Flow | Consistency model | Notes |
|---|---|---|
| Material create/update | single MST transaction + outbox | INV projection lags ≤60 s |
| Movement propose/approve | single INV transaction + outbox | TKT command is idempotent; balance + movement + audit-in-outbox commit together |
| Hold create/release | single INV transaction | row lock on material; lazy expiry |
| Materials import | single MST transaction per batch | all-or-nothing; no cross-service write |
| Opening-stock import | single INV transaction per batch | validates material ids/codes against projection; missing material = row error; posts adjustments |
| Low-stock alert | eventual | INV emits after approval; duplicate suppression by (material, location, day) |
| Audit | eventual | outbox; AUD consumer idempotent by event_id |
| ERP invoice request | eventual (gated) | outbox + external_refs; never a distributed transaction |

**No cross-service 2PC.** If a batch must touch two owners, it is split into two owner-scoped batches (materials then opening stock), which is also the operational workflow.

---

## 7. HLD

### 7.1 Availability read (sync, local projection)

```mermaid
sequenceDiagram
  participant A as Android/Dashboard
  participant GW
  participant INV
  participant DB as INV DB
  A->>GW: GET /v1/inventory/availability?view=&location_id=
  GW->>INV: forward (workload/user auth)
  INV->>DB: balances + material_projection + active holds
  INV-->>A: on_hand, new, used, proposed, held, available
```

### 7.2 Movement (TKT → INV, idempotent command)

```mermaid
sequenceDiagram
  participant T as TKT
  participant INV
  participant BUS as Outbox/Bus
  T->>INV: POST /internal/movements (Idempotency-Key)
  INV->>INV: validate material projection, serial, negative rule
  INV->>INV: transaction + balance + audit outbox
  INV-->>T: 201 movement
  INV->>BUS: inventory.movement.proposed
  BUS-->>NTF: notify approver (optional)
```

### 7.3 Low-stock alert

```mermaid
sequenceDiagram
  participant INV
  participant BUS
  participant NTF
  INV->>INV: approved movement below minimum_level
  INV->>BUS: inventory.low_stock.detected
  BUS->>NTF: template inventory_low_stock
  NTF-->>NTF: enqueue; provider dispatch (PD-11)
```

### 7.4 Materials then opening-stock import

```mermaid
sequenceDiagram
  participant D as Dashboard
  participant MST
  participant INV
  D->>MST: POST /v1/imports/materials (dry_run)
  MST-->>D: validated/errors
  D->>MST: apply
  MST->>MST: upsert materials + outbox material.changed
  D->>INV: POST /v1/imports/opening-stock (dry_run)
  INV-->>D: validated against projection/errors
  D->>INV: apply
  INV->>INV: adjustment ledger rows + balances
```

---

## 8. LLD

### 8.1 Data per service

**MST DB**

```sql
materials (
  id uuid pk, code text unique, name text, description text, unit text,
  category text, part_number text, barcode text, hsn_sac text,
  gst_rate_bp int, unit_price_minor int, serialised bool, active bool,
  minimum_level numeric(12,3), image_storage_key text, image_mime text,
  image_sha256 char(64), image_updated_at timestamptz, timestamps
);
material_requests (
  id uuid pk, barcode text, part_number text, note text,
  ticket_id uuid, requested_by uuid, status text,
  resolved_material_id uuid, resolved_by uuid, resolved_at timestamptz,
  timestamps
);
import_batches (id, kind, filename, sha256, row_count, error_count, status, created_by, created_at, applied_by, applied_at);
import_batch_errors (id, batch_id, row_number, field, message);
outbox_events (id, event_type, payload, occurred_at, published_at);
```

**INV DB**

```sql
inventory_transactions (... existing ..., condition text null);
inventory_balances (... existing ...);
inventory_holds (... existing ...);
stock_locations (... existing ...);
material_projection (material_id pk, code, name, part_number, category, unit, active, minimum_level, version, updated_at);
opening_stock_batches / errors (same shape as MST import, kind=opening_stock);
outbox_events (same shape);
```

**RPT DB:** read-model tables for movements/materials + export audit references (async).

### 8.2 Interfaces (internal)

| Service | Function | Contract |
|---|---|---|
| MST | `MaterialQuery.get(id/code)`; `MaterialChange.apply` | REST + `material.changed` |
| INV | `Availability.query`; `Movement.post`; `Hold.create/release`; `Balance.rebuild` | REST; idempotent commands |
| INV | `MaterialProjection.apply(event)` | event consumer, version-guarded |
| RPT | `InventoryReport.build/export` | REST; read models |
| NTF | `notify(template, payload, idempotency_key)` | event consumer |
| AUD | `append(event)`; `query(filters)` | event consumer + read API |

### 8.3 State machines

```mermaid
stateDiagram-v2
  [*] --> active
  active --> inactive: deactivate
  inactive --> active: reactivate
```

```mermaid
stateDiagram-v2
  [*] --> open: request
  open --> resolved: link material
  open --> rejected: reject
```

```mermaid
stateDiagram-v2
  [*] --> uploaded
  uploaded --> validated: dry-run clean
  uploaded --> rejected: errors
  validated --> applied: apply once
```

### 8.4 Security and idempotency

- Auth: user JWT or workload identity at GW; service-to-service tokens (ADR-003/016); service keys only for workload callers.
- Roles: master writes `inventory_user|master_data_admin|system_admin`; requests `field_visitor`; audit read `system_admin`.
- Idempotency: `Idempotency-Key` on material create/import apply/movement command/request create; event consumers keyed by `event_id`; projection updates guarded by `version`.
- Images: mime/size allow-list, sha256, private storage; no public bucket.
- Audit: every governed write emits `audit.recorded` in the same outbox transaction.

---

## 9. NFR allocation per service

| NFR | MST | INV | RPT | NTF | AUD |
|---|---|---|---|---|---|
| NFR-01 Security | image auth, role gate | movement/hold roles | export role | template access | system-admin read |
| NFR-02 Privacy | product images only | no PII in payloads | export scoping | no PII | retention |
| NFR-03 Reliability | idempotent master/import | idempotent commands | retry | outbox retry | consumer dedupe |
| NFR-04 Performance | 300 ms reads; image ETag | availability ≤300 ms; barcode ≤1 s end-to-end | export ≤10k | async | append |
| NFR-05 Usability | operator forms | — | filters | — | viewer |
| NFR-06 Availability | 99.5% | 99.5% | 99.0% | 99.0% | 99.5% |
| NFR-07 Auditability | material/request/import | movement/hold | export | delivery | immutable |
| NFR-08 Data quality | validators | qty/serial | — | — | — |
| NFR-10 Scalability | 10k materials/images | 2k tickets/mo, holds | exports | alerts | volume |
| NFR-11 Maintainability | additive migrations | reversible | contracts | templates | retention config |
| NFR-13 Operability | outbox lag | projection lag/low-stock | export failures | delivery backlog | ingest lag |

---

## 10. Migration / extraction path

| Step | Action | Gate |
|---|---|---|
| 0 | Keep the monolith modules but shape them as MST/INV packages: `services/materials/`, `services/inventory/`, `services/imports/`, `services/requests/` | none |
| 1 | Add the INV `material_projection` and `material.changed` outbox producer (even inside one DB) | none |
| 2 | Add outbox events and consumers (RPT/NTF/AUD) | G1 extraction gate for separate deploys |
| 3 | Split MST DB/INV DB and deploy MST, INV independently | DR-01…DR-08, Gate 0 |
| 4 | Move RPT to read models; ERP-CONN only after OQ-08 | G1/G2 |

**Extraction-readiness checklist for this scope:** no cross-service joins; local material projection; outbox on every write; idempotent commands; contracts registered; audit event; no shared tables.

---

## 11. Platform ownership

| Work | Android | Dashboard | MST | INV | RPT | NTF/AUD |
|---|---|---|---|---|---|---|
| Material master + image | read/display | CRUD/upload | **own** | projection | — | audit |
| Availability views | **own UI** | columns/filter | — | **own API** | — | — |
| Barcode/not-found/request | **own UX** | queue | **own** request | — | — | notify |
| Movements | propose | approve/reject | — | **own** | — | audit |
| Holds | read only | **own UI** | — | **own API** | — | audit |
| Low stock | — | panel | levels | **detect/emit** | optional | deliver |
| Import | — | **own UI** | materials | opening stock | — | audit |
| Export | — | download | — | live stock API | **own export** | audit |
| Audit viewer | — | **own UI** | — | — | — | **own API** |
| ERP | — | future finance view | — | facts | — | ERP-CONN |

---

## 12. Stories by service (unchanged IDs)

| Story | FR | Service(s) | Client | Size | Depends |
|---|---|---|---|---|---|
| US-MM-00 | FR-025/050 | INV | — | M | DG-MM-01 |
| US-MM-01 | FR-050 | INV (API already) | Android | S | US-MM-00 |
| US-MM-02 | FR-050 | INV | Dashboard | S | US-MM-00 |
| US-MM-03 | FR-051 | MST | — | M | DG-MM-03, D-05 |
| US-MM-04 | FR-051 | MST | Dashboard | M | US-MM-03 |
| US-MM-05 | FR-051/052 | MST | Dashboard | S–M | DG-MM-02 |
| US-MM-06 | FR-052 | MST | Android | S | US-MM-05 |
| US-MM-07 | FR-053 | MST | Android | S | — |
| US-MM-08 | FR-053 | MST | Dashboard | S | US-MM-07 |
| US-MM-09 | FR-054 | INV | — | S–M | US-MM-03 |
| US-MM-10 | FR-054 | INV/RPT | Dashboard | M | US-MM-09 |
| US-MM-11 | FR-054 | RPT | Dashboard | S | US-MM-09 |
| US-MM-12 | FR-025/054 | INV | Dashboard | S | DG-MM-06 |
| US-MM-13 | FR-068 | MST + INV | — | L | US-MM-03, D-05 |
| US-MM-14 | FR-068 | MST + INV | Dashboard | M | US-MM-13 |
| US-MM-15 | FR-061 | ERP-CONN | — | gated | OQ-08, D-06 |
| US-MM-16 | FR-065 | AUD | Dashboard | M | — |

---

## 13. Traceability

| FR | Service(s) | Stories | UAT |
|---|---|---|---|
| FR-023/024/025 | INV | US-MM-00 | UAT-12 |
| FR-050 | INV + clients | US-MM-00/01/02 | UAT-21 |
| FR-051 | MST | US-MM-03/04/05 | UAT-21 |
| FR-052 | MST + Android | US-MM-06 | UAT-21 |
| FR-053 | MST + clients | US-MM-07/08 | UAT-22 |
| FR-054 | INV + RPT | US-MM-09/10/11/12 | UAT-30 (adjacent) |
| FR-068 | MST + INV | US-MM-13/14 | — |
| FR-061 | ERP-CONN | US-MM-15 (gated) | — |
| FR-065 | AUD | US-MM-16 | UAT-30 |

---

## 14. Decisions

| ID | Decision | Recommended | Owner | Blocks |
|---|---|---|---|---|
| DG-MM-01 | Condition buckets: derive by type vs add `condition` | **Answered 2026-12-13:** add `inventory_transactions.condition` (new/used) + backfill; derive balances from condition + type; rebuild must reproduce. US-MM-00 implementation is not part of the A–F brief and changes the current positive/negative bucket semantics, so it needs its own story approval. | PO + Architect | INV, FR-050 |
| DG-MM-02 | Image storage | **Answered 2026-12-13:** MST columns + private object storage (key/MIME/SHA-256/updated-at on the row) | Architect | MST |
| DG-MM-03 | Minimum level scope | **Answered 2026-12-13:** material-level `minimum_level` (NUMERIC(12,3), ≥0) | Inventory controller | MST/INV |
| DG-MM-04 | Request ownership | MST | PO | MST |
| DG-MM-05 | Import split | Materials → MST; opening stock → INV | BA + Finance | MST/INV |
| DG-MM-06 | Hold policy | **Answered 2026-12-13:** a hold with no explicit expiry defaults to a 30-day TTL; explicit future expiries remain allowed; inventory roles unchanged. | Inventory controller | INV |
| DG-MM-07 | Projection staleness | ≤60 s, fallback ID-only | Architect | INV |
| DG-MM-08 | Low-stock notifications | Event → NTF, daily dedupe | PO | INV/NTF |
| D-05 | Part-master source/symbology | **Answered 2026-12-13:** signed-with-conditions is sufficient for code; part number is unique when present, barcode rules unchanged. Data conditions (≥95% extract, 20 labels, opening stock, UAT) remain external release gates. | Ops | MST |
| OQ-08/OQ-ERP-01/D-06 | ERP/billing | **Answered 2026-12-13:** OQ-08 A (Anita operational SoR, external finance SoR), OQ-ERP-01 = ERPNext, D-06 A (billing out of committed scope) | PO/Finance/IT | ERP-CONN (docs-only until billing is funded) |

**Assumed:** images are product photos, not personal data. **Unknown:** current master completeness (first dry run resolves).

---

## 15. Status

**STATUS: DRAFT — NOT BUILD-READY** for the master-data/image/ERP stories.

No material-management decision in the A–I scope remains unsigned. DG-MM-06 is **answered 2026-12-13** (30-day default hold TTL; inventory roles); DG-MM-01 is signed and implemented (`condition` + backfill + condition-based buckets); DG-MM-02/03 are answered and D-05 is confirmed (see §14). D-06 keeps billing out of committed scope, so ERP-CONN remains unavailable. The production-readiness gap register and pilot scope cut is `docs/sdlc/43-mm-production-readiness.md`; it lists the remaining data, migration, UAT, infrastructure and P1/P2 gaps. Service extraction is gated separately (G1, DR-01…DR-08); this plan is written so the code can be service-shaped now and extracted later without contract churn. **No ERPNext code or runtime is planned**; ERP-CONN is gated and external. The SDLC validator applies to the artifact tree, not this consolidated draft; split stories into `stories/US-MM-*` and update `modules/MOD-03-inventory.md` before running it.

**Exception (2026-12-13):** MM-A (holds UI), MM-B (material master fields), MM-C (material image API), MM-D (dashboard material master) and MM-E (Android image) have shipped. DG-MM-02/03 were answered and D-05 was confirmed signed-with-conditions (see §14 and §16). OQ-08/OQ-ERP-01 were recorded on 2026-12-13 (OQ-08 A; ERPNext) and D-06 keeps billing out of committed scope, so Story F remains a **docs-only spike** — no ERP code.

---

## 16. Implementation log

### MM-A — Holds UI (dashboard) — DONE 2026-12-13

- **Scope:** US-MM-12 client slice only. The holds API (`GET/POST /v1/inventory/holds`, `POST /v1/inventory/holds/{id}/release`) already exists; the hold service was not modified. No migration, schema, endpoint, event or error-code change.
- **Files:** `dashboard/app/(app)/inventory/holds/page.tsx`; `dashboard/app/(app)/inventory/holds/actions.ts`; `dashboard/domain/types.ts` (`InventoryHold`, `InventoryHoldList`, `MaterialSummary`); `dashboard/app/(app)/inventory/page.tsx` (Holds link); `dashboard/app/globals.css` (`.holds-table` grid); `architecture/boundaries.json` (four dashboard allow-list rows).
- **Behaviour:** inventory-role gate (`INVENTORY_ROLES`); list shows material code/name, location, quantity, status, expiry, creator and release timestamp/reason; create form uses material search (`GET /v1/materials?q=`) + active location select (`GET /v1/stock-locations`) with quantity, optional expiry and source note; active holds can be released with an optional reason. Server actions use `apiPost`, `requireRole`, `revalidatePath`, an idempotency key and `redirect` outside try/catch.
- **Invariant preserved:** the UI never writes balances; available = on-hand − proposed − held is computed by the service, and holds never change on-hand.
- **Verification:** dashboard `typecheck`, `lint`, `test` (21 passed) and `build` (route `/inventory/holds` emitted); backend `pytest tests -q` (394 passed), `pytest ../scripts/tests -q` (161 passed), OpenAPI strict (96/120/161, 0/0), registry, service-contract generator, doc counts, architecture boundaries (0 new) and PII scan (0 findings) all pass. **Not verified:** the flow was not executed against a running backend+dashboard stack in this session (no server was started).
- **Gate outcome:** DG-MM-02/03 were answered and D-05 confirmed on 2026-12-13 (see §14); Story F stays gated on OQ-08/D-06.

### MM-B — Material master API fields (description, minimum level, image metadata) — DONE 2026-12-13

- **Scope:** US-MM-03 API slice for the fields needed by the pilot (≥95% completeness, minimum level, image readiness). No image upload/read endpoint (Story C), no dashboard master UI (Story D), no ERP/valuation.
- **Decisions applied:** DG-MM-03 = material-level `minimum_level`; DG-MM-02 = MST columns + private object storage (only key/MIME/SHA-256/updated-at on the row); D-05 = signed-with-conditions is sufficient for code, part number is unique when present.
- **DB:** migration `0025_material_master_fields` adds `materials.description TEXT NULL`, `minimum_level NUMERIC(12,3) NULL` with `CHECK (minimum_level IS NULL OR minimum_level >= 0)`, `image_storage_key VARCHAR(255) NULL`, `image_mime VARCHAR(100) NULL`, `image_sha256 CHAR(64) NULL`, `image_updated_at TIMESTAMPTZ NULL`, plus a partial unique index on `part_number WHERE part_number IS NOT NULL`. The migration refuses to run while existing part numbers are duplicated (D-05 data remediation must land first). Downgrade drops the index, check and columns.
- **API:** additive fields only. `MaterialCreate`/`MaterialUpdate` accept `description` (trimmed, ≤2000) and `minimum_level` (≥0; null clears); `MaterialOut` returns `description`, `minimum_level`, and derived `has_image` (never the storage key). Existing create/update routes are unchanged. A duplicate part number returns 409 `PART_NUMBER_DUPLICATE`.
- **Behaviour:** create/patch trim the description, store the minimum level as NUMERIC(12,3), preserve barcode normalisation/uniqueness, enforce part-number uniqueness (pre-check plus `IntegrityError` race mapping), and keep the existing before/after audit on `material.created`/`material.updated`. A no-op re-save of a row's own part number is allowed.
- **Deliberately not added:** image upload/read endpoints (C); part-number immutability after the first approved stock movement (MOD-03 INV-01 mentions it, but Story B only scopes uniqueness — record it for a later story if required).
- **Files:** `backend/app/db/models/inventory.py`; `backend/migrations/versions/0025_material_master_fields.py`; `backend/app/api_schemas/inventory.py`; `backend/app/services/inventory.py`; `backend/tests/test_material_update.py`; `backend/tests/test_inventory_balance_projection.py` and `backend/tests/test_legacy_location_drop.py` (seed old revisions with revision-scoped SQL instead of the current ORM model); `docs/openapi.json`; `architecture/api_contract_registry.json` (snapshot hash); `contracts/openapi/*.yaml`; `docs/sdlc/{plan-state,22-codebase-status-review}.md` (generated counts); `TASK_STATUS.md`.
- **Verification:** focused material tests pass; full backend **397 passed**; scripts **161 passed**; migration `0025` up/down/up + `alembic check` clean; OpenAPI strict 96/120/161 with 0 breaking / 0 additive / 0 warnings after `--update`; registry, service-contract generator, doc counts, architecture boundaries (0 new) and PII scan (0 findings) all pass.
- **Risk:** the unique part-number index will block the migration on production data until D-05 duplicate remediation is complete (intentional guard). The D-05 conditions (≥95% extract, 20-label scan, opening-stock reconciliation, UAT-21…24) remain external release gates.

### MM-C — Material image API — DONE 2026-12-13

- **Scope:** US-MM-05 API slice for product images. No dashboard master UI (Story D) and no Android client (Story E).
- **Decision applied:** DG-MM-02 = MST columns + private object storage. The bytes are never stored in the database.
- **API:** `PUT /v1/materials/{material_id}/image` (inventory role; multipart `file`) accepts JPEG/PNG/WebP up to 5 MB, verifies the declared MIME against the file signature, writes the object at `materials/<material-id>/<sha256>.<ext>`, sets `image_storage_key/mime/sha256/updated_at`, and returns the material (with `has_image=true`). `GET /v1/materials/{material_id}/image` (any authenticated caller) streams the bytes with `Cache-Control: private, max-age=300`, a quoted `ETag` equal to the SHA-256, and `X-Content-Type-Options: nosniff`. `DELETE /v1/materials/{material_id}/image` (inventory role) clears the fields, deletes the object and returns 204.
- **Errors (additive):** `415 MATERIAL_IMAGE_INVALID` for an unsupported MIME, `422 MATERIAL_IMAGE_INVALID` for empty/signature-mismatched bytes, `413 MATERIAL_IMAGE_TOO_LARGE` above 5 MB. A missing image returns the standard 404 `NOT_FOUND`.
- **Storage:** added `save_at(storage_key, content)` to the existing storage protocol and both adapters (local + S3). Existing content-addressed `save()` behaviour is unchanged. Replacing an image writes the new object first, commits the row, then deletes the previous object; a failed commit leaves the old row intact (at worst a new orphan object). Re-uploading identical bytes is a no-op for the audit trail.
- **Audit:** `material.image_updated` records `before`/`after` (`has_image`, `mime`, `sha256`) plus `operation: upload|delete`, in the same transaction as the row change.
- **Files:** `backend/app/services/inventory.py`; `backend/app/api/v1/inventory.py`; `backend/app/integrations/storage/{base,local,s3}.py`; `backend/app/api/uploads.py` (caller-selectable problem code/label, defaults unchanged); `backend/tests/test_material_image.py`; `docs/openapi.json`; `architecture/api_contract_registry.json` (snapshot hash/counts + 3 INV operations); `contracts/openapi/*.yaml`; `scripts/tests/test_api_contract_registry.py` (operation count 120→123); `docs/sdlc/{plan-state,22-codebase-status-review}.md` (generated counts); `TASK_STATUS.md`.
- **Verification:** image tests **4 passed**; full backend **401 passed**; scripts **161 passed**; OpenAPI strict 97/123/162 with 0 breaking / 0 additive / 0 warnings after `--update`; registry (116 implemented + 3 platform + 4 legacy = 123), service-contract generator, doc counts, architecture boundaries (0 new) and PII scan (0 findings) all pass. No migration was needed (MM-B already added the columns).
- **Risk:** `GET` streams through the API rather than redirecting to a signed URL, so image egress consumes backend bandwidth (bounded at 5 MB). The S3 key is exactly the DB storage key (no extra `S3_PREFIX` prepended) to match the specification; a deployment that requires all objects under a prefix must align the adapter and the stored key. Conditional `If-None-Match`/304 is not implemented; the ETag is present for caches but not negotiated.

### MM-D — Dashboard material master — DONE 2026-12-13

- **Gate:** MM-B and MM-C complete; DG-MM-02/03 answered. No backend, schema or contract change in this story.
- **Files:** `dashboard/app/(app)/admin/materials/page.tsx`; `dashboard/app/(app)/admin/materials/actions.ts`; `dashboard/app/api/materials/[id]/image/route.ts` (BFF image proxy); `dashboard/domain/types.ts` (`MaterialMaster`, `MaterialMasterList`); `dashboard/components/NavLinks.tsx`; `dashboard/app/globals.css` (`.material-card`/`.material-thumb`); `dashboard/infrastructure/api.ts` (`apiPutForm`, `apiDelete`, 204 handling); `architecture/boundaries.json` (allow-list rows).
- **Behaviour:** `MASTER_DATA_ROLES` page gate. Search by code/name; the list shows thumbnail, code/name, part number, category, minimum level and active/inactive state. Create and edit cover code (read-only after creation), name, description, unit, category, part number, barcode, HSN/SAC, GST (basis points, 1800 = 18%), serialised, default location, minimum level and image upload/replace. Materials are deactivated/reactivated, never deleted; the field list (`include_inactive=false`) hides them while ledger history remains. Invalid/negative minimum levels are rejected in the action and again by the backend. Image upload goes through the BFF (`PUT` multipart) and thumbnails are served by a session-gated BFF proxy with `private, no-store`.
- **Audits:** create/update/deactivate use `material.created`/`material.updated`; image upload/replace/remove use `material.image_updated`, all in the backend transaction.
- **Verification:** dashboard `typecheck` pass; `lint` pass (0 warnings); `test` 21 passed; `build` success (`/admin/materials`, `/api/materials/[id]/image` emitted); architecture boundaries 0 new (dashboard 85 baseline exceptions); PII 0 findings; OpenAPI strict 97/123/162 unchanged; registry/generator/doc-counts unchanged.
- **Not verified:** the create-with-image → thumbnail, deactivate → field-list-hidden and audit flows were not executed against a running backend+dashboard stack in this session.
- **Risk:** the admin list is capped at the API's 200-row limit (search narrows it); GST is entered in basis points rather than percent; the BFF image proxy deliberately disables caching so an upload is visible immediately.

### MM-E — Android material image — DONE 2026-12-13

- **Gate:** MM-C complete. No master CRUD was added to mobile.
- **API:** additive `has_image` on the barcode lookup response (`MaterialWithAvailability`) so the client can decide whether to request the private image. No new operation or table.
- **Android DTOs:** `MaterialOut.hasImage` and `MaterialWithAvailability.hasImage` default to `false`; `ignoreUnknownKeys` remains on, so older responses and future storage-key fields are safe.
- **Loading/caching:** `ApiClient.downloadImage` uses the same authenticated OkHttp client (bearer/refresh/endpoint interceptor) and sends `If-None-Match` with the cached ETag. `MaterialImageCache` stores bytes plus the server SHA-256 ETag in `cacheDir/material-images`; a 304 reuses the cached bytes, a 200 replaces them, and a 404 clears the entry. The cache is in the system cache directory, so Android may evict it.
- **UI:** the material search list, the selected material and the scanned-material result show a 44–56 dp thumbnail; the placeholder is shown when `has_image` is false, while loading, or when the image is absent/undecodable. Images are decoded off the main thread and each id is loaded once per screen.
- **Files:** `android/.../data/ServiceModels.kt`; `android/.../data/ApiClient.kt`; `android/.../data/MaterialImageCache.kt` (new); `android/.../data/FieldRepository.kt`; `AppContainer.kt`; `android/.../ui/inventory/MaterialViewModel.kt`; `android/.../ui/inventory/MaterialScreen.kt`; `ServiceContractTest.kt`; `MaterialImageCacheTest.kt` (new); backend `app/api_schemas/inventory.py`; `backend/tests/test_material_image.py`; `docs/openapi.json`; `architecture/api_contract_registry.json`; `contracts/openapi/*.yaml`; generated counts; `TASK_STATUS.md`.
- **Verification:** Android `:app:testDebugUnitTest --offline` **BUILD SUCCESSFUL — 64 tests / 0 failures / 0 errors**; backend **402 passed**; scripts **161 passed**; OpenAPI strict 97/123/162 with 0/0/0 after `--update`; registry (116+3+4=123), service-contract generator, doc counts, architecture boundaries (0 new) and PII scan (0 findings) all pass. No migration.
- **Not verified:** the image flow was not run on a device/emulator against a live backend; no UAT-21/22 device campaign was performed.
- **Risk:** the disk cache has no explicit size cap (bounded by the 5 MB image limit and the OS cache eviction). Search results with images can trigger several private downloads, mitigated by the once-per-id/per-screen guard and ETag caching.

### MM-F — ERP/valuation decision record + spike — DOCS DONE 2026-12-13 (code remains gated)

- **Decision record:** OQ-08 Option A (Anita operational SoR; ERPNext financial SoR) and OQ-ERP-01 = ERPNext are recorded in `docs/sdlc/13-m0-decision-pack.md` (2026-12-13 delegated attestation). They are study-local OQs, not new entries in the 8-entry `business_decisions` list of `architecture/decision_log.json`. D-06 remains Option A: billing out of committed scope under ADR-014.
- **Deliverable:** `docs/sdlc/42-erp-valuation-spike.md` — one page covering the adapter interface, `external_refs` writers, invoice-request mapping, reconciliation, registry/event-freeze steps, open inputs and explicit non-goals.
- **Not built:** no ERPNext code/runtime, no finance models/migrations/endpoints/events, no valuation ledger, no invoice/payment fields in COM, no dual-write.
- **Next gate:** if billing is ever funded, revise D-06 explicitly and complete the OQ-ERP-01 questionnaire inputs before any Phase 1 work.

### MM-G — US-MM-00 condition buckets (DG-MM-01) — DONE 2026-12-13

- **Gate:** DG-MM-01 signed 2026-12-13. This is a deliberate semantic change to the existing buckets; it is outside the original A–F brief and was explicitly approved.
- **DB:** migration `0026_inventory_condition` adds `inventory_transactions.condition` (`new|used`, non-null, check constraint) and backfills legacy rows by type/sign: used/damaged/replaced → used; negative adjustment → used; returned/positive adjustment → new. It then rebuilds `inventory_balances.new_quantity`/`used_quantity` in the same migration. Downgrade restores the old sign-based buckets before dropping the column.
- **Bucket rule:** `new_quantity` is **net signed stock of new-condition rows** (a negative new-condition movement reduces it); `used_quantity` is the **gross used/collected flow** (absolute quantity of used-condition rows). `on_hand` remains the signed sum of all approved rows; pending proposals still only affect `proposed_signed`. Legacy totals are preserved by the backfill rule.
- **API:** `MaterialTxnCreate.condition` is optional (`new|used`); omitted, the service derives it (used/damaged/replaced → used; returned/positive adjustment → new; negative adjustment → used). `MaterialTxnOut` returns `condition`. No new endpoint or error code; an unknown value is a normal 422.
- **Clients:** dashboard `MaterialTransaction` gained `condition` and the movement detail shows it; Android `MaterialTxnOut` gained a nullable `condition` with a default. No condition selector was added in MM-G; US-MM-01/02 delivered it in MM-I.
- **Files:** `backend/app/db/models/inventory.py`; `backend/migrations/versions/0026_inventory_condition.py`; `backend/app/api_schemas/inventory.py`; `backend/app/services/inventory.py`; `backend/app/cli.py`; `backend/tests/test_inventory_condition_buckets.py` (new); `backend/tests/{test_inventory_balance_projection,test_legacy_location_drop,test_commercial_quotations}.py`; `backend/tests/step5_support.py`; `docs/openapi.json`; `architecture/api_contract_registry.json`; `contracts/openapi/*.yaml`; `dashboard/domain/types.ts`; `dashboard/app/(app)/inventory/[id]/page.tsx`; `android/.../data/ServiceModels.kt`; generated counts; `TASK_STATUS.md`.
- **Verification:** backend **406 passed** (4 new condition tests incl. migration 0026 backfill/rebuild); scripts **161 passed**; migration `0026` up/down/up + `alembic check` clean; OpenAPI strict 97/123/162 with 0/0/0; registry, service-contract generator, doc counts, architecture boundaries (0 new) and PII scan (0 findings) pass; dashboard typecheck/lint/21 tests/build pass; Android **64 tests / 0 failures**.
- **Risk:** existing rows are classified by type/sign, not by physical inspection; a negative adjustment is treated as used, so any historical new-stock shrinkage is now in the used flow. The mobile/dashboard forms cannot yet choose the condition, so new movements rely on the type/sign default until US-MM-01/02. `used_quantity` is a gross flow, not a net used-stock balance; a future net-used view would be a new field.

### MM-H — DG-MM-06 hold TTL — DONE 2026-12-13

- **Gate:** DG-MM-06 signed 2026-12-13: a hold with no explicit expiry defaults to a 30-day TTL; explicit future expiries remain allowed; inventory roles unchanged.
- **Behaviour:** `create_hold` sets `expires_at = now + 30 days` when the request omits it. Explicit future expiries are still stored as supplied, and an expiry in the past still fails validation. Lazy expiry continues to run on hold/availability reads.
- **Files:** `backend/app/services/inventory.py` (`HOLD_DEFAULT_TTL_DAYS`, default-expiry branch); `backend/tests/test_inventory_serials_holds_override.py` (default TTL + explicit expiry test); `dashboard/app/(app)/inventory/holds/page.tsx` (blank expiry hint now says “expires after 30 days”); `docs/sdlc/mm-tasks.md`, `TASK_STATUS.md`, generated counts.
- **Verification:** holds tests **4 passed**; full backend **407 passed**; scripts **161 passed**; dashboard typecheck/lint/21 tests/build; OpenAPI/registry/generator unchanged; doc counts 407/161/97/123/162; boundaries 0 new; PII 0 findings. No migration.
- **Not verified:** the UI text/default was not exercised against a running dashboard+API stack; the API test covers the default and explicit expiry.
- **Risk:** the 30-day clock starts at creation, not at first use; existing active holds created before this change keep their original (possibly NULL) expiry. A one-off backfill of legacy NULL-expiry holds was not performed because the policy applies to new holds.

### MM-I — US-MM-01/02 condition clients — DONE 2026-12-13

- **Scope:** client slices for the DG-MM-01 condition model. No backend, schema or contract change.
- **Android (US-MM-01):** the movement form now has New / Used-collected condition chips and sends `condition` in `MaterialTxnCreate`. The default follows the movement type/direction (`used/damaged/replaced` → used; `returned`/positive adjustment → new; negative adjustment → used), and the user can override it. The selected condition is reset when the type or adjustment direction changes.
- **Dashboard (US-MM-02):** the availability table on `/inventory/locations` now shows **New** and **Used/collected** columns and links to the existing `view=new_for_replacement` / `view=used_collected` API filters. The inventory movement detail already shows `condition` from MM-G.
- **Files:** `android/.../data/ServiceModels.kt`; `android/.../ui/inventory/MaterialForm.kt`; `android/.../ui/inventory/MaterialScreen.kt`; `MaterialFormTest.kt`; `dashboard/app/(app)/inventory/locations/page.tsx`; `dashboard/app/globals.css`; `docs/sdlc/mm-tasks.md`, `TASK_STATUS.md`.
- **Verification:** Android **66 tests / 0 failures** (`:app:testDebugUnitTest --offline`); dashboard `typecheck` / `lint` / 21 tests / `build` pass; OpenAPI, registry, service contracts and backend tests unchanged (407 backend, 161 scripts).
- **Not verified:** the condition chips and dashboard view filters were not exercised on a device or a running dashboard+API stack.
- **Risk:** changing the movement type/direction resets the condition to its type default, so an explicit override must be re-applied after such a change. The dashboard view links intentionally replace the query string (they do not preserve unrelated filters).

### MM-K — P0 migration-safety tooling — DONE 2026-12-13 (rehearsal evidence remains external)

- **Scope:** repository-side preflight/postflight for migrations `0025`/`0026`; no schema, API or business-feature change.
- **Tooling:** `scripts/mm_migration_check.py` (read-only) reports duplicate part numbers, condition distribution/invalid rows, materialised balance drift and active holds with NULL expiry. It exits non-zero on duplicates/drift/invalid conditions; `--strict` also fails on NULL-expiry holds. `docs/sdlc/44-mm-migration-runbook.md` covers backup, preflight, 0025/0026 upgrade, projection parity, legacy-hold decision (A: created_at + 30 days; B: leave), rollback and the evidence pack.
- **Legacy holds:** the checker reports the count/oldest created_at; no automatic backfill is performed because that is an inventory-controller policy decision.
- **Files:** `scripts/mm_migration_check.py` (new); `scripts/tests/test_mm_migration_check.py` (new); `docs/sdlc/44-mm-migration-runbook.md` (new); `docs/sdlc/43-mm-production-readiness.md` (scope approval + runbook links); `docs/sdlc/mm-tasks.md`, `TASK_STATUS.md`.
- **Verification:** checker tests **4 passed**; full script suite **165 passed**; docs-only otherwise (backend/API/contracts unchanged).
- **Not verified:** the actual production-size rehearsal, duplicate remediation and legacy-hold decision must run on a staging copy; this repository contains no real master-data extract or staging database.

### MM-L — US-MM-09 ledger filters — DONE 2026-12-13

- **Scope:** additive filters on `GET /v1/inventory/transactions`; no new endpoint or schema.
- **API:** `transaction_type` (used/damaged/returned/replaced/adjustment), `location_id`, `centre_id`, `date_from`, `date_to` alongside the existing `status`, `ticket_id`, `material_id`, `limit` and `cursor`. Unknown transaction types and an inverted date range are 422s. Filters compose with the existing cursor.
- **Tests:** new `tests/test_inventory_filters.py` covers type, location, centre, date-window, combined filters and validation.
- **Files:** `backend/app/api/v1/inventory.py`; `backend/app/services/inventory.py`; `backend/tests/test_inventory_filters.py`; `docs/openapi.json`; `architecture/api_contract_registry.json` (snapshot hash); `contracts/openapi/*.yaml`; generated counts; `TASK_STATUS.md`.
- **Verification:** filter tests **3 passed**; backend **410 passed**; scripts **165 passed**; OpenAPI strict 97/123/162 with 0/0/0; registry, service-contract generator, doc counts, boundaries (0 new) and PII (0 findings) pass.
- **Not verified:** no dashboard filter controls were added (US-MM-10/client scope; delivered in MM-M); the API filters were not exercised against a running dashboard.

### MM-M — US-MM-10 dashboard ledger filters — DONE 2026-12-13

- **Scope:** dashboard controls for the US-MM-09 ledger filters; no API, schema, migration or contract change.
- **UI:** `/inventory` gained a **Movement ledger** panel with a no-JS GET form for movement type, stock location, centre and a From/To date range (UTC). The table shows when, material (code and stock location), movement and condition, ticket, status and submitter, newest first, 50 per page. An **Older movements** link follows the API cursor and keeps the active filters; **Clear** resets them.
- **Validation:** `dashboard/lib/inventory-ledger.ts` forwards only allow-listed movement types, well-formed UUIDs and ISO dates; malformed values are dropped, and `from > to` is blocked in the UI before the API's 422. Cursors are shape-checked (`created_at|uuid` base64url) before being forwarded. Date-only inputs expand to inclusive UTC day boundaries.
- **Tests:** `dashboard/lib/inventory-ledger.test.ts` covers defaults, full filter mapping, invalid-value dropping, inverted ranges, every allowed movement type, cursor validation and filter-preserving paging hrefs.
- **Files:** `dashboard/app/(app)/inventory/page.tsx`; `dashboard/lib/inventory-ledger.ts` (new); `dashboard/lib/inventory-ledger.test.ts` (new); `dashboard/app/globals.css`; `docs/sdlc/{43-mm-production-readiness,mm-tasks}.md`, `TASK_STATUS.md`.
- **Verification:** dashboard **9 new tests / 30 passed**; typecheck, lint and build pass; backend **410 passed**, scripts **165 passed**; OpenAPI strict 97/123/162 unchanged; registry, service-contract generator, doc counts, boundaries (0 new) and PII (0 findings) pass.
- **Not verified:** not exercised against a running dashboard+API stack (no seeded ledger data); no browser E2E for the form, pager or empty states.
- **Risk:** date filters are UTC days while ledger timestamps are rendered in the browser locale, so a movement near midnight IST can look like it falls on the adjacent day. Centre options come from active centres (limit 200); merged/inactive centres can only be selected by URL id. `transaction_type`/`created_at` are still unindexed (MM-L risk); a large-ledger range scan may be slow.
