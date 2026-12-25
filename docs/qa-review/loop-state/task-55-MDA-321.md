# Task 55 — MDA-321 (workbook row 465, G01, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-321 (`Partly fixed`, Batch 73): explicit `ROLE_HOME` map/priority, role home brand link and queue/equipment/inventory/notification badges exist; dedicated per-role overview/landing page remains a product decision.
- Latest `review_results.jsonl` MDA-321 overall `Confirmed`:
  - C1 no explicit per-role home map/overview landing with pending cards/counts for Approvals/Inventory/Model review/Notifications; home was first visible nav link and badges only Inventory/Notifications (now ROLE_HOME map/priority and all four badges delivered).
  - C2 queue header summary not `4 pending oldest 24d`; raw count + tiny label no oldest-age value (meta label now human `pending approvals`, per-row age + >48h cue added; header oldest age not shown).
  - C3 queue no oldest-first default/sort toggle/kind filter/search (now oldest-first default for pending, Oldest/Newest toggle, kind filter, search).
  - C4 Reject/center decisions no confirmation step (now confirmation dialog + outcome copy via DecisionForm).
  - C5 `Pass` acceptance unmet; consolidator priority note.
- Existing loop decision `d-mda-311 / MDA-311 / NAV-UX-04` (Batch 92 parked) explicitly coordinates duplicate MDA-321 and records per-role overview vs explicit ROLE_HOME map, badge coverage and queue age summary choices.

### Restated problem
Explicit `ROLE_HOME`/priority map, role home brand link, four nav badges (queue pending approvals, inventory pending movements, equipment review pending, unread notifications), queue oldest-first default/order toggle/kind/search and decision confirmations are live and tested. Remaining product/UX decisions: dedicated overview/landing page vs accepting ROLE_HOME map, and whether queue header should show an oldest-age summary in addition to per-row age/>48h cue (already covered by `d-mda-311`).

### Acceptance criteria
1. Explicit per-role home map/priority and brand home link — PASS (`ROLE_HOME`, `ROLE_HOME_PRIORITY`, `homeRouteForRoles`, `access.test.ts`); dedicated Overview/landing page with pending cards — DECISION NEEDED (`d-mda-311`, duplicate MDA-321).
2. Badges for Approvals/Queue, Inventory, Model review and Notifications with accessible labels — PASS (`layout.tsx` parallel best-effort fetches; `NavLinks.tsx`; NavLinks tests 10).
3. Queue header summary `pending oldest...` — PARTIAL: count + `pending approvals` meta label, per-row relative age + >48h cue + UTC tooltip, pending oldest-first default + Oldest/Newest toggle + kind filter/search; header-level oldest age summary DECISION (`d-mda-311` question 3).
4. Decision confirmation/outcome clarity — PASS (`DecisionForm` confirm dialog/outcome copy; DecisionForm tests).
5. Tests — PASS (NavLinks 10, access 33, QueuePages 14 -> targeted **3 files, 57 passed**); authenticated browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: shell/nav/UI decisions; no schema change. | None |
| API / schemas / services | Layout consumes `/v1/inventory/pending-summary`, `/v1/change-requests?status=pending&limit=1` counts, `/v1/equipment?model_review_state=pending&limit=1` state_counts/total, `/v1/notifications/unread-count`; change-request list supports kind/q/requester/order/cursor | Badge counts fetched best-effort in parallel; backend supports queue filters/order/counts. | Overview landing page/header oldest summary policy (`d-mda-311`) |
| Web dashboard | `dashboard/domain/access.ts` ROLE_HOME/ROLE_HOME_PRIORITY/homeRouteForRoles; `app/(app)/layout.tsx:21-88` badge fetches; `components/NavLinks.tsx:114-254` badges/aria labels; `queue/page.tsx` tabs/search/kind/order/chips/counts/row ages; `components/DecisionForm.tsx` confirmations | Role home map, badges, queue filters/order/age cue and confirmations live; no dedicated overview/landing page; header meta is count + `pending approvals` (no oldest duration). | Landing/header age summary product decision; browser visual checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `NavLinks.test.ts` (10), `domain/access.test.ts` (33), `QueuePages.test.ts` (14), `DecisionForm.test.ts` (6) | Targeted this session: **3 files, 57 passed**; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Overview/header-age tests blocked on decision; browser/e2e unavailable |

## Step 3. Options

1. **Verify current ROLE_HOME/badges/queue behavior as PARTLY; rely on existing `d-mda-311` decision for overview vs map and header oldest summary (chosen).** No code change/new decision.
2. **Build dedicated per-role Overview page with pending cards now.** Requires product/UX decision on whether explicit ROLE_HOME map suffices, card definitions/counts/permissions, mobile layout and tests; parked `d-mda-311`/MDA-311. Rejected without decision.
3. **Add queue header oldest-age summary now.** Requires defining summary age formula/range (filtered page? full pending queue?), formatting/role display and whether it replaces meta label; `d-mda-311` question 3. Rejected without decision.
4. **Add extra badge sources/refresh now.** All four nav badges already exist with accessible labels; no gap.

## Step 4. Recommend

- [x] Option 1 chosen: explicit role-home map, four badges, queue ordering/filtering/urgency cues and confirmations verified; remaining policy already parked `d-mda-311`.
- [x] Buildable now: none remaining without overview/header-age product decision.
- [x] Human decision needed: `d-mda-311` (covers MDA-321) — accept explicit ROLE_HOME map vs build overview page; accept queue per-row age/>48h cue + oldest-first default vs add header oldest-age summary; document decision and reconcile duplicate notes.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px keyboard/visual checks not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-321 verdict, ROLE_HOME/badges/queue/DecisionForm code, existing `d-mda-311` decision and tests.
- Failure mode 1: claiming dedicated overview page exists — explicitly DECISION/parked `d-mda-311`; handled.
- Failure mode 2: badges missing for Queue/Equipment — layout fetches all four and NavLinks renders accessible badges; NavLinks tests pass; handled.
- Failure mode 3: duplicate decision entry — links existing `d-mda-311` covering MDA-321; no duplicate created; handled.
- Permissions/scope/PII unchanged (no code change; layout badge fetches role-gated). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: shell layout/NavLinks home links/badges, `/queue` header/filters, DecisionForm; no change this task.
- Normal case: each role lands on ROLE_HOME; nav badges show queue/inventory/equipment/notification counts where role permits; pending queue defaults oldest-first with age cues; decisions require confirmation.
- Edge case: badge fetch failures best-effort return null without blocking pages; old pending >48h shows cue; filtered queue uses order toggle/chips.
- Unauthorized: role gates unchanged; badge fetches only for permitted roles.
- Rollback: no code change.

## Step 7. Implement and validate

- No code change; no new decision (d-mda-311 covers MDA-321).
- Ran dashboard `npx vitest run components/NavLinks.test.ts domain/access.test.ts components/QueuePages.test.ts` -> **3 files, 57 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS map / DECISION overview, AC2 PASS, AC3 PARTIAL/DECISION header age, AC4 PASS, AC5 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px keyboard/visual checks, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-321 CSV row: status remains `Partly fixed`, batch `Batch 142`, commit unchanged blank, append Batch 142 verification.
- No new decision entry: existing `d-mda-311` covers MDA-321 overview/header-age policy.
- Append Batch 142 to remediation-progress.md; ledger row 55 -> PARTLY / Batch 142 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-321 row changed.
- Commit docs; resume task 56, MDA-324, batch 143.
