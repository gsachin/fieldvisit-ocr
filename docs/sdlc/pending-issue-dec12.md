> **Lens:** TPO + Architect + PO · **Decided by:** TPO (priority/status), Architect (technical options), PO (value/sequence) · **Inputs:** live tree at 2026-12-12, `23-defect-register.md`, `plan-state.md`, docs `24`–`32`, `21-m1-readiness-review.md`, `13-m0-decision-pack.md`, `architecture/table_ownership.json`, git history · **Status:** LIVING LOG — 35 open items, false-positive checked · **Date:** 2026-12-12

# Pending Issues — Living Log (2026-12-12)

## 0. Log

Append-only. Update a row's status here (and in its detail block) whenever it changes; never renumber IDs.

| Date | Event | Evidence |
|---|---|---|
| 2026-12-12 | Register generated from live tree at `573ac98`; baseline 291 backend / 131 scripts, 98 operations / 137 schemas; US-002 and US-003 backends complete | §1–§2 |
| 2026-12-12 | 35 pending items issued: 8 governance, 10 feature, 5 integration, 8 residual, 4 ops/docs | §3 |
| 2026-12-12 | **False-positive check performed** on all 35 items: 32 confirmed as written, 2 refined (F-05, F-08), 1 reclassified from out-of-scope to a real gap (R-06); 0 removed. Details in §5 | §5 |
| 2026-12-12 | Every item expanded with its own what/evidence/impact/analysis/solution/exit block | §4 |

**Update protocol:** change the item's Status in §3 and its block in §4, then add a dated line here with evidence (test count / commit / signed decision). Keep §1 current by running the suites first.

## 1. Verified baseline (2026-12-12)

| Check | Result |
|---|---|
| Git tree | clean at `573ac98` (US-003); branch `feat/windows-db-bootstrap` |
| Backend tests | **291 passed** |
| Script tests | **131 passed** (no exclusions) |
| OpenAPI | **80 paths / 98 operations / 137 schemas**, strict PASS (0 breaking, 0 additive) |
| Migrations | 16 (`0001`–`0016`); `0015`/`0016` backfills exercised on SQLite |
| Tables | 37 owned; 8 planned (see R-07) |
| Boundaries | Dashboard 0 new; backend 4 pre-existing violations (documented) |
| Dashboard / Android | documented build PASS (not re-run in this session) |

## 2. Completed chronology

| Date | Completed | Evidence |
|---|---|---|
| 2026-12-05 | Plan PASS; 38 defects fixed; 10 cleanup residuals fixed; docs re-baselined | `23` §6–§8 |
| 2026-12-06 | OIDC workload/user code; D-04 Phases 0–1; MOD-04 A+B+C; US-012/013 backend | docs `24`–`27`, `972699b`, `508e76b` |
| 2026-12-09 | PDF/signed copy; outcomes/amendment; Android MOD-04/report/outcome screens; MOD-07 Phase 0 + finance dashboard | docs `28`–`30`, `70c7c3c`…`df01dac` |
| 2026-12-12 | Docs refresh; US-002 locations/availability; US-003 barcode lookup | `de42336`, `573ac98`, docs `31`–`32` |

## 3. Summary

Status: **DUE** (external decision/date) · **BLOCKED** · **OPEN** (ready code) · **PARTIAL** · **PROOF** (code done, evidence missing).

