# Task 9 — IU-001 (workbook row 2, G07, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-001: `Partly fixed`, Batch 54 (commit blank). Note claims Batch 54 added a compact `inventory-priority-summary` with Pending approvals + Below minimum cards ahead of the detail panels, honest fallbacks, primary `Record stock movement` and six header links unchanged, no no-minimum priority card (C3 decision), no global-sidebar change (C6).
- Latest `review_results.jsonl` IU-001: overall `Partly confirmed`.
  - C1 combined pending + replenishment summary: Partly confirmed (separate cards/sections previously).
  - C2 above-the-fold at QA viewports: Blocked (no authenticated session/representative data).
  - C3 no-minimum-set count in priority summary: Decision needed (approved S4 names Pending approvals and Below minimum only).
  - C4 Record stock movement primary action: Not a bug.
  - C5 six secondary header destinations: Not a bug.
  - C6 Locations/Holds absent from global nav: Decision needed; approved S4 only requires page-header links. Review evidence says `dashboard/domain/access.ts:93-117` omits Locations/Holds.
- Earlier handoff-validation note: live `NAV_LINKS` now includes `Stock locations` and `Stock holds` (`dashboard/domain/access.ts:173-182`, added in commit `5401e43`), so the review evidence and Batch 54 note statement "no global-sidebar change"/"omits" are stale relative to current code.

### Restated problem
The Inventory first screen originally separated pending approvals from stock summary metrics. Batch 54 added a compact two-card priority summary. The remaining open points are product decisions (whether a no-minimum-set card belongs in the priority summary and exact replenishment metric definition) and unverified above-the-fold placement at 390/768/1440px in an authenticated browser, plus an outdated statement about global navigation now that Locations/Holds are present.

### Acceptance criteria
1. `/inventory` renders a compact priority summary containing Pending approvals and Below minimum cards ahead of the detail panels — PASS.
2. Pending approvals card uses server `pending_count` + oldest age, with truthful fallbacks (`Loaded rows only — server count unavailable`, `Pending unavailable`) — PASS.
3. Below minimum card uses existing `low_stock = out_of_stock + below_minimum`, links to `stock_status=low`, sets active state/`aria-current="true"` when the low filter is applied, and shows an unavailable hint on failure — PASS.
4. Primary `Record stock movement` action (`btn-primary`) and the six secondary header links (Materials, Receipts, Transfers, Cycle counts, Locations, Holds) remain — PASS.
5. No-minimum-set count in the priority summary — DECISION NEEDED (not implemented pending PO decision).
6. Above-the-fold visibility at 390/768/1440px verified in an authenticated browser — NOT VERIFIED (environment unavailable).
7. Targeted regression tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: summary reads existing inventory service aggregates; no schema or migration involved. Search: `inventory-priority-summary` is dashboard-only. | None |
| API / schemas / services | `backend/app/services/inventory.py:5872-5926` (`pending_summary`), `:6196-6233` (`stock_summary`, `low_stock = below_minimum + out_of_stock`) | Server count/oldest age and low-stock count available to dashboard. | None |
| Web dashboard | `dashboard/app/(app)/inventory/page.tsx:314-345` (summary values/hints), `:355-378` (primary CTA + six links), `:446-486` (two-card summary section), `:492` `pending-approvals`, `:682` `stock-on-hand` | Two-card summary renders before detail panels; links/active state/fallbacks work. No no-minimum card. | C3 decision; C2 visual verification |
| Navigation | `dashboard/domain/access.ts:168-182` `NAV_LINKS` includes `/inventory/locations` and `/inventory/holds` under `inventory` group (added `5401e43`) | Statement that global sidebar omits Locations/Holds is false at current HEAD; page-header links also exist. | Documentation staleness only |
| Mobile | Android search for `inventory-priority-summary` | Not affected; dashboard-only change. | None |
| Tests / contracts / docs | `dashboard/components/InventoryLandingPage.test.ts` (19 tests; IU-001 describe block asserts 2 cards, hrefs, aria-label/content, active state, failure hints), `dashboard/app/globals.css` priority-summary styles | Targeted suite ran: 19 passed. | Above-fold viewport not browser-verified |

