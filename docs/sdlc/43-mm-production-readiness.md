# Material Management — Production Readiness Gap Register & Pilot Scope Cut

> **Lens:** PO + TPO + Architect + Finance/Ops · **Status:** PILOT SCOPE APPROVED 2026-12-13 — P0 evidence pending · **Date:** 2026-12-13
> **Inputs:** `mm-tasks.md`, `TASK_STATUS.md`, `13-m0-decision-pack.md`, `42-erp-valuation-spike.md`, current test/gate results
> **Verdict:** **Not production-ready for all material-management functional requirements.** The A–I code slices are complete and green, but production cutover is blocked by data, migration rehearsal, UAT, infrastructure and unbuilt/gated requirements.
> **Scope decision:** the §3 pilot in/out cut was approved 2026-12-13 via delegated chat attestation `chat-attestation-2026-12-13-mm`. Migration rehearsal procedure: `44-mm-migration-runbook.md`; read-only checker: `scripts/mm_migration_check.py`.

## 1. Evidence snapshot (2026-12-13)

| Check | Result |
|---|---|
| Backend tests | **410 passed** |
| Script tests | **165 passed** |
| Android unit tests | **66 passed / 0 failures** |
| Dashboard | typecheck, lint, **30 tests**, build all pass |
| OpenAPI | 97 paths / 123 operations / 162 schemas; 0 breaking / 0 additive / 0 warnings |
| Migrations | `0025` and `0026` up/down/up + `alembic check` clean on disposable SQLite |
| Governance | decision log, registry, service contracts, boundaries, PII all pass |

This proves the code and contracts, **not** production data, UAT, infrastructure or release evidence.

## 2. Decision state

| Decision | State |
|---|---|
| DG-MM-01 condition buckets | Signed and implemented |
| DG-MM-02 image storage | Answered (MST columns + object storage) |
| DG-MM-03 minimum level | Answered (material-level) |
| DG-MM-06 hold policy | Signed and implemented (30-day default TTL) |
| D-05 part master / barcode | Signed **with conditions**; data conditions unmet |
| OQ-08 / OQ-ERP-01 | Recorded (Option A / ERPNext); F remains docs-only |
| D-06 billing | Signed — billing out of committed scope |
| DG-MM-04 request ownership | **Unsigned** |
| DG-MM-05 import split | **Unsigned** |
| DG-MM-07 projection staleness | Recommendation not formally signed; current projection is transactional (no lag) |
| DG-MM-08 low-stock notifications | **Unsigned** |

## 3. Recommended pilot scope cut

**In the pilot (code-complete today):**
- Holds: reservation, release, lazy expiry, 30-day default TTL (A/H).
- Material master: description, minimum level, image metadata, image upload/read/delete (B/C).
- Dashboard master: search, create/edit, image, deactivate/reactivate, no delete (D).
- Android: material image with ETag cache + placeholder (E); condition selector (I).
- Availability: condition buckets, new/used views, dashboard columns/filters (G/I).
- Ledger filters: API + dashboard controls (US-MM-09/10) — delivered 2026-12-13.
- Role gates, audits, migration/backfill, contracts.

**In the pilot only with conditions:**
- Material master ≥95% completeness (D-05).
- Part numbers unique before migration 0025; condition backfill reviewed before 0026.
- Image storage proven against the deployed S3 bucket.

**Recommended out/deferred (must be explicitly signed off):**
- FR-053 material requests (US-MM-07/08) — DG-MM-04 unsigned.
- FR-068 materials/opening-stock import (US-MM-13/14) — DG-MM-05 unsigned.
- FR-054 low-stock detection/alerts, export (DG-MM-08/scope decisions).
- FR-065 audit viewer (US-MM-16) — no gate, but not built.
- FR-061 ERP/valuation — D-06 keeps billing out; docs-only spike.

## 4. Gap register

