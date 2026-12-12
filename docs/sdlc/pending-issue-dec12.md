> **Lens:** TPO + Architect + PO · **Decided by:** TPO (priority/status), Architect (technical options), PO (value/sequence) · **Inputs:** live tree at 2026-12-12, `23-defect-register.md`, `plan-state.md`, docs `24`–`32`, `21-m1-readiness-review.md`, `13-m0-decision-pack.md`, `architecture/table_ownership.json`, git history · **Status:** LIVING LOG — 35 open items tracked · **Date:** 2026-12-12

# Pending Issues — Living Log (2026-12-12)

## 0. Log

Append-only. Update a row's Status/Evidence here (and in its detail section) whenever it changes; do not renumber IDs once issued.

| Date | Event | Evidence |
|---|---|---|
| 2026-12-12 | Register generated from live tree at `573ac98`; baseline 291 backend / 131 scripts, 98 operations / 137 schemas; US-002 and US-003 backends recorded as complete | this file §1–§2 |
| 2026-12-12 | 35 pending items issued: 8 governance (G), 10 feature (F), 5 integration (I), 8 residual (R), 4 ops/docs (O) | §3 |
| 2026-12-12 | Dependency graph, risk table and recommended 6-step sequence added | §4–§5 |

**Update protocol:** change `Status` in §3 and the matching detail block; add a line to this log with date, what changed and the evidence (test count / commit / signed decision). Keep the baseline table in §1 current (run the suites first).

## 1. Verified baseline (2026-12-12)

| Check | Result |
|---|---|
| Git tree | clean at `573ac98` (US-003); branch `feat/windows-db-bootstrap` |
| Backend tests | **291 passed** |
| Script tests | **131 passed** (no exclusions) |
| OpenAPI | **80 paths / 98 operations / 137 schemas**, strict PASS (0 breaking, 0 additive) |
| Migrations | 16 (`0001`–`0016`), upgrade/downgrade exercised on SQLite (0015/0016 with backfill) |
| Tables | 37 owned; 8 planned (`inventory_holds`, notification templates/receipts, import/report/export jobs, catalogue sync) |
| Boundaries | Dashboard 0 new; backend 4 pre-existing violations (documented, not new) |
| Dashboard build | documented PASS + vitest 21 (not re-run today) |
| Android build | documented `assembleDebug` PASS + unit tests (not re-run today) |

## 2. Completed chronology (for context)

| Date | Completed | Evidence |
|---|---|---|
| 2026-12-05 | 11-stage plan PASS; 38 defects filed; high fixes; medium/low fixes; 10-item cleanup pass; docs re-baselined | `23` §6–§8; `plan-state.md` |
| 2026-12-06 | OIDC/JWKS workload + user OIDC code; D-04 Phases 0–1 (delivery branch, crypto, dispatcher, SMS scaffolding); MOD-04 Slices A+B+C; US-012/013 backend | docs `24`–`27`, commits `972699b`, `508e76b` |
| 2026-12-09 | US-012 PDF + signed copy; US-013 outcomes/amendment; Android MOD-04 screens, report viewer, signed-copy upload, outcome picker; MOD-07 Phase 0 + finance-export dashboard | docs `28`–`30`; commits `70c7c3c`…`df01dac` |
| 2026-12-12 | Docs 22/23/plan-state refreshed; US-002 stock locations + availability; US-003 canonical barcode lookup | commits `de42336`, `573ac98`; docs `31`–`32` |

---

## 3. Pending issues — summary

Status legend: **DUE** (external decision/date), **BLOCKED** (depends on another item), **OPEN** (ready to build), **PARTIAL** (some code shipped), **PROOF** (code done, external evidence missing).

### A. Governance, decisions and proofs