| ID | Issue | Status | Owner | Blocks | Solution (one line) |
|---|---|---|---|---|---|
| G-01 | OQ-08 SoR matrix unsigned (overdue) | DUE | PO+Finance | MOD-04 finance wording, MOD-07 writes, US-016/017 | Sign Option A default; record in decision log |
| G-02 | M1 review 2026-12-22 | DUE | PO/TPO/Arch | 2027-01-04 start | Run `21`; record proceed/re-baseline/fallback |
| G-03 | Gate 0 evidence + re-score | PROOF | Platform | Microservices prod | Execute `14`; close DR-01/02/03/08/14 |
| G-04 | ADR-015…021 ARB sign-off | DUE | ARB | Platform foundation | ARB session; record conditions |
| G-05 | IA-11 budget/RACI + IA-15 pilot/UAT | DUE | PO/Finance/QA | Staffing, UAT | Approve after OQ-08 |
| G-06 | IA-12 cluster deploy/rollback | PROOF | Platform | G1 extraction | Staging deploy + rollback evidence |
| G-07 | IA-13 AWS plan/apply/PR | PROOF | Platform | Eventing/cache | Plan → cost → apply → PR |
| G-08 | IA-14 Pod Identity + S3 round trip | PROOF | Platform/Security | Production storage | Apply IAM; real save/read/presign/delete |
| F-01 | US-004 serials/holds/override | OPEN | Backend | `held`, replacement controls | Add holds + serial/PO links + signed override |
| F-02 | US-002/003 client UI | OPEN | Android/Dashboard | Engineer scan/availability | Scanner + lookup + location master screens |
| F-03 | US-002/003 load tests | OPEN | QA/Backend | Projection decision | Seed 30-day ledger; measure p95 |
| F-04 | US-006 email delivery | PARTIAL | Backend/PD-11 | Customer quote delivery | Email provider on delivery events |
| F-05 | Completion-gate conditions | PARTIAL (refined) | Backend | Replacement/outcome completeness | Add replacement-photo + outcome consistency; SERVICE_REPORT not a gate |
| F-06 | US-016 real D-05 extract | BLOCKED | Data/PO | Master-data load | Run P0-21 on real ≥95% extract |
| F-07 | US-017 reconciliation/cutover | BLOCKED | Data/PO | Go-live | Reconciliation report + repeatable cutover |
| F-08 | US-018 CI release gates | PARTIAL | QA/Security | Release defensibility | Offline replay, GST/PDF goldens, DPDP/GPL evidence |
| F-09 | No material PATCH API | OPEN | Backend | Barcode/price remediation | Audited `PATCH /v1/materials/{id}` |
| F-10 | Android adjustment direction | OPEN | Android | Field stock corrections | Add direction UI; send `direction` |
| I-01 | D-04 Phase 2 delivery | PARTIAL | IT/legal/Ops | Customer pilot | PD-11 SMS/DLT, receipts, manager issue, #16 flip |
| I-02 | MOD-04 external gates | PARTIAL | Finance/PD-11 | Production quotes | D-03 template/sign-off, D-05 data, email, events |
| I-03 | MOD-07 Phase 1–2 | BLOCKED | Finance/IT | ERP writes | After OQ-08: target, mirrors, webhooks, DPA |
| I-04 | User OIDC cutover | PARTIAL | IT/Security | Pilot identity | 7 decisions + tenant + dual-mode |
| I-05 | Workload OIDC live + SPIFFE | PARTIAL | IT/Platform | Asymmetric identity | Configure IdP/JWKS; mesh after ADR-006 |
| R-01 | Per-version PDF bytes not kept | OPEN | Backend | Audit/history | Version-keyed PDF storage |
| R-02 | Event publication gated | PARTIAL | Backend/Finance | Integrations | Enable after D-03; schema contract test |
| R-03 | Customer contact unverified | OPEN | Ops/Security | Messaging trust | OTP-verified primary contact + audit |
| R-04 | Legacy location columns | OPEN | Backend | Schema contract | FK-only writes, verify, then drop |
| R-05 | Location kind not linked | OPEN | Backend | Engineer/warehouse stock | Link engineer→user, stores/van→warehouse |
| R-06 | **Notification coverage gap** | OPEN (reclassified) | Backend/NTF | BR-22 and ticket alerts | Add templates/provider support for non-verification notifications |
| R-07 | 8 planned tables | TRACKED | Backend | Feature slices | Deliver with F-01/I-01/F-06/F-08/R3 |
| R-08 | Barcodes cleared by migration | OPEN (data) | Data | Master-data quality | Re-scan affected parts in D-05 load |
| O-01 | No `backend/.venv` in clone | OPEN | DevEx | Reproducibility | Create/ pin venv in setup script |
| O-02 | M0 pack says D-06 draft | OPEN | PO | M1 pack accuracy | Reconcile with signed decision log |
| O-03 | M1 pack stale counts | OPEN | TPO | M1 accuracy | Refresh from `plan-state` |
| O-04 | Manual doc counts drift | OPEN | DevEx | Status accuracy | Generate counts in CI |

