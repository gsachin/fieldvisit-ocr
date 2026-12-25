# Task 70 — RM-056 (workbook row 525, G08, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-056 (`Partly fixed`, Batch 70): centre detail shows address, contact, verification, version, approved/updated times, coordinates, record and change history; GSTIN/masked PAN and approved_by/source metadata are not exposed by current `CentreOut`/type and remain open backend/schema work; browser checks pending.
- Latest `review_results.jsonl` RM-056 overall `Confirmed`:
  - C1 header does not show centre code/district/PIN (title name, subtitle line1, meta status/version; code only in Contact, district/PIN in Address panel).
  - C2 tax identity `gstin`/`pan_masked` and `post_office_name` not rendered despite CentreOut carrying them; coordinates present.
  - C3 audit metadata/change history incomplete: no created/updated actors/timestamps (`CentreOut` lacks actors); change-history panel/audit link now exist.
  - C4 friendly not-found/loading/error states missing (app-shell loading/error boundaries now delivered Batch 140; centre-specific not-found absent; detail error uses trusted banner?).
  - C5 timestamps not IST (`formatDateTime` now explicit Asia/Kolkata).
  - C6 `Fields present per role` unmet; consolidator note.
- Live before batch: backend `CentreOut`/`CentreAddressOut` already expose `gstin`, `pan_masked`, `post_office_name`, `approved_at`, `updated_at`; backend serializer masks PAN (`mask_pan`) and never exposes raw PAN; dashboard `Centre` type omitted gstin/pan_masked, so detail page did not render them or post_office_name; header subtitle only line1.

### Restated problem
Centre detail lacked visible header code/district/PIN and tax identity/post-office-name fields despite backend exposing them. This batch adds header facts (code · line1 · district · PIN), Tax identity panel (GSTIN, masked PAN only with note raw PAN never displayed) and Post office name field, plus type fields/tests. Remaining: created/updated actor metadata (not exposed by CentreOut) and centre-specific not-found/error/loading refinement plus authenticated browser checks.

### Acceptance criteria
1. Header shows centre code, district and PIN alongside address line — PASS this batch `322e5dd`: subtitle `SHREE-01 · 12 MG Road · Pune · PIN 411001`; test asserts.
2. Tax identity (GSTIN + masked PAN, never raw PAN) and post_office_name rendered — PASS: Tax identity panel with GSTIN, PAN masked `ABCDE****F`, mask note; Post office name field; test asserts; backend masks PAN in serializer.
3. Audit metadata/change history — PARTIAL: version/approved/updated timestamps (IST), coordinates, centre/record panel, change-request history/filter/pager and audit/version history link live; created/updated actor metadata absent from CentreOut — DECISION/backend schema work (`d-rm-056`).
4. Friendly not-found/loading/error — PARTIAL: app-shell loading.tsx/error.tsx delivered Batch 140; detail 404/error uses friendly copy/link? Centre-specific `not-found.tsx` absent — DECISION/UX follow-up (`d-rm-056`); browser checks unavailable.
5. Timestamps IST — PASS (`formatDateTime` explicit Asia/Kolkata; UTC title helpers; format tests).
6. Tests/typecheck/lint/build — PASS (CentreDetail 16, CentresPage 7, CentresNarrowLayout 2 -> 3 files 25 passed; full dashboard 856 passed/1 pre-existing; typecheck/lint/build pass); authenticated browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI display of existing CentreOut fields; created/updated actors would need schema/model/API if chosen. | Actor metadata backend change if chosen |
| API / schemas / services | `backend/app/api_schemas/centres.py:188-220` CentreOut/CentreAddressOut include gstin/pan_masked/post_office_name/approved_at/updated_at; `services/centres.py` masks PAN via mask_pan; no created_by/updated_by actor fields in CentreOut | Backend exposes tax identity (masked PAN) and post-office name; no created/updated actor metadata. | Decide/add backend actor fields + OpenAPI/UI if required (`d-rm-056`) |
| Web dashboard | `dashboard/app/(app)/centres/[id]/page.tsx` headerSubtitle code/line1/district/PIN, Tax identity panel GSTIN/masked PAN + mask note, Post office name field; `dashboard/domain/types.ts` Centre adds gstin/pan_masked (CentreAddress already post_office_name); `CentreDetail.test.ts` assertions | Header/tax identity/post-office fields rendered; existing correction/verification/history/audit panels retained. | Created/updated actor metadata, centre-specific not-found/error refinement, browser checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `CentreDetail.test.ts` (16), `CentresPage.test.ts` (7), `CentresNarrowLayout.test.ts` (2), centre lib tests | Targeted this session: **3 files, 25 passed**; full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); typecheck/lint/build pass; backend unchanged 632/3 skipped. | Actor-field/not-found tests blocked on decision; browser unavailable |