| ID | Issue | Status | Owner | Blocks | Recommended solution (one line) |
|---|---|---|---|---|---|
| G-01 | **OQ-08 system-of-record matrix unsigned** (due 2026-12-11 — overdue) | **DUE** | PO + Finance | MOD-04 finance wording, MOD-07 Phase 1 writes, US-016/017 data cutover | Sign the §7.3 matrix at the next M0/M1 slot; default to Option A (Anita operational SoR, finance owns tax/GL) with Quotations/POs mirrored. Record in `decision_log.json` |
| G-02 | **M1 review** (proceed / re-baseline / fallback) | **DUE 2026-12-22** | PO/TPO/Architect | 2027-01-04 start; platform foundation | Run `21-m1-readiness-review.md`: OQ-08, Gate 0, ADRs, budget/RACI, pilot/UAT, then record the decision |
| G-03 | **Gate 0 evidence + re-score** | **PROOF** | Platform/IT | Microservices production (NO-GO), pilot exit | Execute `14-gate0-evidence-runbook.md` in the cloud account; re-score DR-01/02/03/08/14; publish evidence index |
| G-04 | **ADR-015…021 ARB sign-off** | **DUE** | Architect/ARB | Platform foundation, gateway/mesh choices | ARB session before M1; record decisions and any conditions in the ADR pack |
| G-05 | **IA-11 team/budget/RACI + IA-15 pilot/UAT approvals** | **DUE** | Business owner / PO / QA / Security | Staffing and UAT start | Sign after OQ-08 so the finance/ERP scope in the plan is final; publish the approved RACI and cohort plan |
| G-06 | **IA-12 service-template cluster deploy + rollback proof** | **PROOF** | Platform | Microservices extraction (G1) | Deploy the template + Istio edge to staging, exercise rollback, capture logs/metrics as evidence |
| G-07 | **IA-13 MSK/Redis AWS plan/apply + PR** | **PROOF** | Platform/FinOps | Eventing/cache extraction | Run `terraform plan` in staging, review cost, apply, open PR with the plan output |
| G-08 | **IA-14 Pod Identity apply + real S3 round trip** | **PROOF** | Platform/Security | Production evidence storage | Apply Pod Identity, run a real save/read/presign/delete round trip in staging, record bucket policy and KMS proof |

### B. Feature and client work

| ID | Issue | Status | Blocks | Recommended solution (one line) |
|---|---|---|---|---|
| F-01 | **US-004 serials, holds, signed override missing** | **OPEN** | Complete availability (`held`), replacement/return controls, equipment traceability | Add `inventory_holds` (material, location, quantity, source, expiry, status) + `part_serial`/quotation/PO links + signed negative-stock override; feed `held` into US-002 and expose hold release/expiry in the ledger |
| F-02 | **US-002/US-003 have no Android/dashboard UI** | **OPEN** | Engineer scan/availability before visit; dashboard inventory view | Android: barcode scan (CameraX/ML Kit or zxing) → lookup screen with not-found/request-master-data; material screen shows availability per location. Dashboard: location master + availability table |
| F-03 | **US-002/US-003 load tests (TAC-1)** | **OPEN** | Projection materialisation decision | Measure p95 at 2× NFR-10 (availability ≤300 ms, barcode ≤1 s) with a seeded 30-day ledger; materialise balances only if breached |
| F-04 | **US-006 email quotation delivery** | **PARTIAL** | Quote delivery to customers (D-08 email primary) | Implement the email provider behind `commercial_delivery_events` once PD-11 selects a provider; keep the signed-link fallback until then |
| F-05 | **US-011 completion-gate condition codes partial** | **PARTIAL** | Report/photo/outcome completeness | Add `SERVICE_REPORT`, `REPLACEMENT_PHOTO`, `UNDER_OBSERVATION_FOLLOW_UP` to `_COMPLETION_MESSAGES`/`_completion_missing` and test each refusal |
| F-06 | **US-016 real import extract missing** | **BLOCKED (D-05)** | Master-data load, UAT-21 | Run the P0-21 pipeline on the real ≥95% item extract (part no., GST, HSN, price, barcode, opening stock); reconcile counts and rejected rows |
| F-07 | **US-017 reconciliation and cutover** | **BLOCKED (OQ-08 + D-05)** | Go-live data cutover | Build the reconciliation report (ledger vs opening stock, centres/equipment vs CRM) and a repeatable cutover checklist; dry-run twice |
| F-08 | **US-018 production release gates** | **PARTIAL** | Production go-live | Close Gate 0 evidence, staging S3/scanning proofs, restore drill, and the release checklist; no code gap identified |
| F-09 | **No material PATCH/master-data edit API** | **OPEN** | Barcode correction, price/GST changes, D-05 stewardship | Add `PATCH /v1/materials/{id}` (audited, barcode re-validated, price changes restricted to finance/inventory roles) |
| F-10 | **Android decrease-adjustment `direction` not sent** | **OPEN** | Stock corrections from the field | Add direction UI to `MaterialScreen` and send `direction` (API already supports it) |