## 4. Issue detail blocks

### G-01 — OQ-08 system-of-record matrix unsigned
- **What:** The system-of-record split for product/material/inventory/contracts is unsigned.
- **Evidence:** `13-m0-decision-pack.md` line 1: *Status OPEN — due 2026-12-11*; `architecture/decision_log.json` contains D-01…D-08 but no OQ-08 record.
- **Impact:** Blocks MOD-04 finance wording, MOD-07 Phase-1 writes, and any data cutover (US-016/017); ERP integration cannot be scoped.
- **Analysis:** Overdue by one day at review time. Option A (Anita operational SoR; finance owns tax/GL; quotes/POs mirrored) is already the recommended default and matches ADR-014's billing-out stance.
- **Solution:** PO + Finance sign the §7.3 matrix this week; record an OQ-08 entry in the decision log with the chosen option and exceptions; publish to `25`/`28`.
- **Exit:** Signed matrix + decision-log entry; downstream docs updated.

### G-02 — M1 review
- **What:** M1 (proceed / re-baseline / fallback) is due 2026-12-22.
- **Evidence:** `21-m1-readiness-review.md` header: *READY FOR REVIEW — decisions not signed*.
- **Impact:** Determines whether the 2027-01-04 platform foundation and R1.2 sprints start.
- **Analysis:** D-06 is already signed in the decision log (catalogue-only); the M1 pack lists it as a decision to sign — that is a documentation issue (O-02), not a missing signature.
- **Solution:** Reconvene with OQ-08 (G-01), Gate 0 (G-03), ADRs (G-04), budget/RACI and pilot plan (G-05); record the decision and conditions.
- **Exit:** Signed M1 decision record attached to `21`.

### G-03 — Gate 0 evidence
- **What:** Gate 0 has not been executed in the cloud; production microservices remain NO-GO.
- **Evidence:** `plan-state.md` (Gate 0 runbook ready; cloud pending); `21` §1 and §2.
- **Impact:** Blocks production microservices and pilot exit criteria; DR-01/02/03/08/14 remain open.
- **Analysis:** Runbook exists; this is execution + evidence, not code.
- **Solution:** Execute `14-gate0-evidence-runbook.md`; capture screenshots/logs per control; re-score and publish the evidence index.
- **Exit:** Gate 0 GO (or documented conditional with owners/dates).

### G-04 — Platform ADRs
- **What:** ADR-015…021 remain Proposed.
- **Evidence:** each ADR header: *Proposed — ARB decision required*; `adr/README.md` PROPOSED.
- **Impact:** Gateway, service identity/mesh, event backbone, DB-per-service, realtime, observability and CI/CD choices are unratified.
- **Analysis:** All seven are drafted with consequences; the decision is organisational.
- **Solution:** ARB session before M1; sign or return with conditions; update ADR status and `decision-log-addendum.json`.
- **Exit:** Signed ADRs (or dated conditions).

### G-05 — IA-11 budget/RACI and IA-15 pilot/UAT plan
- **What:** Team/budget/RACI and the pilot/UAT plan are drafts.
- **Evidence:** `16-team-budget-raci.md` *PROPOSED — approval required by 2026-12-18*; `20-ia15-pilot-uat-plan.md` *DRAFT FOR APPROVAL*.
- **Impact:** Staffing, budget release, UAT execution and pilot cohort cannot start.
- **Analysis:** Approval depends on OQ-08 so ERP/finance scope is final.
- **Solution:** Sign immediately after G-01; publish the approved RACI, budget and cohort/stop rules.
- **Exit:** Signed documents; owners named.

### G-06 — IA-12 cluster deploy/rollback
- **What:** Service template/gateway spike is only proven locally.
- **Evidence:** `17-ia12-service-template-spike.md`; `plan-state.md` *local PASS; cluster deploy/rollback pending*.
- **Impact:** Microservice extraction (G1) lacks a proven deploy/rollback path.
- **Analysis:** Helm charts and validator exist; the missing evidence is a staging run.
- **Solution:** Deploy template + Istio edge to staging; exercise rollback; capture logs, metrics and a runbook.
- **Exit:** Deploy + rollback evidence in staging.

