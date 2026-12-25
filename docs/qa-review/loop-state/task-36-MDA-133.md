# Task 36 — MDA-133 (workbook row 277, G12, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-133 (`Partly fixed`, Batch 69): system_admin reaches register with global scope, filters/KPIs/rows/details and self-approval guards remain; approval rules/delegations admin and finance-export audit visibility remain decision-gated (RM-046/role policy) plus browser tests.
- Latest `review_results.jsonl` MDA-133 overall `Confirmed`:
  - C1 system_admin global register scope and row links work (Not a bug).
  - C2 system_admin lacked commercial workspace and full filters/KPI summary (no quote/PO/release UI; only status/po_status; no conversion/ageing KPIs) — since delivered by Batches 8/16/69.
  - C3 no rules/delegations admin views, approval chain/decision history views, or finance-export audit visibility on commercial pages.
  - C4 self-approval block preserved for quotation/PO creator; tests exist (Not a bug).
  - C5 validation for rules/delegations/chain/audit views absent.
- Overlaps parked decisions `MDA-118`, `RM-046`, `d-rm-047` (role policy/DEC-01) and existing `d-iu-126` irrelevant.

### Restated problem
System_admin has global commercial register scope; register filters/chips/KPIs, quotation detail workspace actions, approval chains/decision history, PO capture/edit/approve and release/reverse UI are live, and self-approval blocks remain enforced server-side. The remaining items are approval rules/delegations admin UI and direct finance-export audit visibility on commercial pages, both tied to parked product/security decisions (MDA-118/DEC-01/d-rm-047); generic `/audit` already records and maps `commercial_finance_export` to the finance-export page.

### Acceptance criteria
1. system_admin global register scope and working row/detail links — PASS (backend register `is_admin`; dashboard `/commercial`, `/commercial/quotations/[id]` APPROVER_ROLES; tests).
2. Commercial workspace with full register filters, active chips, KPI summary and quote/PO/release UI — PASS (MDA-108/109/119/121 + workspace forms; `CommercialRegisterPage.test.ts`, `CommercialDetailPage.test.ts`, `CommercialWorkspaceForms.test.ts`).
3. Approval chain + decision history views on commercial pages — PASS on quotation detail (quotation and PO approval chain blocks, delivery/send history, releases); approval rules/delegations admin UI — DECISION NEEDED (backend routes exist; parked MDA-118/DEC-01; cross-ref `d-mda-133`).
4. Finance-export audit visibility — PARTIAL/DECISION: finance export audit entity `commercial_finance_export` is recorded and generic `/audit` maps it to `/commercial/finance-export`; no direct commercial-page audit link/filtered view — DECISION NEEDED (whether direct surface required, role policy; `d-mda-133`/`d-rm-047`).
5. Self-approval block preserved: creator cannot approve own quotation/PO; backend guards and tests — PASS (`test_approval_inbox.py`, `test_commercial_quotations.py`; this session 10 backend tests passed).
6. Targeted tests / frontend build pass — PASS; browser/e2e/manual verification NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: commercial workspace/rules endpoints existing; no schema change this task. | None |
| API / schemas / services | `backend/app/api/v1/commercial.py` (register `is_admin`, register summary, approval rules GET/POST/PATCH, approval delegations POST/GET, quotation/PO approvals, finance-export audit); `services/commercial.py` (self-approval guards, register scoping) | Global register scope for system_admin; summary/KPIs + all register filters; rules/delegations APIs exist; self-approval guards enforced; finance export records `commercial_finance_export` audit. | Rules/delegations UI/gating policy; commercial audit view decision |
| Web dashboard | `dashboard/app/(app)/commercial/page.tsx` (filters q/status/po_status/centre/engineer/from/to/min/max/cursor, chips, KPI cards, detail links); `commercial/quotations/[id]/page.tsx` (summary, actions, approval chains, PO panel/edit/approve/PDF, delivery history, releases); `commercial/approvals/page.tsx` (inbox); `commercial/finance-export/page.tsx` (preview/download/outbox); `components/CommercialNav.tsx`; `lib/audit.ts:54,109-110` (maps `commercial_finance_export` to finance-export link on generic `/audit`) | Full register filters/KPIs and quotation workspace UI live; approval chain/decision history rendered on detail; rules/delegations admin screens absent; finance-export audit link exists only in generic `/audit` mapping. | Rules/delegations admin UI; direct finance-export audit visibility; browser tests |
| Mobile | — | Not affected: dashboard commercial console; Android unaffected. | None |
| Tests / contracts / docs | Dashboard `CommercialRegisterPage.test.ts` (9), `CommercialDetailPage.test.ts` (7), `CommercialFinanceExportPage.test.ts` (4), `CommercialApprovalInboxPage.test.ts` (3), `CommercialWorkspaceForms.test.ts`, `lib/commercial-register.test.ts` (9), `commercial-actions` (3), `commercial-release` (3), `finance-export` (9), `audit` (6); backend `test_approval_inbox.py`, `test_g12_commercial.py`, `test_g12_commercial_p1.py` | Targeted this session: dashboard **9 files, 53 passed**; backend **10 passed**. Full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Tests for undecided rules/delegations/audit views blocked; browser/e2e unavailable |

