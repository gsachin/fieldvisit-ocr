> **Lens:** TPO + PO · **Inputs:** `pending-issue-dec12.md` register, `TASK_STATUS.md` T1–T20, `21-m1-readiness-review.md`, `13-m0-decision-pack.md` · **Status:** LIVING LIST · **Date:** 2026-12-13 · **Tree:** migrations `0021`, 343 backend / 158 script tests, OpenAPI 85 / 105 / 145, 40 owned tables
>
> **Companion to:** `pending-issue-dec12.md` (the 2026-12-12 issue register). This file is the forward-looking task list after the code-only items closed; the register remains the historical evidence log.

# Pending tasks — remaining list (dec 12.1)

Everything code-only and unblocked from the register is now delivered (F-01/02/03/05/09/10, R-01/03/06/08, O-01…O-04, plus the F-08 and R-02 code slices). This is the authoritative list of what is **still open**, grouped by what actually blocks it.

Status vocabulary: **READY** (can start with code/docs now), **DECIDE** (needs your/PO/Finance/ARB signature), **EXTERNAL** (provider, data, IdP, cloud or device), **DEFERRED** (deliberately postponed).

## A. Ready now — needs only an approval or a short window

| ID | Task | Current state | Next action | Owner | Exit criteria |
|---|---|---|---|---|---|
| P-01 | **T7 destructive legacy-location drop** | Phase 1 done: FK-only writes, derived reads, verifier; `stock_location`/`default_stock_location` still exist (migration head `0021`) | Approve a release-window destructive migration (`0022`) that drops both columns and removes the remaining serializer/PDF/commercial fallbacks; run `check_legacy_locations.py --strict` clean on a staging copy first | Backend + SRE | Zero mismatches over a release window; columns dropped; contract unchanged |
| P-02 | **R-03 production switch** | OTP flow shipped (`0021`); default `CONTACT_VERIFICATION_REQUIRED=false` | Set the flag true in production config, verify the pilot centres' primary contacts, keep the audited override documented | Ops + Master data | All active pilot centres verified or have a documented override; no unverified delivery in logs |
| P-03 | **R-08 data remediation** | Tooling shipped (`scripts/barcode_remediation.py`) | Run `--report` on the real master data, re-scan/confirm affected parts, `--apply`, then `--check` | Data steward | `--check` exit 0 (zero missing barcodes for active parts, exceptions listed) |
| P-04 | **AC-7 load proof (T15)** | 50c: 128 rps / p95 1.17 s; 1,000-user profile unstable on this host; runbook `37` ready | Execute `37` on a Linux staging runner (psycopg, pool 40+10, `max_connections=300`, driver off-host) incl. the 1-hour soak | SRE + QA | Availability p95 ≤300 ms, barcode ≤1 s, 0 errors, flat soak; JSON attached to `35` |
| P-05 | **UAT-21/22 device campaign** | Android scanner/availability + adjustment UI unit-tested; no device demo | Run the UAT script on a real device/emulator; capture screenshots and scanner behaviour | QA + Field ops | Signed UAT-21/22 result; scanner runtime verified |
| P-06 | **R-02 publication enable** | Payload schema contract tests landed; `commercial_events_enabled=false` | After D-03: enable publication, attach a consumer, watch outbox lag | Backend + Finance | Events published with schema validation; lag SLO green |
| P-07 | **F-08 remaining evidence** | GST/PDF/replay goldens and the DPDP/GPL gate shipped | Attach dependency/secret scan links, legal sufficiency and Gate 0 evidence in `release/evidence.yaml`; run the Android WorkManager replay/restart/conflict matrix | QA + Security + Legal | `check_release_evidence.py` exit 0 on the release candidate; device matrix recorded |

## B. Blocked on a decision or signature

| ID | Task | Blocker | Decision needed | Exit criteria |
|---|---|---|---|---|
| P-08 | **G-01 — OQ-08 system-of-record matrix** | Unsigned, overdue (due 2026-12-11) | PO + Finance sign Option A (recommended) and record it in `decision_log.json` | Signed matrix; MOD-04/07/US-016/017 wording updated |
| P-09 | **G-02 — M1 review (2026-12-22)** | Scheduled | Run `21-m1-readiness-review.md`: OQ-08/D-06/OQ-ERP-01, Gate 0 re-score, ADR sign-off, budget/RACI, pilot/UAT → proceed / re-baseline / fallback | Recorded M1 decision |
| P-10 | **G-04 — ADR-015…021 ARB sign-off** | ARB session not held | ARB review with conditions | Signed ADRs |
| P-11 | **G-05 — IA-11 budget/RACI + IA-15 pilot/UAT plan** | Drafts only | PO + Finance + QA approve | Approved budget/RACI and UAT plan |
| P-12 | **I-04 — user OIDC cutover** | 7 IdP decisions + tenant/claim mapping | Security/IT decide provider, claims, JIT, exchange, dual-mode window | Dual-mode cutover with rollback evidence |
| P-13 | **I-05 — workload OIDC + SPIFFE** | IdP/JWKS not configured; mesh decision (ADR-006) | Platform configures JWKS; ARB confirms SPIFFE path | Live asymmetric workload identity; mesh after ADR-006 |
| P-14 | **D-03 — notification/event template sign-off** | D-03 evidence incomplete | Finance/PO approve templates + outbox schemas | Templates/events enabled with evidence |