### G-07 — IA-13 MSK/Redis
- **What:** Data-module IaC is ready but not planned/applied in AWS.
- **Evidence:** `18-ia13-msk-redis-sizing.md`; `plan-state.md` *AWS plan/apply/PR pending*.
- **Impact:** Eventing/cache extraction cannot be scheduled or costed.
- **Analysis:** Sizing and `terraform validate` pass; missing execution and PR review.
- **Solution:** Run `terraform plan` in staging, review cost, apply, open PR with plan output.
- **Exit:** Applied stack + PR merged + cost note.

### G-08 — IA-14 S3 proof
- **What:** S3 adapter is unit-tested but no real S3 round trip/Pod Identity proof exists.
- **Evidence:** `19-ia14-s3-storage-adapter.md`; `plan-state.md` *Apply Pod Identity + real S3 round trip*.
- **Impact:** Production evidence durability/KMS path unproven.
- **Analysis:** Adapter + IAM IaC exist; needs staging execution.
- **Solution:** Apply Pod Identity; run save/read/presign/delete with KMS; record bucket policy and object encryption.
- **Exit:** Staging evidence bundle attached to `19`.

### F-01 — US-004 serials, holds, signed override
- **What:** No serial tracking, `inventory_holds`, or signed negative-stock override.
- **Evidence:** grep finds no `inventory_holds`/`part_serial`; `inventory.py` sets `held = 0`; `table_ownership.json` still lists `inventory_holds` as planned.
- **Impact:** `held` in US-002 is always zero; replacements/returns lack serial traceability; negative-stock override is ad hoc.
- **Analysis:** This is the largest remaining inventory code block and it unblocks the `held` field, serial checks by centre, and controlled overrides.
- **Solution:** Migration + models for holds (material, location, quantity, source type/id, expiry, status) and `part_serial` on transactions; approval/release logic; signed override with reason/approver/audit; feed holds into availability.
- **Exit:** AC tests for holds/expiry/override; `held` non-zero in availability; serial duplicate-use rejected per centre.

### F-02 — US-002/003 client UI
- **What:** No Android or dashboard UI for availability, locations, or barcode scan.
- **Evidence:** grep in Android finds only `defaultStockLocation`; no `by-barcode`/`availability` client calls; dashboard has no inventory locations page.
- **Impact:** Engineers cannot use the new APIs in the field; the stories' primary value is unrealised.
- **Analysis:** API/contracts are ready; this is UI work plus camera permissions.
- **Solution:** Android: scanner (CameraX/ML Kit or zxing) → lookup screen; material screen shows on-hand/proposed/available; not-found → request master data. Dashboard: location CRUD + availability table.
- **Exit:** UAT-21/22 demo; screenshots/tests.

### F-03 — Load tests
- **What:** No load test for availability (≤300 ms) or barcode (≤1 s).
- **Evidence:** no k6/locust/load scripts in the repo; TAC-1 unmeasured in `31`/`32`.
- **Impact:** Projection may breach latency at 2× NFR-10; materialisation decision is guesswork.
- **Analysis:** Projection is a live scan; a seeded ledger will reveal whether materialisation is needed.
- **Solution:** Seed a 30-day ledger; run p95 tests at 2× NFR-10; record results; materialise balances only on evidence.
- **Exit:** p95 evidence attached; materialisation decision recorded.

### F-04 — US-006 email delivery
- **What:** Quotation email channel returns `409 DELIVERY_PROVIDER_PENDING`.
- **Evidence:** `commercial.py` line ~2217 raises for `channel == "email"`; signed-link fallback works.
- **Impact:** D-08 (email primary) cannot be met; customers rely on manual links.
- **Analysis:** Delivery-event logging exists; provider/DPA is PD-11.
- **Solution:** Implement email provider behind `commercial_delivery_events`; templates + receipts; keep link fallback.
- **Exit:** Email send + receipt logged; UAT for US-006.

