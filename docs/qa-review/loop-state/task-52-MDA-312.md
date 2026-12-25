# Task 52 — MDA-312 (workbook row 456, G01, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-312 (`Partly fixed`, Batch 73): `ROLE_LABELS` now uses human role names (Master data admin, Inventory user, Website admin, Reporting manager, System admin, Field visitor) and Sidebar tests assert captions/multi-role list; deciding whether inherited `field_visitor` should be suppressed/represented as effective-only label remains a role-identity policy decision.
- Latest `review_results.jsonl` MDA-312 overall `Confirmed`:
  - C1 role caption joined raw role labels previously module-like (`Master data`, `Inventory`) — labels now human-readable (`Master data admin`, `Inventory user`, `Website admin`).
  - C2 `field_visitor` sorted first and inherited by seeded privileged accounts, adds only notifications capability, so `Field visitor · Inventory user` remains; role identity policy conflict NTF-01.
  - C3 `Clear caption` unmet because inherited `field_visitor` and multi-role ordering still raw; human labels fixed.
  - C4 policy conflict tracked in NTF-01, referenced by MDA-312 and MDA-322 (role identity/approval inbox policy); no separate record yet.
  - C5 QA priority/TODO grouping note.
- Live: `ROLE_LABELS` human names (`access.ts`), `Sidebar` renders `session.roles.map(roleLabel).join(" · ")`; Sidebar tests assert single/multi-role captions and human names; backend registration still assigns `field_visitor` base role plus requested roles.

### Restated problem
Role display labels are now human-readable and tested, but caption policy for inherited `field_visitor` and multi-role ordering/representation is undecided (should inherited field_visitor be hidden when privileged roles exist, shown as effective operational role, or listed with explanation; tie to NTF-01/MDA-322 inbox policy). Changing role seeding/identity is a security/product decision, not guessed here.

### Acceptance criteria
1. Human-readable role labels (Master data admin, Inventory user, Website admin, Reporting manager, System admin, Field visitor) — PASS (Batch 73; Sidebar/access tests 35 passed).
2. Suppress/represent inherited `field_visitor` appropriately on privileged accounts — DECISION NEEDED (`d-mda-312`; caption still lists `Field visitor · Inventory user` for dual roles).
3. Clear caption outcome — PARTIAL: labels human-readable; inherited role/order/effective-caption policy undecided (`d-mda-312`, NTF-01).
4. Multi-role caption representation (all roles vs primary/effective role vs capabilities) — DECISION NEEDED (`d-mda-312`; shared with `d-iu-126` sidebar effective-role item and MDA-322/NTF-01).
5. Component tests for labels/captions — PASS (`Sidebar.test.ts` 2, `access.test.ts` 33 -> 2 files, 35 passed); backend seed behavior unchanged; authenticated browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: display/policy only; role assignment stored in user_roles; no schema change this task. | NTF-01/seed policy decision if inheritance changed |
| API / schemas / services | Backend identity registration/seed assigns field_visitor base + requested roles; `role_codes` ordering by role code; session roles in dashboard JWT | All seeded accounts may carry field_visitor plus operational role; ordering puts field_visitor first. | Role identity/effective role policy decision (NTF-01/MDA-322) |
| Web dashboard | `dashboard/domain/access.ts` `ROLE_LABELS` (`Master data admin`, `Inventory user`, `Website admin`, `Reporting manager`, `System admin`, `Field visitor`); `dashboard/components/Sidebar.tsx` renders roles joined by ` · `; tests `Sidebar.test.ts`, `access.test.ts` | Human labels and multi-role captions rendered/tested; inherited field_visitor still shown/list first. | Hide/reorder/effective-role caption policy; browser/e2e visual check |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `Sidebar.test.ts` (2), `access.test.ts` (33) | Targeted this session: **2 files, 35 passed**. Full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | New caption policy tests blocked on decision |

## Step 3. Options

1. **Accept human labels + tests as PARTLY; record role identity/caption policy in `d-mda-312` linking NTF-01/MDA-322 and `d-iu-126` (chosen).** No code change.
2. **Hide inherited field_visitor in captions when other roles exist now.** Requires deciding whether to suppress display only vs stop assigning base role (security/session/nav/notifications impact), behavior for pure field_visitor accounts, multi-role ordering and API/JWT claims; product/security decision needed.
3. **Show effective/primary role label only now.** Requires defining role hierarchy/precedence across 6 roles and dual-role cases; same unresolved policy (`d-iu-126`/`d-mda-312`).
4. **Stop seeding field_visitor on privileged accounts now.** Changes authentication/role assignment/seed scripts and potentially notifications/home routes; NTF-01/MDA-322 policy decision required.

## Step 4. Recommend

- [x] Option 1 chosen: human role labels delivered/tested; caption suppression/effective-role policy awaits product/security decision.
- [x] Buildable now: none remaining without role-identity/seed policy choice.
- [x] Human decision needed: `d-mda-312` / NTF-01 (MDA-322) — whether inherited field_visitor stays in sessions/captions, whether caption lists all roles vs effective/primary role, ordering/wording and tests; coordinate `d-iu-126` sidebar effective role.
- [x] Environment limitation: authenticated browser/e2e caption visual/a11y verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-312 verdict, ROLE_LABELS, Sidebar rendering, tests and decision search.
- Failure mode 1: claiming inherited field_visitor caption issue fixed — explicitly DECISION/PARTIAL; handled.
- Failure mode 2: human labels not live/tested — verified ROLE_LABELS values and Sidebar/access tests passing; handled.
- Failure mode 3: changing seed/auth behavior silently — no code change; kept policy decision; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: Sidebar caption on all authenticated dashboard pages; session roles from JWT; no change this task.
- Normal case: inventory user sees `Inventory user`; master_data_admin sees `Master data admin`; multi-role sees human labels separated by ` · `.
- Edge case: seeded dual-role account with inherited field_visitor still displays `Field visitor · Inventory user`; policy decision pending.
- Unauthorized: role gates unaffected.
- Rollback: no code change.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/Sidebar.test.ts domain/access.test.ts` -> **2 files, 35 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 DECISION, AC3 PARTIAL/DECISION, AC4 DECISION, AC5 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px caption verification, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-312 CSV row: status remains `Partly fixed`, batch `Batch 139`, commit unchanged blank, append Batch 139 verification.
- Append `d-mda-312` decision entry to decisions-needed.md linking NTF-01/MDA-322 and `d-iu-126`.
- Append Batch 139 to remediation-progress.md; ledger row 52 -> PARTLY / Batch 139 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-312 row changed.
- Commit docs; resume task 53, MDA-316, batch 140.
