# Task 15 — IU-030 (workbook row 31, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-030 (`Partly fixed`, Batch 65): transfer detail includes a chronological status timeline, embedded role-masked `AuditHistory` with paging, per-serial Out/In or Return to source ledger links, state-specific cancelled/received/read-only guidance, friendly invalid link state, custom not-found page and trusted load error copy. Remaining: receipt-reason capture is decision-needed (no schema/model field), and browser/AT checks were not run.
- Latest `review_results.jsonl` IU-030 overall `Partly confirmed`: C2 actor/time/cancel reason already present; C4 cancelled compensating link presentation was decision-gated but IU-021 was subsequently fixed in Batch 19 (`Return to source`); C5 per-serial links fixed in Batch 61; C1/C3/C6/C7 fixed across Batches 59/60/65; remaining open question is whether a receipt reason should exist and manual visual/keyboard validation.
- Related rows: IU-017/IU-024 fixed Batch 59, IU-021 fixed Batch 19, IU-022 fixed Batch 61, IU-026 fixed Batch 60, IU-027 fixed/shared root Batch 65, IU-033 fixed Batch 65.

### Restated problem
The S9 transfer-detail completeness recommendation was previously recorded as partly fixed because receipt-reason capture is not modelled and manual browser validation is unavailable. Buildable detail items are already delivered; re-verify them and document the remaining product decision without inventing a reason field or policy.

### Acceptance criteria
1. Transfer detail renders a chronological status timeline (Created → Dispatched → Received/Cancelled with actor/time/reason) — PASS (existing Batch 59 implementation; regression test).
2. Actor/time for created/dispatched/received/cancelled and cancellation reason remain visible — PASS (existing detail key-value panel + cancelled callout).
3. Embedded role-masked AuditHistory panel with cursor paging exists and loads `GET /v1/audit/entities/stock_transfer/{id}` — PASS (existing detail page + TransfersPages tests).
4. Cancelled compensating ledger link is labelled `Return to source` and received keeps Out/In; per-serial ledger links are rendered — PASS (existing implementation + tests).
5. Cancelled, received and read-only detail states show distinct state-specific guidance — PASS (existing copy assertions).
6. Invalid UUID/404 shows friendly unavailable state with back link and custom not-found page — PASS (existing page logic, not-found.tsx and tests).
7. Receipt reason capture is intentionally NOT implemented without a product/data-model decision — DECISION (`d-iu-030`).
8. Authenticated browser/AT visual and keyboard verification at 390/768/1440px — NOT VERIFIED (no browser session).
9. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: transfer tables have `dispatched_at/received_at/cancelled_at/cancel_reason`; no receipt-reason column exists. Adding one needs product/data-model decision. | Receipt reason decision |
| API / schemas / services | `backend/app/api_schemas/inventory.py:259-320`; `backend/app/services/inventory.py:3893-3910,4037-4055` | `StockTransferLineOut` exposes per-serial `out_transactions`/`in_transactions`; `StockTransferOut` exposes actor/time/cancel reason; `receive_stock_transfer` takes no reason; `cancel_stock_transfer` takes required reason. | No receipt reason (decision) |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/[id]/page.tsx:45-116,248-297,329-416,506-526`; `dashboard/app/(app)/inventory/transfers/[id]/not-found.tsx`; `dashboard/lib/transfers.ts` (`transferStatusTimeline`, `transferLineLedgerLinks`); `dashboard/lib/transfers-list.ts` (`transferDetailLoadError`) | Invalid UUID/404 friendly flows, timeline, audit history with cursor query, per-serial links, state-specific copy, receive/cancel actions and pending dialog are implemented. | Browser/AT verification unavailable |
| Mobile | — | Not affected: Android transfer UI/API contract unchanged; no backend schema change this batch. | None |
| Tests / contracts / docs | `dashboard/components/TransfersPages.test.ts` (13 tests incl. timeline, cancelled Return to source, received history paging, per-serial ledger links); `dashboard/lib/transfers.test.ts` (16 tests); `backend/tests/test_mw19_stock_transfers.py` (13 tests) | Dashboard transfer detail/page tests and backend transfer tests pass; no new schema/contract change. | Browser/e2e tests unavailable |

## Step 3. Options

1. **Re-verify delivered work and keep IU-030 PARTLY with decision `d-iu-030` for receipt reason (chosen).** No code change. Preserves existing schema/API; avoids inventing a product field; documents browser/AT limitation. Meets AC1-6,9; AC7 decision; AC8 environment-blocked.
2. **Add an optional receipt reason column/migration/API/UI now.** Would require deciding whether reason is required/optional, which role enters/edits it, length/masking/audit/export behavior, and whether existing received rows need backfill. This is new product/data policy; inventing it would violate the decision rule and require a migration/OpenAPI change. Rejected.
3. **Hide the receipt reason requirement by marking it not needed.** Unsatisfactory without PO confirmation; the QA recommendation includes receipt actor/time/reason and review C2 explicitly says a receipt reason is not modelled and would need a decision. Rejected.

## Step 4. Recommend

- [x] Option 1 chosen: all buildable S9 detail work is already delivered and regression-verified; only receipt reason (decision) and browser/AT validation (unavailable environment) remain.
- [x] Buildable now: none remaining.
- [x] Human decision needed: `d-iu-030` — decide whether receipt reason is required; options: (A) leave absent (current model; document receipts capture no reason), (B) optional free-text receipt note, (C) mandatory reason 10–500 chars; if B/C define model/migration/API/schema, receive/cancel/read-only UI, masking/length and audit/export impact. Suggestion: decide A unless operations needs a receipt exception note; then add as optional only.
- [x] Environment limitation: authenticated 390/768/1440px keyboard/AT browser checks.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-030 review claims, current detail page and tests.
- Failure mode 1: overstating `Matches S9 checklist` while receipt reason is absent — handled by keeping `Partly fixed` and recording `d-iu-030`; no false Fixed.
- Failure mode 2: cancelled transfer still showing generic `In` link — test `TransfersPages.test.ts:329-408` asserts `Return to source` and cancelled copy; handled.
- Failure mode 3: serial-level links missing/duplicated — `StockTransferLineOut` per-serial transaction arrays and `TransfersPages.test.ts` ledger link assertions cover; handled.
- Failure mode 4: invalid UUID or 404 raw error — detail page validates `isTransferId`/maps 404 to custom not-found with back links; handled.
- Failure mode 5: adding receipt reason by guess could alter contracts/POST body — avoided by decision entry; handled.
- Permissions/scope/PII unchanged (`INVENTORY_ROLES`; AuditHistory endpoint inventory-gated; no new data exposure). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers/[id]` and `/v1/inventory/transfers/{id}`, `/v1/audit/entities/stock_transfer/{id}`; no code change this task.
- Normal case: received transfer shows timeline Created→Dispatched→Received with actor/time and embedded history.
- Edge case: cancelled transfer shows Cancelled timeline, cancellation reason, Return to source compensating link, cancelled guidance; invalid UUID shows friendly unavailable + Back to transfers; missing record uses `not-found.tsx`.
- Unauthorized: detail requires `INVENTORY_ROLES`; only `TRANSFER_ROLES` can receive/cancel; role-masked audit history; unchanged.
- Rollback: no code change; earlier transfer detail commits remain.