### F-05 — Completion-gate conditions (refined after false-positive check)
- **What:** The story lists `SERVICE_REPORT`, `REPLACEMENT_PHOTO`, `UNDER_OBSERVATION_FOLLOW_UP`, but only some are real gates.
- **Evidence:** `_completion_missing` in `tickets.py` checks notes/evidence/owner code/material approvals/manager approval; the service report is generated automatically at completion (`_ensure_service_report`), so a "report missing" gate would be a false positive.
- **Impact:** Replacement jobs can complete without replacement evidence; outcome/follow-up consistency is unchecked.
- **Analysis:** Narrow the gap: gate replacement evidence only when a replacement transaction exists; validate under-observation follow-up consistency if completing after an outcome; do **not** add a report gate.
- **Solution:** Add `REPLACEMENT_PHOTO` (conditional on `REPLACED` transactions) and outcome-consistency checks; tests for each refusal and the no-report case.
- **Exit:** New gates tested; SERVICE_REPORT explicitly documented as not a gate.

### F-06 — US-016 real import extract
- **What:** Only synthetic master-data templates exist (2 material rows); no real ≥95% extract.
- **Evidence:** `docs/build-brds/delta/import/master-data/README.md`: every row is synthetic; dry-run outputs are synthetic.
- **Impact:** Cannot validate GST/HSN/price/barcode/opening stock or run UAT-21.
- **Analysis:** Tooling/validator is done; dependency is D-05 data.
- **Solution:** Obtain the real extract; run P0-21; reconcile accepted/rejected; publish the error report and fix master data.
- **Exit:** Real import dry run with reconciliation and sign-off.

### F-07 — US-017 reconciliation/cutover
- **What:** No reconciliation report or repeatable cutover procedure.
- **Evidence:** `plan-state.md` marks it blocked; no reconciliation artifacts beyond the import dry-run.
- **Impact:** Go-live data integrity cannot be proven.
- **Analysis:** Depends on OQ-08 and real data (F-06).
- **Solution:** Build ledger-vs-opening-stock and master-vs-CRM reconciliation; dry-run twice; define rollback.
- **Exit:** Two clean dry runs + signed reconciliation.

### F-08 — US-018 CI release gates (clarified)
- **What:** Release gates are partial: offline replay (1,000 actions), GST/PDF golden snapshots and DPDP/GPL legal evidence are missing.
- **Evidence:** US-018 ACs; `scripts/tests` has no offline/golden tests; `.github/workflows/release.yml` exists; PII scan test exists.
- **Impact:** Regressions in GST, offline sync and legal evidence can ship.
- **Analysis:** Distinct from Gate 0 (G-03): these are CI/release gates, not cloud controls.
- **Solution:** Add offline replay harness, GST/PDF golden fixtures, and a release checklist gate that requires DPDP/DPIA and GPL evidence.
- **Exit:** CI blocks on each gate; evidence attached to a release candidate.

### F-09 — Material PATCH API
- **What:** No endpoint to edit a material.
- **Evidence:** inventory router exposes only GET/POST `/v1/materials`; no PATCH/PUT.
- **Impact:** Barcode/price/GST corrections require DB or re-import; US-003 duplicate remediation is manual.
- **Analysis:** US-001 master data needs an edit path; pricing changes need role/audit controls.
- **Solution:** Add audited `PATCH /v1/materials/{id}` (code immutable, barcode revalidated/unique, price/GST restricted to finance/inventory roles, active toggle).
- **Exit:** Tests for duplicate barcode, role gate, audit, idempotency.

### F-10 — Android adjustment direction
- **What:** Android never sends `direction` for adjustments.
- **Evidence:** no `direction` reference under `android/.../fieldvisit`; `MaterialScreen` builds type/quantity only.
- **Impact:** Decrease adjustments unreachable from the field; only API/dashboard.
- **Analysis:** Backend already supports signed decreases with mandatory reason.
- **Solution:** Add increase/decrease selector for adjustments; require reason on decrease; send `direction`.
- **Exit:** Instrumented/unit test + manual check.

