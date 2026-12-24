# Task 10 — IU-002 (workbook row 3, G07, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-002: `Partly fixed`, Batch 55. Note says plain-language metric definitions were added inside Stock on hand as an accessible `dl` (`role=note`, `aria-labelledby="How to read stock metrics"`): On hand, Available, Proposed, Held, Reorder/Reorder total, Below minimum count overlap, Out of stock, Below threshold only, In stock, No minimum set; hint updated to "No threshold configured — not a stockout indicator"; responsive CSS added.
- Latest `review_results.jsonl` IU-002: overall `Partly confirmed`.
  - C1 Below minimum includes out-of-stock overlap: Not a bug (hint present).
  - C2 plain-language Available/Proposed/Held definitions: Partly confirmed (Reorder total already defined, others missing).
  - C3 rendered adjacency/readability/accessibility: Blocked (no authenticated browser).
  - C4 No minimum set means no threshold configured: Partly confirmed.
  - C5 metric definitions match code: acceptance check.
- Batch 55 implemented the missing copy and tests; current live code still has the definitions.

### Restated problem
Stock metric labels (Available, Proposed, Held, No minimum set) lacked plain-language definitions adjacent to the stock table. Batch 55 added them; the only remaining gap is C3 rendered visual/keyboard/screen-reader verification in an authenticated browser at 390/768/1440px.

### Acceptance criteria
1. C1 Below minimum hint/aria states it includes out-of-stock rows — PASS.
2. C2 Concise accessible definitions for On hand, Available, Proposed, Held and Reorder/Reorder total beside the metrics — PASS.
3. C4 No minimum set explained as no effective threshold configured, excluded from low-stock counts, not a stockout indicator — PASS.
4. C5 Definitions match backend formulas (Available = max(0, on_hand - proposed outgoing - held); Reorder = max(0, min - available); low_stock = below_minimum + out_of_stock; no-minimum excluded) — PASS.
5. C3 Rendered adjacency/wrapping/keyboard/screen-reader verified in authenticated browser at 390/768/1440px — NOT VERIFIED (environment unavailable).
6. Targeted regression tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: read-only display copy from existing inventory aggregates. | None |
| API / schemas / services | `backend/app/services/inventory.py:5724-5727` `low_stock = below_minimum + out_of_stock`; `:6196-6233` stock summary | Formulas unchanged and match definitions. | None |
| Web dashboard | `dashboard/app/(app)/inventory/page.tsx:900-999` `.stock-metric-help` with `<dl>` definitions; `:345` Below minimum hint; `:889-897` No minimum set / Reorder hints; CSS `.stock-metric-help/definitions` | All definitions present inside Stock on hand after cards before table. | C3 browser verification only |
| Mobile | — | Not affected: dashboard-only help text; no API change. | None |
| Tests / contracts / docs | `dashboard/components/InventoryLandingPage.test.ts` (19 tests incl. accessible definitions and formula alignment) | Targeted run: 19 passed. | Rendered visual/a11y unverified |

## Step 3. Options

1. **Accept Batch 55 definitions as PARTLY and record browser-only verification gap (recommended).** No code change. Meets AC1,2,3,4,6; AC5 environment. Risk: none.
2. **Add further wording/policy tweaks.** Not needed; wording matches DEC-03 and backend formulas; would risk inventing definitions. Rejected.
3. **Attempt browser verification without authenticated session.** Not possible honestly; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: existing implementation satisfies all buildable copy/accessibility-markup criteria; only authenticated browser verification remains.
- [x] Listed buildable now: none remaining.
- [x] Human decision needed: none (metric semantics defined in DEC-03 / code).
- [x] Environment limitation: authenticated inventory_user browser/AT verification at 390/768/1440px.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned for this verification-only record); re-read issue, criteria, trace and live code.
- Failure mode 1: definitions could contradict backend formulas — checked `inventory.py:5724-5727,6196-6233` and page copy; Available/Reorder/low_stock align. `handled`.
- Failure mode 2: help text could be inaccessible/hidden — semantic `dl`, `role="note"`, `aria-labelledby` verified in source, test asserts `#stock-metric-help` inside Stock panel with title and terms. `handled` (source/jsdom evidence; real AT unverified as recorded).
- Failure mode 3: No minimum set wording could imply stockout — updated hint says "No threshold configured - not a stockout indicator" and definition says excluded from low-stock counts/not stockout. `handled`.
- Permissions/scope/PII unchanged. Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: dashboard Stock on hand help block only; no API/contract/DB/mobile impact.
- Normal case: user reads definitions beside Available/Min, Proposed, Held, Reorder columns inside Stock on hand panel; collapsed? not collapsible, rendered after summary cards.
- Edge case: stock fetch error -> `!stockError` hides help block (`page.tsx:900`) avoiding stale definitions alongside error.
- Unauthorized: page/API role gates unchanged.
- Rollback: documentation-only validation; code already committed Batch 55.

## Step 7. Implement and validate

- No code change.
- Ran from `dashboard/`: `npx vitest run components/InventoryLandingPage.test.ts` -> **19 passed** (includes IU-002 definitions/formula assertions).
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS, AC5 NOT VERIFIED (browser), AC6 PASS.
- Not run: authenticated browser/Playwright and assistive-technology checks at 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only. Batch 55 code unchanged; tracker commit left blank.

## Step 9. Record, verify, commit

- Update only IU-002 CSV row: status stays `Partly fixed`, batch `Batch 97`, commit unchanged blank, append Batch 97 verification.
- No new decision entry: no product policy needed (DEC-03 covers metric semantics).
- Append Batch 97 to `remediation-progress.md`; ledger row 10 -> PARTLY / Batch 97 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-002 row changed.
- Commit docs; resume task 11, IU-011, batch 98.