### C. Integration cutovers (code ready, external enablement)

| ID | Issue | Status | Owner | Recommended solution (one line) |
|---|---|---|---|---|
| I-01 | **D-04 Phase 2 customer delivery** | **PARTIAL** | Anita IT/legal + Service ops | PD-11 vendor + DLT/consent; receipt webhook → `delivered`; dashboard/service-desk manager-issue + flip `VERIFICATION_ISSUE_REQUIRES_MANAGER`; UAT-26 evidence |
| I-02 | **MOD-04 external gates** | **PARTIAL** | Finance + PD-11 | Sign the D-03 GST template/rounding/unregistered rule; load D-05 data; add email provider; enable `COMMERCIAL_EVENTS_ENABLED` only after D-03 evidence |
| I-03 | **MOD-07 Phase 1–2** | **BLOCKED (G-01)** | Finance/IT | After OQ-08: select target finance system, add mirror writes behind a flag, webhook auth/rotation, reconciliation queue, DPA/residency |
| I-04 | **User OIDC cutover (ADR-003)** | **PARTIAL** | IT/Security/Architect | Decide 7 open items (IdP/tenant/DPA, claim schema, JIT policy, token lifetimes, BFF exchange, break-glass/MFA, dashboard session); configure tenant; run dual-mode pilot then remove in-house |
| I-05 | **Workload OIDC live config + SPIFFE/mTLS** | **PARTIAL** | IT/Platform | Configure IdP client/JWKS; keep 15-min cap; SPIFFE mesh remains ADR-004 Option A after the orchestration ADR |

### D. Residuals and data hygiene

| ID | Issue | Status | Recommended solution (one line) |
|---|---|---|---|
| R-01 | Per-version PDF bytes not retained (US-013) | OPEN | Store each version's PDF under a version-keyed path and keep the pointer in `service_report_versions`; retain by policy |
| R-02 | Ticket/commercial event publication gated | PARTIAL | Enable after D-03 evidence; add a contract test that a published payload matches the frozen schema |
| R-03 | Customer contact is unverified free-text (`Centre.phones`) | OPEN | Add OTP-verified primary contact + phone-change audit; until then keep the masked echo and reissue audit |
| R-04 | Legacy `stock_location`/`default_stock_location` columns still present | OPEN | After a backfill verification window (and US-004), switch writes to FK-only, then drop columns (contract phase) |
| R-05 | `StockLocation.kind` not linked to user/warehouse | OPEN | Link engineer locations to `users` and stores/van to the warehouse record when assignment lands (TRD-02) |
| R-06 | Historical stuck notification-outbox rows | OUT OF SCOPE | Decide a one-time purge/close policy; new dispatcher handles retries/terminal states |
| R-07 | 8 planned tables pending | TRACKED | `inventory_holds` (F-01), notification templates/receipts (I-01), import/report/export jobs (F-06/F-08), catalogue sync (R3) |
| R-08 | Barcode duplicates cleared by migration 0016 | OPEN (data) | Re-scan/confirm affected parts during the D-05 load; keep the duplicate report from the migration run |

### E. Operations and documentation