### I-01 — D-04 Phase 2
- **What:** Customer SMS delivery is coded but no provider/DLT, receipt webhook, or manager-issue UI; #16 pilot flip not done.
- **Evidence:** `24` §9–§10; SMS adapter requires `SMS_PROVIDER_URL/API_KEY`; manager-issue path absent in dashboard; `VERIFICATION_ISSUE_REQUIRES_MANAGER` default false.
- **Impact:** Production cannot deliver codes; pilot still exposes codes to engineers (BR-07).
- **Analysis:** Depends on PD-11 vendor + DLT and consent.
- **Solution:** Select vendor, register templates/DLT, implement receipt webhook → `delivered`, add dashboard issue/reissue, flip #16 in production, collect UAT-26.
- **Exit:** End-to-end delivery evidence + #16 enabled in prod.

### I-02 — MOD-04 external gates
- **What:** GST template/rounding sign-off, real item data, email provider and event publication remain.
- **Evidence:** `25` §11: D-03/D-05/PD-11 open; `commercial_events_enabled=False`.
- **Impact:** Quotes are not production-legal; events can't feed integrations.
- **Analysis:** Code complete; external finance/data gates.
- **Solution:** Sign D-03 template/rounding; load D-05; add email; enable events only after evidence.
- **Exit:** Signed template + data + provider; events enabled with payload tests.

### I-03 — MOD-07 Phase 1–2
- **What:** No finance mirror writes, webhook auth, reconciliation queue, DPA.
- **Evidence:** `28` §9–§10; Phase 0 export/outbox only.
- **Impact:** ERP integration cannot start.
- **Analysis:** Gated by OQ-08 and target selection.
- **Solution:** After G-01, select target; add flagged mirror writes via `external_refs`; webhook auth/rotation; reconciliation queue; DPA/residency.
- **Exit:** Phase 1 flags off by default with contract tests; Phase 2 ops runbook.

### I-04 — User OIDC cutover
- **What:** Code is done but IdP tenant/claims/JIT/token exchange/break-glass decisions are open.
- **Evidence:** `27` §6 lists 7 open decisions; in-house JWT remains default.
- **Impact:** Pilot identity/MFA/revocation requirements unmet.
- **Analysis:** Dual-mode flag allows rollback.
- **Solution:** Decide the 7 items; configure tenant; run dual-mode pilot; remove in-house verification after evidence.
- **Exit:** IdP login evidence + rollback test + MFA for admins.

### I-05 — Workload OIDC live + SPIFFE
- **What:** Workload verifier is code-complete but no live IdP/JWKS; SPIFFE/mTLS absent.
- **Evidence:** `26` *Still open*; no `spiffe` implementation matches.
- **Impact:** Production workload identity evidence missing; mesh target unimplemented.
- **Analysis:** JWKS is the signed-JWT step; mesh is ADR-004 Option A after ADR-006.
- **Solution:** Configure IdP client/JWKS + 15-min lifetime; later add gateway mTLS/SPIFFE when orchestration is ratified.
- **Exit:** Staging JWKS verification + rotation evidence; mesh tracked separately.

### R-01 — Per-version PDF retention
- **What:** Amendments regenerate the PDF but do not retain prior PDF bytes.
- **Evidence:** `ServiceReportVersion` stores snapshot/reason only; PDF fields live on `ServiceReport` (current).
- **Impact:** Cannot prove what customer received historically.
- **Analysis:** Snapshots are retained; the rendered artifact is not.
- **Solution:** Add `pdf_storage_key/sha256/template_version` per version and write a version-keyed object on regeneration; retention policy.
- **Exit:** Two amendments produce two retained PDFs + hashes.

### R-02 — Event publication
- **What:** Commercial outbox events are written but publication is off; ticket event family remains gated.
- **Evidence:** `commercial_events_enabled=False` default; `commercial.py` returns 0 when off.
- **Impact:** Integrations/notifications cannot consume events.
- **Analysis:** Intentionally gated on D-03 evidence.
- **Solution:** Enable after D-03; add schema contract tests for published payloads; monitor outbox.
- **Exit:** Events published with schema validation; lag SLO green.

### R-03 — Customer contact verification
- **What:** `Centre.phones` is free-text/unverified; codes/feedback go to the first reachable number.
- **Evidence:** `Centre.phones` JSON list; no `contact_verified`/primary-contact model.
- **Impact:** Wrong-recipient risk (T-14, SIM swap).
- **Analysis:** D-04 masked echo + reissue audit mitigate but do not verify.
- **Solution:** Add verified primary contact (OTP) + change audit; until then keep masked echo and reissue.
- **Exit:** Verified contact flag + audit; delivery only to verified or documented override.

