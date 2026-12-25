# Task 48 — MDA-290 (workbook row 434, G14, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-290 (`Partly fixed`, Batch 86): added outbox-wide delivery health summary to system-admin `GET /v1/notifications/outbox` and Delivery monitor — total/pending/sent/failed counts, oldest pending timestamp/age against existing 60s NTF freshness SLO, breach flag, generated_at, manual Refresh link and scope note; summary unfiltered and exposes no PII/payload. Backend `test_mda290_outbox_health_metrics.py` (2) + MW-16 (8) = 10 passed; dashboard notifications tests 12 passed. Remaining decision-gated: approval ageing source/definition and broader integration-health indicators/thresholds; no browser/PostgreSQL run.
- Latest `review_results.jsonl` MDA-290 overall `Partly confirmed`:
  - C1 system_admin can filter delivery rows (status/template/from/to) and retry failed outbox rows; backend scoping/masking (Not a bug / delivered).
  - C2 page lacked backlog/age summaries, approval ageing and broader integration-health indicators (outbox health summary now delivered Batch 86; approval ageing/integration health still absent).
  - C3 acceptance `Metrics for system_admin` unmet; no component/e2e tests (dashboard notification tests now exist; browser/e2e still absent).
  - C4 exact health metrics/measures undefined — product/ops decision needed.
  - C5 no dashboard/backend metrics tests (now delivered tests passing).
  - C6 priority/DB-29 partial note.

### Restated problem
Outbox delivery health metrics (counts by status, oldest pending age vs 60s freshness SLO, breach flag, generated time, refresh, scope note) are delivered and tested for system_admin without exposing PII/payload. Remaining DB-29 metrics — approval ageing definitions/source and broader integration-health indicators/thresholds — require product/operations definition before implementation.

### Acceptance criteria
1. system_admin outbox filters (status/template/date) and failed-row retry with audited/idempotent backend, masking/scoping — PASS (existing; MW-16 tests/full suite).
2. Outbox-wide backlog/age health summary on Delivery monitor and backend outbox response — PASS (Batch 86; backend `test_mda290_outbox_health_metrics.py` 2 + `test_mw16_notification_inbox.py` 8 = 10 passed; dashboard notification tests 12 passed; no PII/payload).
3. Approval ageing definitions/source and broader integration-health indicators/thresholds — DECISION NEEDED (`d-mda-290`; no measures defined in BRD/LLD beyond DB-29 partial).
4. `Metrics for system_admin` — PARTIAL: outbox health metrics delivered; approval ageing/integration health pending decision.
5. Backend/dashboard tests — PASS (10 backend, 12 dashboard); authenticated browser/e2e/PostgreSQL NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: outbox summary computed from existing notification outbox rows; no schema change. | Approval ageing may need source queries/indexes after definition |
| API / schemas / services | `backend/app/api/v1/notifications.py` system-admin outbox list/retry routes; outbox-wide health summary fields (total/pending/sent/failed, oldest pending timestamp/age vs 60s NTF freshness SLO, breach flag, generated_at); `services/notifications.py`; `api_schemas/notifications.py`; tests `test_mda290_outbox_health_metrics.py`, `test_mw16_notification_inbox.py` | System_admin GET outbox returns health summary plus rows; retry audited/idempotent; masking/scoping intact. | No approval-ageing metrics/source; no broader integration-error indicators (failed imports/external channels) or defined thresholds. |
| Web dashboard | `dashboard/app/(app)/notifications/page.tsx` Delivery monitor: filters, rows, Retry, health summary cards/oldest pending age/breach flag/generated_at/Refresh link/scope note; `lib/notifications.ts`; tests `NotificationsPage.test.ts` (4), `notifications.test.ts` (8) | Outbox health metrics rendered for system_admin with manual refresh and scope note; inbox/role-scoped notifications unchanged. | Approval ageing/integration-health panels after decision; browser/e2e responsive/a11y checks |
| Mobile | — | Android notifications inbox unaffected; push delivery out of scope (T13). | None |
| Tests / contracts / docs | Backend `test_mda290_outbox_health_metrics.py` (2), `test_mw16_notification_inbox.py` (8); dashboard `NotificationsPage.test.ts` (4), `lib/notifications.test.ts` (8) | Targeted this session: backend **10 passed**; dashboard **12 passed**. Full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped. | Tests for undecided approval-ageing/integration indicators blocked; browser unavailable |

## Step 3. Options

1. **Accept delivered outbox health summary as PARTLY; record approval-ageing/integration-health definitions in `d-mda-290` (chosen).** No code change.
2. **Define/implement approval ageing now.** Requires product/ops choices: which pending items (material transactions, centre change requests, count adjustments, commercial approvals?) and which timestamp/business-hours buckets/thresholds, scoping and UI; not defined; rejected without decision.
3. **Add broader integration-health indicators now.** Requires deciding sources (outbox last errors/channels, failed imports, external provider status), thresholds/alert states, refresh cadence, roles and PII constraints; not defined; rejected without decision.
4. **Fabricate generic health cards from current outbox fields only.** Would risk misleading metrics/definition drift; no.

## Step 4. Recommend

- [x] Option 1 chosen: outbox-wide health metrics delivered/tested; remaining DB-29 metrics await definitions.
- [x] Buildable now: none remaining without metric definitions/thresholds.
- [x] Human decision needed: `d-mda-290` — approval-ageing source/items/buckets/thresholds, integration-health indicator scope/sources/SLO thresholds, refresh cadence/polling, roles and PII constraints; update DB-29 acceptance and tests after definition.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-290 verdict, Batch 86 tracker note, notifications tests and decision search (no prior loop decision entry).
- Failure mode 1: claiming approval ageing/integration health delivered — explicitly DECISION; grep/tests show only outbox health summary; handled.
- Failure mode 2: outbox summary exposes PII/payload or unfiltered confusion — tracker/code note summary unfiltered aggregate counts/oldest timestamp, no PII/payload; tests pass; handled.
- Failure mode 3: tests not covering metrics — ran backend 10 passed and dashboard 12 passed; handled.
- Permissions/scope/PII unchanged (no code change; system_admin gate on outbox/delivery monitor; phones masked). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/notifications` system_admin Delivery monitor and `GET /v1/notifications/outbox`; no change this task.
- Normal case: system_admin opens Delivery monitor -> sees total/pending/sent/failed, oldest pending age vs 60s SLO/breach, generated_at, filters and retry actions, Refresh link and scope note.
- Edge case: empty outbox handles aggregates correctly (tests); retry idempotent/audited; non-system-admin inbox unaffected.
- Unauthorized: system_admin outbox gate unchanged; no payload/phone exposure.
- Rollback: no code change.

## Step 7. Implement and validate

- No code change.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_mda290_outbox_health_metrics.py tests/test_mw16_notification_inbox.py -q` -> **10 passed**.
- Ran dashboard `npx vitest run components/NotificationsPage.test.ts lib/notifications.test.ts` -> **2 files, 12 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS outbox health, AC3 DECISION, AC4 PARTIAL, AC5 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-290 CSV row: status remains `Partly fixed`, batch `Batch 135`, commit unchanged blank, append Batch 135 verification.
- Append `d-mda-290` decision entry to decisions-needed.md.
- Append Batch 135 to remediation-progress.md; ledger row 48 -> PARTLY / Batch 135 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-290 row changed.
- Commit docs; resume task 49, MDA-294, batch 136.
