# Task 61 — RM-024 (workbook row 493, G12, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-024 (`Partly fixed`, Batch 69): register distinguishes filtered no-results with Clear filters from no-quotations state; no-quotations copy now states quotations/POs originate from commercial/field workflow and register is read-only; third role-scope-specific empty explanation/scope wording and browser tests remain.
- Latest `review_results.jsonl` RM-024 overall `Confirmed`:
  - C1 register single generic EmptyState for every zero-row case; needed no-records-in-scope vs filtered-no-match (+ Clear filters) vs no-records-in-scope explanation (filtered/no-record split now delivered; third role-scope-specific explanation pending).
  - C2 empty copy implied quotations appear from service tickets with no creation workspace/dead end (now truthful origins/read-only copy delivered).
  - C3 approval inbox empty copy clear but does not mention configured approval rules or link to rules/delegations (no rules UI exists; tied MDA-118/d-rm-047).
  - C4 `Three states verified` unmet; consolidator priority note.
- Live: register has filtered no-results state with Clear filters vs no-quotations read-only/workflow-origin copy; approvals empty copy `Nothing waiting on you` + chain explanation; tests cover empty states (`CommercialRegisterPage`, `CommercialApprovalInboxPage`).

### Restated problem
Two-state register empty copy and truthful origin/read-only language are delivered; a third role-scope-specific explanation (`no records in your role scope` vs no records overall) depends on register scope wording decision `d-rm-022`/role scope policy, and approvals empty copy mentioning configured approval rules/linking rules/delegations depends on MDA-118/DEC-01 rules UI decision. Browser verification unavailable.

### Acceptance criteria
1. Register distinguishes filtered no-results with Clear filters from no-quotations state — PASS (Batch 69; `CommercialRegisterPage.test.ts`); third role-scope-specific empty explanation — DECISION (`d-rm-024`, linked `d-rm-022`/`d-rm-047`).
2. Empty copy honest about origin/read-only, no dead-end creation claim — PASS (copy states quotations/POs created through commercial or field workflow; register read-only; filtered copy suggests removing/clearing filters).
3. Approval inbox empty copy/states — PARTIAL: clear chain explanation; lacks configured-approval-rules mention/link, which depends on rules/delegations UI decision `d-mda-133`/`d-rm-047`/MDA-118 (`d-rm-024`).
4. Component tests — PASS (`CommercialRegisterPage` 9, `CommercialApprovalInboxPage` 3, plus finance/register lib tests -> 4 files 25 passed this session); browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI copy/empty-state verification; no schema/API change. | None |
| API / schemas / services | Register/summary/inbox APIs return role-scoped items/counts; backend scope definitions unchanged | Scope behavior unchanged; frontend shows empty states/read-only copy. | Role-scope wording/third empty state and rules UI decision |
| Web dashboard | `dashboard/app/(app)/commercial/page.tsx:330-350` filtered vs no-quotations EmptyState; `commercial/approvals/page.tsx:469-472` empty copy; `CommercialRegisterPage.test.ts`/`CommercialApprovalInboxPage.test.ts` | Filtered state has Clear filters; unfiltered state truthful read-only/workflow origin; approvals empty chain explanation; no role-scope-specific third state or configured rules mention/link. | Add third scope copy/rules mention after decisions; browser checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `CommercialRegisterPage.test.ts` (9), `CommercialApprovalInboxPage.test.ts` (3), `CommercialFinanceExportPage.test.ts` (4), `lib/commercial-register.test.ts` (9) | Targeted same-session **4 files, 25 passed**; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Scope/rules copy tests blocked on decisions; browser/e2e unavailable |

## Step 3. Options

1. **Accept two-state honest empty copy as PARTLY; record third scope state/rules mention decisions in `d-rm-024` (chosen).** No code change.
2. **Add role-scope-specific third empty state now.** Requires defining per-role scope wording/conditions (e.g., how to distinguish empty scope vs none overall without extra scope metadata/counts) and link to scope explanation; linked `d-rm-022` role-scope policy. Rejected without decision.
3. **Mention configured approval rules in approvals empty copy now.** Could add generic sentence without link; exact wording and whether link to future rules/delegations UI should exist depends on MDA-118/d-rm-047 UI decision; avoid premature dead link. Decision.
4. **Build rules/delegations UI to link from empty state.** Tracked `d-mda-133`/MDA-118; separate scope.

## Step 4. Recommend

- [x] Option 1 chosen: filtered/no-record states and truthful read-only copy verified; third role-scope state and approval-rules copy/link await decisions.
- [x] Buildable now: none remaining without scope/rules wording decisions.
- [x] Human decision needed: `d-rm-024` — define role-scope-specific empty state wording/conditions (linked `d-rm-022` scope text), and whether approvals empty state mentions configured approval rules and links rules/delegations once MDA-118 UI exists.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-024 verdict, register/approvals empty markup/copy and tests.
- Failure mode 1: claiming three states delivered — only filtered/no-record two-state + truthful copy verified; third scope state explicitly DECISION; handled.
- Failure mode 2: dead-end creation claim remains — no-quotations copy states commercial/field workflow origin and read-only register; filtered state no-results/Clear filters; handled.
- Failure mode 3: approvals copy misrepresented as mentioning rules — current copy does not; marked PARTIAL/DECISION; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/commercial` empty states; `/commercial/approvals` empty state; no change this task.
- Normal case: filtered zero rows -> "No results for these filters" + Clear filters; unfiltered zero -> "No quotations yet" truthful read-only/workflow copy; approvals empty -> "Nothing waiting on you" chain explanation.
- Edge case: invalid filters block fetch with Reset link; summary failure keeps register rows/fallback warning.
- Unauthorized: page gates unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Same-session targeted `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialApprovalInboxPage.test.ts components/CommercialFinanceExportPage.test.ts lib/commercial-register.test.ts` -> **4 files, 25 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS two-state / DECISION third scope state, AC2 PASS, AC3 PARTIAL/DECISION, AC4 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-024 CSV row: status remains `Partly fixed`, batch `Batch 148`, commit unchanged blank, append Batch 148 verification.
- Append `d-rm-024` decision entry to decisions-needed.md linking `d-rm-022`, `d-mda-133`, `d-rm-047`.
- Append Batch 148 to remediation-progress.md; ledger row 61 -> PARTLY / Batch 148 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-024 row changed.
- Commit docs; resume task 62, RM-025, batch 149.