### R-04 — Legacy location columns
- **What:** `stock_location`/`default_stock_location` still exist alongside FKs.
- **Evidence:** models/migration `0015` retain both (expand/contract).
- **Impact:** Dual-write divergence risk.
- **Analysis:** Intentional expand phase; needs a verification window.
- **Solution:** After US-004 and a backfill report, make FKs authoritative, stop writing strings, then drop columns.
- **Exit:** Zero mismatches over a release window; columns dropped.

### R-05 — Location kind linkage
- **What:** `kind` exists but no link to a user (engineer) or warehouse (stores).
- **Evidence:** `StockLocation` has no `user_id`/`warehouse_id`.
- **Impact:** Cannot enforce "my kit" or store-level controls.
- **Analysis:** TRD-02 follow-on when assignment lands.
- **Solution:** Add nullable links + validation; default engineer kit on assignment.
- **Exit:** Engineer sees only their kit; store movements require the store link.

### R-06 — Notification coverage gap (reclassified after false-positive check)
- **What:** Only `verification_code_customer` is supported by any provider/template; ticket, material, centre, feedback and brochure notifications enqueue rows that no dispatcher will ever send.
- **Evidence:** `sms.py` `MESSAGE_TEMPLATES` has one key; `notifications.py` filters `template_key.in_(provider.supported_templates)`; `tickets.py`/`inventory.py`/`centres.py` enqueue multiple other templates.
- **Impact:** BR-22 customer thank-you/brochure and ticket/material alerts silently never send; outbox grows with stuck rows.
- **Analysis:** Previously filed as "historical stuck rows / out of scope" — that was a **false negative**: the gap is ongoing, not historical.
- **Solution:** Add reviewed templates for each enqueued key (ticket completed/decided, material approved/rejected, centre proposal, feedback/brochure), extend providers' `supported_templates`, add a test that every enqueued `template_key` is supported, and define a purge/close policy for legacy rows.
- **Exit:** Every enqueued template is dispatchable; stuck-row report empty or explained.

### R-07 — Planned tables
- **What:** 8 tables are still planned.
- **Evidence:** `table_ownership.json` planned list: `inventory_holds` (F-01), notification templates/receipts (R-06/I-01), import/report/export jobs (F-06/F-08), catalogue sync (R3).
- **Impact:** Feature slices cannot complete without them.
- **Analysis:** Correctly tracked, not defects.
- **Solution:** Deliver with the owning slice; update manifest as each lands.
- **Exit:** Planned list only contains genuinely future (R3) tables.

### R-08 — Barcode duplicate cleanup
- **What:** Migration `0016` clears later duplicates to NULL.
- **Evidence:** migration `_canonicalise_existing` keeps earliest `created_at`/`id`.
- **Impact:** Affected parts lose their barcode until re-scanned.
- **Analysis:** Necessary to create the unique index; data-side follow-up.
- **Solution:** Export the duplicate report during the D-05 load and re-scan/confirm affected parts.
- **Exit:** Zero missing barcodes for active parts.

### O-01 — Backend venv
- **What:** This clone has no `backend/.venv`; tests use the sibling `fieldvisit-ocr` venv.
- **Evidence:** `Test-Path .venv` false; pytest tracebacks resolve to `D:\Guruji\fieldvisit-ocr\backend\.venv`.
- **Impact:** Fresh-clone setup and CI parity risk.
- **Analysis:** Dev script installs tools but not a project venv.
- **Solution:** Have `dev_setup_seed.ps1` create `backend/.venv`, install requirements, and assert it in `-Check`.
- **Exit:** Fresh clone runs `pytest` without external venv.