| ID | Issue | Status | Recommended solution (one line) |
|---|---|---|---|
| O-01 | Backend `.venv` absent in this clone; tests use the sibling `fieldvisit-ocr` venv | OPEN | Make `dev_setup_seed.ps1` create `backend/.venv` (or document the shared venv), pin Python, and add a `-Check` assertion |
| O-02 | M0 pack says D-06 is draft; `decision_log.json` records D-06 signed (catalogue-only) | OPEN | Reconcile `13-m0-decision-pack.md` with the signed decision log before M1 so the pack is signature-ready |
| O-03 | M1 pack quotes stale counts (e.g., IA-14 "180 tests") | OPEN | Refresh `21-m1-readiness-review.md` from `plan-state.md` at M1 prep; keep test counts generated, not hand-written |
| O-04 | Manual doc counts drift after each slice | OPEN | Add a tiny script that rewrites the counts block in `plan-state.md`/`22`/`23` from pytest/OpenAPI output; run in CI |

---

## 4. Analysis — dependency and risk

```
OQ-08 (G-01) ─┬─> MOD-07 Phase 1 (I-03)
              ├─> US-016 real extract (F-06) ──> US-017 cutover (F-07)
              └─> MOD-04 finance wording/sign-off (I-02)
Gate 0 (G-03) ──> microservices GO; IA-12/13/14 proofs (G-06..08) ──> G1 extraction
PD-11 (I-01/I-02) ──> SMS delivery + email quotation + receipt state + #16 flip
US-004 (F-01) ──> `held` in availability; serial/hold controls; R-04 contract phase
US-002/003 UI (F-02) + load (F-03) ──> pilot usability evidence (UAT-21/22)
OIDC cutover (I-04) ──> pilot identity/MFA evidence
```

**Risk assessment**

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| OQ-08 slips past M1 | High (already overdue) | R1.2 data/ERP scope rework; MOD-07 frozen | Escalate this week; use the recommended Option A default and time-box the signature |
| Pilot runs on pilot-grade verification (code shown to engineer) | Medium | BR-07/CRM trust | Do not start customer pilot before I-01 Phase 2 or explicitly document the pilot exception |
| Availability projection slow at scale (live scans) | Medium | Engineer latency, TAC-1 breach | Seed realistic ledger, measure F-03, materialise only on evidence |
| Duplicate/weak master data (barcodes, GST) | Medium | Wrong parts/tax | F-06 import validation + R-08 duplicate report + D-05 stewardship |
| OIDC cutover touches every session | Medium | Pilot lockout | Keep in-house mode flag; dual-mode window with rollback; I-04 staged |
| Docs drift after fast slices | High | Wrong M1 decisions | O-04 automated counts; O-02/O-03 refresh before M1 |

**What is *not* pending** (do not re-open): the 38 defects and 10 cleanup residuals are fixed with tests; US-012/013, MOD-04 A/B/C, D-04 Phases 0–1, MOD-07 Phase 0 and US-002/003 backends are implemented. Remaining work is either unbuilt scope (US-004, UI), external decisions/proofs, or small residuals.

## 5. Recommended sequence

1. **This week (no code):** G-01 OQ-08 signature; O-02/O-03 reconcile the M0/M1 packs; G-02 M1 prep.
2. **Fast code wins:** F-09 material PATCH → F-05 completion-gate codes → F-10 Android direction → R-01 per-version PDFs.
3. **Largest product gap:** F-01 US-004 (holds/serials/override) → F-02 US-002/003 UI → F-03 load tests.
4. **Provider-dependent:** I-01/I-02 PD-11 (SMS + email) once procurement lands; then I-03 MOD-07 Phase 1 after OQ-08.
5. **Pilot readiness:** I-04 OIDC cutover, G-03 Gate 0, G-06..08 staging proofs, G-05 pilot/UAT approvals → M1 decision.
6. **Data cutover:** F-06 real extract → F-07 reconciliation/cutover → go-live gate (F-08).

## 6. Exit criteria for this register

- Zero rows with status **OPEN** that are code-only and unblocked (currently F-01, F-02, F-03, F-09, F-10, R-01, O-01..04).
- All **DUE** items signed and recorded (G-01, G-02, G-04, G-05).
- All **PROOF** items evidenced (G-03, G-06..08).
- All **BLOCKED** items re-scored after OQ-08/D-05 (F-06, F-07, I-03).