## C. Blocked on external providers, data or cloud access

| ID | Task | Blocker | Next action | Exit criteria |
|---|---|---|---|---|
| P-15 | **F-04 — quotation email delivery** | PD-11 email provider | Implement the provider adapter behind the existing `409 DELIVERY_PROVIDER_PENDING` seam when credentials exist | Email send with receipts; delivery tests |
| P-16 | **I-01 — D-04 Phase 2 (SMS/DLT, receipts)** | PD-11 vendor/DLT registration | Vendor onboarding, real provider config, receipt webhook, manager-issue flip | Customer code delivered by real SMS with receipts |
| P-17 | **I-02 — MOD-04 external gates** | D-03 + D-05 data + email/events | Sequence after P-08/P-14/P-15 | Production quotations with delivery + events |
| P-18 | **F-06 — real D-05 master-data extract** | No production extract (≥95% coverage) | Run P0-21 import dry-run on the real extract | Validator clean on real data |
| P-19 | **F-07 — US-017 reconciliation/cutover** | Needs OQ-08 + D-05 | Build reconciliation report + repeatable cutover after P-08/P-18 | Repeatable cutover with reconciliation evidence |
| P-20 | **I-03 — MOD-07 Phase 1–2** | OQ-08 not signed | Target/mirror/webhook/DPA decisions, then ERP writes | Finance connector writing with DPA |
| P-21 | **G-03 — Gate 0 evidence + re-score** | Cloud/staging access | Execute `14-gate0-evidence-runbook.md`; close DR-01/02/03/08/14 | Gate 0 GO with evidence |
| P-22 | **G-06 — IA-12 cluster deploy/rollback** | Cluster access | Deploy the service template + Istio edge; rollback drill | Staging deploy/rollback evidence |
| P-23 | **G-07 — IA-13 AWS plan/apply/PR** | AWS account/approval | Plan → cost review → apply → PR | Provisioned MSK/Redis with PR |
| P-24 | **G-08 — IA-14 Pod Identity + S3 round trip** | AWS IAM | Apply IAM, prove save/read/presign/delete | Real S3 evidence |

## D. Tracked future work (not defects)

| ID | Item | Release | Note |
|---|---|---|---|
| P-25 | `delivery_events` | R1.2 | COM quote/PO delivery log and resend |
| P-26 | `notification_templates` | R1.1 | Template versions/content (currently code registry) |
| P-27 | `delivery_receipts` | R1.1 | Provider receipts without the code |
| P-28 | `import_batches` | R2 | Master-data import batch/rollback |
| P-29 | `report_jobs` / `export_jobs` | R2 | Async reporting/export jobs |
| P-30 | `catalogue_sync_events` | R3 | Catalogue projection sync |
| P-31 | Microservices extraction | Gate G1 | Not before G1; 14 deployables in `09` |

## E. Recommended order

1. **P-08 (OQ-08)** — unblocks P-14, P-17, P-19, P-20 and the finance wording.
2. **P-02 + P-03** — cheap operational wins on the contact/barcode trust gaps.
3. **P-01 (T7 drop)** — one release window, low risk now that T15 removed the hot-path legacy reads.
4. **P-04 + P-05** — evidence for the two "unverified" quality claims.
5. **P-09 (M1 review)** — take the decision with the evidence above attached.
6. **P-15/P-16 (PD-11)** — then P-06, P-17 and the remaining F-08 evidence.
7. **P-18/P-19** — data cutover once a real extract exists.

## F. Definition of done for this list

- No **READY** item remains (all either done or reclassified with a decision).
- Every **DECIDE** item has a signed record in `decision_log.json` or the M1 decision record.
- Every **EXTERNAL** item has attached evidence (provider receipt, cloud proof, extract report, load JSON).
- `release/evidence.yaml` passes `scripts/check_release_evidence.py` for the release candidate.