### O-02 — D-06 inconsistency
- **What:** `13-m0-decision-pack.md` says the pack is OPEN and treats D-06 as to-be-decided; the decision log records D-06 signed (catalogue-only).
- **Evidence:** `13` line 1 and decision matrix; `decision_log.json` D-06 signed.
- **Impact:** M1 pack can be challenged as inaccurate.
- **Analysis:** Documentation drift, not a missing decision.
- **Solution:** Update `13` to record D-06 signed and keep OQ-08/OQ-ERP-01 as the open items.
- **Exit:** Pack matches the decision log.

### O-03 — M1 stale counts
- **What:** `21-m1-readiness-review.md` cites 147/180 tests.
- **Evidence:** `21` IA table; current baseline 291.
- **Impact:** M1 evidence looks weaker/incorrect.
- **Analysis:** Counts were hand-written at drafting time.
- **Solution:** Refresh from `plan-state` at M1 prep; link to the dated evidence.
- **Exit:** Counts match the release candidate.

### O-04 — Doc count drift
- **What:** Test/API counts are manually copied across docs.
- **Evidence:** repeated stale counts found in this review (O-03; earlier plan-state).
- **Impact:** Status docs drift after each slice.
- **Analysis:** No generated source.
- **Solution:** Add a script that writes the counts block in `plan-state`/`22`/`pending-issue-dec12` from pytest + OpenAPI; run in CI.
- **Exit:** Counts update automatically; no manual edits.

## 5. False-positive check — method and results

**Method:** every item was traced to live code/config/docs: routes and models by grep; enqueued notifications by template keys; gate conditions by reading `_completion_missing`; migration behavior by running `0015`/`0016` on SQLite; decision status by reading `decision_log.json` and the ADR headers; repeats checked for duplication with other items.

| Result | Items | Notes |
|---|---|---|
| **Confirmed as written** | 32 | G-01..G-08, F-01..F-04, F-06, F-07, F-09, F-10, I-01..I-05, R-01..R-05, R-07, R-08, O-01..O-04 |
| **Refined** | F-05 | `SERVICE_REPORT` condition is a false positive (report is auto-generated); narrowed to replacement-photo + outcome consistency |
| **Clarified** | F-08 | Not a duplicate of Gate 0; distinct CI/release gates (offline replay, GST/PDF goldens, DPDP/GPL evidence) |
| **Reclassified** | R-06 | Previously "out of scope"; live grep proves only one template is dispatchable — ongoing functional gap, now OPEN |
| **Removed** | 0 | — |

**Notable checks that prevented false positives:** no material PATCH route exists (F-09); no Android `direction` (F-10); email raises `409` (F-04); `ServiceReportVersion` has no PDF fields (R-01); no `inventory_holds`/`part_serial` (F-01); planned tables have no models (R-07); m0 pack/decision-log mismatch (O-02); M1 counts stale (O-03); master-data CSVs are synthetic (F-06).

## 6. Risk and sequence

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| OQ-08 slips past M1 | High (overdue) | R1.2/ERP rework | Escalate; Option A default; time-box |
| Pilot on pilot-grade verification | Medium | BR-07 trust | I-01 Phase 2 or documented pilot exception |
| Availability slow at scale | Medium | TAC-1 breach | F-03 measurement before materialisation |
| Master data weak (barcodes/GST) | Medium | Wrong parts/tax | F-06 + R-08 + D-05 stewardship |
| Notification gap unnoticed | High (was mislabeled) | Customer comms silently fail | R-06 now tracked; add template coverage test |
| OIDC cutover breaks sessions | Medium | Pilot lockout | Dual-mode + rollback (I-04) |

**Recommended sequence:** (1) G-01 + O-02/O-03 + M1 prep; (2) fast wins F-09 → F-05 → F-10 → R-01; (3) F-01 → F-02 → F-03; (4) R-06 template coverage; (5) I-01/I-02 (PD-11) → I-03 after OQ-08; (6) I-04 + G-03/G-06..08 + G-05 → M1; (7) F-06 → F-07 → F-08.

## 7. Exit criteria for this register

- No OPEN code-only unblocked items remain (F-01, F-02, F-03, F-09, F-10, R-01, R-06, O-01..04).
- DUE items signed (G-01, G-02, G-04, G-05).
- PROOF items evidenced (G-03, G-06..08).
- BLOCKED items re-scored after OQ-08/D-05 (F-06, F-07, I-03).