## Step 3. Options

1. **Accept live global workspace/filters/KPIs/chains/self-approval block as PARTLY; keep rules/delegations admin and direct finance-export audit visibility under `d-mda-133`/`MDA-118`/`d-rm-047` (chosen).** No code change.
2. **Build rules/delegations admin UI now.** Requires DEC-01 role model/approval configuration policy, edit permissions (system_admin vs master_data_admin?), validation/audit, whether delegations are created by admin/manager, and tests; MDA-118 parked awaiting PO/security decision. Rejected without decision.
3. **Add direct finance-export audit link/filtered view on commercial pages now.** Requires deciding whether generic `/audit` link suffices, which roles may view export history (finance role vs APPROVER_ROLES), and whether to filter by entity/actor/window; tied to `d-rm-047` role/scope policy. Rejected without decision.
4. **Add quote creation UI now.** Existing workspace covers detail lifecycle/PO/release; quote creation endpoint contract may exist but creation surface is not part of tracker remaining note and would need scope/workflow decision; not required for this task.

## Step 4. Recommend

- [x] Option 1 chosen: system_admin global scope, full filters/KPIs, detail workspace/chains and self-approval guards verified; remaining admin/audit surfaces await role/product decisions.
- [x] Buildable now: none remaining without role/scope decisions.
- [x] Human decision needed: `d-mda-133` / parked `MDA-118` / `d-rm-047` — approval rules/delegations admin UI scope and role policy (DEC-01), and whether commercial pages need a direct finance-export audit link/view or generic `/audit` suffices; decider/date required.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-133 verdict, current commercial pages/components/lib/audit mapping/backend routes and tests.
- Failure mode 1: system_admin loses global scope or row links dead-end — register backend admin scope and dashboard APPROVER_ROLES/ticket link role verified; tests cover register/KPI; handled.
- Failure mode 2: self-approval guard weakened — backend tests (approval inbox + commercial) pass; no backend change; handled.
- Failure mode 3: claiming rules/delegations admin or commercial audit UI delivered — explicitly PARTIAL/DECISION; code grep confirms no such pages/callers; handled.
- Permissions/scope/PII unchanged (no code change; APPROVER_ROLES page gates/backends unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/commercial`, `/commercial/approvals`, `/commercial/finance-export`, `/commercial/quotations/[id]`, generic `/audit`; no change this task.
- Normal system_admin: global register with all filters/chips/KPIs; row opens quote detail with chains/PO/releases; self-approval attempt rejected by backend guard.
- Edge case: summary failure still renders register with fallback warning; invalid filters block fetch with reset link; unauthorized non-approver roles remain blocked.
- Unauthorized: APPROVER_ROLES gates unchanged; finance export role policy parked.
- Rollback: no code change; existing batches preserved.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialDetailPage.test.ts components/CommercialFinanceExportPage.test.ts components/CommercialApprovalInboxPage.test.ts lib/commercial-register.test.ts lib/commercial-actions.test.ts lib/commercial-release.test.ts lib/finance-export.test.ts lib/audit.test.ts` -> **9 files, 53 passed**.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_approval_inbox.py tests/test_g12_commercial.py tests/test_g12_commercial_p1.py -q` -> **10 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS for chains / DECISION rules-delegations, AC4 PARTIAL/DECISION, AC5 PASS, AC6 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px verification, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-133 CSV row: status remains `Partly fixed`, batch `Batch 123`, commit unchanged blank, append Batch 123 verification.
- Append `d-mda-133` cross-reference decision entry to decisions-needed.md linking `d-rm-047` and parked `MDA-118`.
- Append Batch 123 to remediation-progress.md; ledger row 36 -> PARTLY / Batch 123 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-133 row changed.
- Commit docs; resume task 37, MDA-148, batch 124.