| ID | Gap | FR / story | Current state | Gate / blocker | Owner | Smallest action | Exit evidence |
|---|---|---|---|---|---|---|---|
| P0-01 | Master data ≥95% complete | FR-051 / D-05 condition | No real extract; repo has no materials data | D-05 data condition | Data/Stores | Load the real item-master extract; run the validator | Clean ≥95% report |
| P0-02 | Barcode symbology validated | FR-051 / D-05 condition | No real-label test | D-05 data condition | Ops/Stores | Scan at least 20 real labels | Signed scan sheet |
| P0-03 | Opening stock reconciled | FR-068 / D-05 condition | No physical-count evidence | D-05 data condition | Stores/Finance | Import opening stock; reconcile within 3% | Reconciliation report |
| P0-04 | UAT-21…24 | FR-050/051/052 | Not run | D-05/UAT inputs | QA/PO | Execute UAT-21…24 | Signed UAT result |
| P0-05 | Migration 0025 duplicate part numbers | FR-051/MM-B | Guard aborts duplicates; no remediation on real data | Real data | Data/Stores | `scripts/mm_migration_check.py --check` duplicate report; remediate; rerun | Staging migration clean |
| P0-06 | Migration 0026 production-size rebuild | DG-MM-01 | Disposable SQLite only | Real data/staging | Architect/DBA | Rehearse with `44-mm-migration-runbook.md`; measure lock/time; verify drift and counts | Rehearsal report + rollback |
| P0-07 | Gate 0 / release evidence | Release process | NO-GO/blocked | SRE/TPO | SRE/TPO | Close Gate 0, release evidence and image/security gates | Gate 0 GO record |
| P0-08 | S3/Pod Identity round trip | MM-C | Local storage only in tests | AWS/IAM | SRE/Backend | Apply Pod Identity; PUT/GET/DELETE a material image on S3 | S3 round-trip evidence |
| P0-09 | Device/UAT image + condition flow | MM-E/MM-I | No device campaign | Device/QA | QA | Run the Android image/condition flow on a device | UAT note + screenshots |
| P0-10 | Load/soak for holds/images | NFR-04/10 | No evidence | Staging | QA/Backend | Measure holds list/create/release and image PUT/GET at 2× load | p95/error report |
| P1-01 | Ledger filters (type/location/centre/date) | FR-054 / US-MM-09/10 | **DONE 2026-12-13**: API filters + dashboard controls | None | Backend/UI | — | API + dashboard tests; contract unchanged |
| P1-02 | Low-stock detection/alerts | FR-054 (DG-MM-08) | `minimum_level` stored, no detection/event | DG-MM-08 unsigned | INV/NTF | Sign policy; add detection + event + NTF template | Event + alert test |
| P1-03 | Inventory export | FR-054 / US-MM-11 | No RPT export | Scope/RPT ownership | RPT/Backend | Define export scope and cap | Export + audit test |
| P1-04 | Material requests | FR-053 / US-MM-07/08 | Not built | DG-MM-04 unsigned | MST/PO | Sign ownership; build request queue/resolve | UAT-22 |
| P1-05 | Materials/opening-stock import | FR-068 / US-MM-13/14 | Not built | DG-MM-05 unsigned | MST/INV | Sign split; build dry-run/apply + errors | Dry-run/apply evidence |
| P1-06 | Audit viewer | FR-065 / US-MM-16 | Audit rows exist; no viewer | Scope | AUD/System admin | Define filters and build read API/UI | UAT-30 |
| P1-07 | ERP/valuation | FR-061 / US-MM-15 | Docs-only spike | D-06 out | PO/Finance | Do not build; revisit D-06 | Signed decision |
| P2-01 | Legacy holds with NULL expiry | DG-MM-06 | New holds get 30 days; old NULLs unchanged | Policy decision | Inventory controller | Decide A (created_at + 30 days) or B (leave); checker reports the count; procedure in `44-mm-migration-runbook.md` §4 | Signed decision + audit if A |
| P2-02 | Condition backfill classification | DG-MM-01 | Type/sign heuristic; negative adjustment → used | Data review | Inventory controller | Export the legacy classification for review | Signed review |
| P2-03 | S3 key/prefix alignment | MM-C | Key is `materials/...`; `S3_PREFIX` not applied | Deployment | Architect/SRE | Confirm bucket layout; align adapter/key if needed | Deployment note |
| P2-04 | Part-number immutability after first approved move | MOD-03 INV-01 | Not enforced | Policy | Inventory controller | Decide whether to enforce now | Decision + test |
| P2-05 | `used_quantity` gross vs net | DG-MM-01 | Gross used/collected flow | Semantics | Inventory controller | Decide if a net-used view is required | Decision/spec |
| P2-06 | Android image cache cap | MM-E | No explicit cap; OS cache eviction | Hardening | Android | Add a size cap/eviction policy | Unit test |
| P2-07 | Image egress through API | MM-C | Streams via backend (≤5 MB) | Hardening | Architect/SRE | Measure egress; signed-URL option if needed | Load note |
| P2-08 | Monitoring/alerting | NFR-13 | No evidence for holds expiry/image/balance drift | Staging | SRE | Add dashboards/alerts for drift, expiry, storage errors | Runbook/dashboard |

## 5. Exit criteria for “production ready”

1. **All P0 closed with evidence** (data, migrations, UAT, Gate 0, S3, load).
2. **P1 scope signed**: either delivered, or explicitly excluded from the pilot with PO/Finance sign-off.
3. **P2 risks accepted and recorded** (or fixed).
4. **Migration rehearsal**: production-like copy, duplicate preflight, 0025/0026 up/down, `balance_drift` empty, row counts reconciled, rollback tested.
5. **UAT-21/22 and the device image/condition flow signed**; no open Severity-1/2 defects.
6. **Operational readiness**: backup/restore, monitoring, alerting, support runbook and release evidence.

## 6. Recommended sequence

1. **PO/Finance sign the pilot scope cut** in §3 (in/out; accept the P1 exclusions).
2. **Data + migration safety** (P0-01…06): real extract, duplicate remediation, staging rehearsal, condition review.
3. **UAT + infrastructure** (P0-07…10): UAT-21/22, S3 round trip, load/soak, Gate 0.
4. **In-scope P1**: transaction filters were delivered 2026-12-13 (API + dashboard); next are low-stock/imports/requests only after the respective decisions, then the audit viewer if the pilot needs it.
5. **P2 hardening** before general availability.

**Do not call this production-ready until §5 is evidenced.** The code can be piloted behind the scope cut after step 2–3; full FR coverage waits for the P1 decisions/delivery.