## Step 3. Options

1. **Accept Batch 54 implementation as PARTLY and record remaining decision + browser limitation (recommended).** No code change; update tracker/decision notes and correct stale sidebar claim. Meets AC1-4, 7; AC5 decision, AC6 environment. Risk: none. Files: docs only.
2. **Add no-minimum-set as a third priority card now.** Files: inventory page, CSS, tests. Meets AC5 speculatively but violates approved S4 and invents product policy not approved by PO; rejected.
3. **Remove Locations/Holds from global nav or expand summary further.** Would reverse later nav work or invent policy; no evidence requiring removal; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: Batch 54 code already satisfies the buildable portion; remaining no-minimum card is decision-gated (`d-iu-001`) and above-fold needs authenticated browser.
- [x] Buildable-now work: none remaining beyond existing code (verified passing).
- [x] Needs human decision: should a no-minimum-set count appear in the Inventory priority summary and what exact definition should "replenishment/Below minimum" use (`low_stock = out_of_stock + below_minimum` currently)?
- [x] Environment limitation: authenticated browser at 390/768/1440px.

## Step 5. Independent review

- Reviewer: self-review (no separate sub-agent spawned for this verification-only record); re-read issue evidence, criteria, trace and live code.
- Failure mode 1: summary cards could use global stock without scoping — checked `page.tsx:314-345`: uses `/v1/inventory/pending-summary` scoped API and `/v1/inventory/stock-summary`; no scope widening introduced. `handled`.
- Failure mode 2: active-state link could drop other filters/href wrong — test asserts `/inventory?stock_status=low` and `aria-current="true"`; `inventoryHref` builds query with `stock_status: "low"` and clears cursor. `handled`.
- Failure mode 3: stale doc claim about global nav could mislead follow-up — recorded correction in this task/CSV note; no UI change. `handled` as documentation correction.
- Permissions/data scope/PII unchanged. Verdict: **APPROVE** for PARTLY (no code change).

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory` page only consumes `/v1/inventory/pending-summary` and `/v1/inventory/stock-summary`; unchanged. No contract/DB/mobile impact.
- Normal case: summary shows `7` pending with `Oldest 3h 15m` and `3` below minimum; links jump/filter.
- Edge: summary fetch fails -> `Pending unavailable` / `Low-stock summary unavailable`; loaded pending rows fallback `Loaded rows only — server count unavailable`.
- Unauthorized case: page guarded by inventory role gates unchanged; API role gates unchanged.
- Rollback: documentation-only changes can be reverted without code impact.

## Step 7. Implement and validate

- No production code change (previous Batch 54 code remains).
- Ran `npx vitest run components/InventoryLandingPage.test.ts` in `dashboard/`: **19 passed** (includes IU-001 priority-summary block: 2 cards, hrefs, aria-label, active state, no "No minimum set", failure hints).
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS, AC5 DECISION NEEDED, AC6 NOT VERIFIED (browser unavailable), AC7 PASS.
- Not run: authenticated browser/Playwright 390/768/1440 visual/keyboard journeys, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only task. Existing Batch 54 code unchanged; tracker commit left blank.

## Step 9. Record, verify, commit

- Update only IU-001 CSV row: status stays `Partly fixed`, batch `Batch 96`, commit unchanged blank, append Batch 96 verification and corrected sidebar-statement note.
- Append `d-iu-001` to `docs/qa-review/loop-state/decisions-needed.md` (no-minimum card placement + replenishment metric definition).
- Append Batch 96 to `docs/qa-review/remediation-progress.md`; update ledger row 9 -> PARTLY / Batch 96 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-001 row changed.
- Commit docs and resume task 10, IU-002, batch 97.