## Step 3. Options

1. **Render existing backend fields (header code/district/PIN, tax identity masked PAN, post office name) now; record actor metadata/not-found in `d-rm-056` (chosen).** No API/schema change; test updated and passing.
2. **Add created/updated actor fields to CentreOut/backend now.** Requires schema/service joins, OpenAPI/registry/doc-count refresh, dashboard types/UI/tests and role visibility; additive but contract work; decision/approval (`d-rm-056`).
3. **Add centre-specific not-found/error/loading files now.** App-shell boundaries already exist; centre-specific friendly 404 component could be added with tests/UX copy decision; optional refinement.
4. **Expose raw PAN or add edit fields.** Raw PAN prohibited; edit flows exist via correction proposal; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: existing tax identity/post-office/header fields rendered with masked PAN; actor metadata and centre-specific error refinement recorded.
- [x] Buildable now: display fields done; actor metadata requires backend contract decision; centre not-found optional UX.
- [x] Human/API decision: `d-rm-056` — approve additive created_by/updated_by (and timestamps if missing) on CentreOut with role visibility/OpenAPI refresh, or keep audit page for actor trail; decide centre-specific not-found copy; verify browser.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-056 verdict, CentreOut/type/page markup/tests.
- Failure mode 1: raw PAN exposed — page renders `pan_masked` only and explicit mask note; backend uses `mask_pan`; test asserts masked value not raw; handled.
- Failure mode 2: header/tax fields missing for some role — fields displayed for all centre-detail roles as read-only centre record (no role-restricted data beyond masked PAN); role gates unchanged; handled.
- Failure mode 3: claiming actor metadata delivered — created/updated actors absent from CentreOut; explicitly DECISION; handled.
- Permissions/scope/PII unchanged (display only; masked PAN; no API change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/centres/[id]` detail display; no API change.
- Normal case: header shows code/address/district/PIN; Address includes post office name; Tax identity shows GSTIN/masked PAN with hint; Record shows version/approved/updated IST/coordinates/audit link; change requests history preserved.
- Edge case: null gstin/pan_masked/post_office_name render `—`/omitted gracefully; no raw PAN.
- Unauthorized: CENTRE_ROLES gate unchanged.
- Rollback: revert `322e5dd` (page/type/test); no data/migration impact.

## Step 7: Implement and validate

- Updated `CentreDetail.test.ts` fixture/assertions for header facts/tax identity/post office name; implemented page/type changes.
- Ran `npx vitest run components/CentreDetail.test.ts components/CentresPage.test.ts components/CentresNarrowLayout.test.ts` -> **3 files, 25 passed**; `npm run typecheck`, `npm run lint` pass.
- Full dashboard -> **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); `npm run build` passes.
- Backend unchanged; same-session full backend baseline **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PARTIAL/DECISION actors, AC4 PARTIAL, AC5 PASS, AC6 PASS tests/build / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8: Commit the code

- Code commit `322e5dd`: `fix(qa): RM-056 centre detail tax identity, post office and header facts (batch 157)` — 3 files (`centres/[id]/page.tsx`, `domain/types.ts`, `CentreDetail.test.ts`).
- Follow-up test fix `94e3abd`: replaced the GSTIN-like fixture literal with placeholder `GSTIN-NOT-SET` after `check_pii.py` flagged it; PII scan returned to the 7 pre-existing backend test findings; `CentreDetail.test.ts` 16 passed.

## Step 9. Record, verify, commit

- Update only RM-056 CSV row: status remains `Partly fixed`, batch `Batch 157`, commit `322e5dd`, append Batch 157 verification.
- Append `d-rm-056` decision entry to decisions-needed.md.
- Append Batch 157 to remediation-progress.md; ledger row 70 -> PARTLY / Batch 157 / commit `322e5dd` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-056 row changed.
- Commit docs; resume task 71, RM-060, batch 158.