## Step 7. Implement and validate

- Test first: no code change needed; existing regression tests re-run.
- `cd dashboard && npx vitest run components/TransfersPages.test.ts lib/transfers.test.ts` → **29 passed** (2 files).
- `cd backend && .venv/Scripts/python.exe -m pytest tests/test_mw19_stock_transfers.py -q` → **13 passed**.
- Note: script suite in this Windows working copy needed `docs/openapi.json` line endings normalized to LF so registry sha matches committed blob; registry check passed and script suite returned to baseline 169 passed / 1 pre-existing failure (`test_partition_covers_every_snapshot_operation_once` hardcodes 163). No content change to OpenAPI snapshot (git blob unchanged).
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS, AC5 PASS, AC6 PASS, AC7 DECISION NEEDED, AC8 NOT VERIFIED, AC9 PASS.
- Not run: authenticated browser/AT, PostgreSQL runtime, Android UI.

## Step 8. Commit the code

- No code commit: verification/record-only; existing Batch 59/60/61/65 code verified unchanged. Tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-030 CSV row: status remains `Partly fixed`, batch `Batch 102`, commit unchanged blank, append Batch 102 verification note.
- Add `d-iu-030` to `decisions-needed.md` (receipt reason policy).
- Append Batch 102 to `remediation-progress.md`; ledger row 15 -> PARTLY / Batch 102 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-030 row changed.
- Commit docs; resume task 16, IU-031, batch 103.
