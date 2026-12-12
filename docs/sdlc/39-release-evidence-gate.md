> **Lens:** QA + Security + TPO · **Inputs:** US-018 AC-1…AC-4 / TAC-2/4, F-08 (`pending-issue-dec12.md` §F-08), `release.yml` · **Status:** IMPLEMENTED (CI gates) — device matrix + external Gate 0 evidence still open · **Date:** 2026-12-13

# F-08 — release gate evidence

US-018 requires four release-blocking gates. This slice automates the code-level gates and makes the legal/privacy evidence a hard precondition of the release workflow.

## 1. What is now automated

| Gate | Where | What it proves |
|---|---|---|
| **GST goldens** | `backend/tests/test_gst_golden.py` (9 tests) | Intra/inter-state, discount, zero-rate, half-up odd paise, multi-rate, largest-remainder line allocation; expected totals are hand-computed and an invariant matrix reconciles totals |
| **PDF content golden** | `backend/tests/test_release_pdf_golden.py` | A fixed service-report payload renders the approved content snapshot (template version, report/ticket/CRM, equipment serial, engineer, material, signature) — the hash must be updated deliberately |
| **Offline replay (1,000 actions)** | `backend/tests/test_offline_replay.py` | 1,000 queued material actions + 1,000 identical replays produce exactly 1,000 movements, one event per action, intact proposed total and no duplicate balance movement |
| **DPDP/GPL evidence** | `release/evidence.yaml` + `scripts/check_release_evidence.py` + `release.yml` `evidence` job | DPIA/retention reference, GPL/legal reference, PII result (0 high findings), test report, OpenAPI strict result, Gate 0 status and approval — placeholders (`TBD`/`TODO`/`PENDING`) block the release |
| **PII/security scan** | existing `pii-scan` job + role/audit tests (`architecture.yml`) | no high finding; no raw verification code in logs/events/audit (covered by verification tests) |
| **Contract gate** | `contract-parity` job | OpenAPI strict, 0 breaking/0 additive |

The release workflow order is now `guard → evidence → images → deploy-dev → test → staging → prod`, so a candidate without evidence cannot reach an environment.

## 2. Filling the evidence

1. Copy the CI run links into `release/evidence.yaml`:
   - `tests.report` (backend/scripts/dashboard/android suites), `tests.contract` (e.g. `85 paths / 105 ops, 0 breaking`);
   - `pii.report` and `pii.high_findings: 0`.
2. Attach the privacy/legal pack references: `dpia.reference` (+ `retention_reviewed: true`), `gpl.reference` (+ `licence_checked: true`).
3. Record `gate0.status` (`go`/`conditional-go`) and `gate0.evidence`.
4. Record the approver and date.
5. Run `python scripts/check_release_evidence.py` locally before dispatching the release.

The shipped file is intentionally incomplete, so the release job fails until step 1–4 are done — that is the gate working, not a broken pipeline.

## 3. What this slice does **not** cover

- **Android offline replay/restart/conflict on a device matrix** — the 1,000-action replay above is the server-side contract for the sync path; the Android WorkManager replay and restart/conflict scenarios (US-018 LLD) need a device/emulator campaign and are recorded as unverified.
- **Dependency/secret scans** — provided by the image workflow (SBOM/scan/sign); evidence links are captured in `tests.report`/`pii.report` rather than duplicated here.
- **Gate 0 cloud controls** — external (`G-03`); the gate only records its status/evidence.
- **Legal sign-off content** — this gate checks presence/validity, not legal sufficiency.

## 4. Verification (2026-12-13)

- `backend/tests/test_gst_golden.py` — 9 passed.
- `backend/tests/test_release_pdf_golden.py` — 1 passed (approved SHA in the file).
- `backend/tests/test_offline_replay.py` — 1 passed (~24 s; 1,000 create + 1,000 replay).
- `scripts/tests/test_release_evidence.py` — 7 passed; the shipped template blocks by design.
- `scripts/check_release_pipeline.py` — PASSED after adding the `evidence` job (guard → evidence → images).
