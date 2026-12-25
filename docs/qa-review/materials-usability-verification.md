# G07 Materials — Usability & Accessibility Verification Record (MDA-148)

- **Review item:** MDA-148 (workbook row 292, G07, P2, `g07-validate`), "Usability not verified (static review)".
- **Source criteria:** `docs/build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md` §2.4 task-based usability protocol, §3 role & permission matrix and §8 consolidated validation/UAT matrix (UX/A11y row).
- **Recorded on:** 2026-12-24, branch `manual-qa-fix`, Batch 53.
- **Status:** **Partly fixed — automated evidence recorded; manual usability sessions pending/blocked.**

> No manual usability, real-browser, scanner-hardware, screen-reader or Android session results are fabricated or claimed here. Those rows remain **Pending** because this environment has no authenticated QA accounts/safe data, browser session for authenticated pages, scanner/screen-reader setup or Android device (see `docs/qa-review/open-items.md` — Accounts and test data).

## 1. Automated verification recorded

All commands were executed locally on 2026-12-24 from `dashboard/` unless noted. Results below are automated jsdom/Node evidence only; they do not replace a manual task-based usability or assistive-technology session.

| Check | Persona / requirement | Automated evidence | Result |
|---|---|---|---|
| Read-only commercial pricing for `inventory_user` | User understands sale price/GST are visible while commercial edits are locked; cost is hidden. | `components/MaterialForm.test.ts` — "shows inventory users read-only commercial pricing without cost fields"; `components/MaterialsPages.test.ts` — "shows inventory users sale price/GST without cost and the opening-stock action"; `lib/material-form.test.ts` — "omits commercial and cost values for roles that cannot edit them". | Passed |
| `master_data_admin` completes pricing changes | Authorised role can edit chargeable, sale price, GST, HSN/SAC and cost; values reach the action payload. | `components/MaterialForm.test.ts` — "lets master-data admins edit commercial pricing fields"; `app/(app)/inventory/materials/actions.test.ts` — "lets master-data admins create with commercial, pricing and cost fields" and "lets master-data admins update commercial pricing fields". | Passed |
| Forged commercial edits rejected for stock-only role | `inventory_user` cannot submit commercial fields even if the form is tampered with. | `app/(app)/inventory/materials/actions.test.ts` — "ignores forged commercial fields submitted by inventory users". | Passed |
| `field_visitor` / `website_admin` not exposed to master-data navigation | No Materials/Inventory navigation links and no route access to list/create/detail/edit. | `domain/access.test.ts` — "hides Materials navigation and routes from field_visitor and website_admin"; `components/NavLinks.test.ts` — "omits groups the role cannot open"; `infrastructure/dashboard-guards.test.ts` — page/action role-gate checks for Materials pages/actions. | Passed |
| Error/status announcements and focus | Validation errors use `role="alert"`/`aria-invalid`/`aria-describedby` and focus moves to the first invalid field; success panel uses `role="status"`. | `components/MaterialForm.test.ts` — "keeps typed values, shows inline errors and links the duplicate material"; "validates pricing locally before submitting and focuses the invalid price"; `components/MaterialsPages.test.ts` — "offers role-aware next steps with the created id and keeps chargeable help". | Passed |
| Keyboard/scanner/search discoverability | Materials search is auto-focused with code/name/part-number/barcode copy, `aria-describedby` keyboard-wedge hint, labelled category select and named stock/status chip groups. | `components/MaterialsPages.test.ts` — "explains searchable fields and keyboard-wedge scanning and exposes category/status filters"; `lib/materials-list.test.ts` — category/status/URL preservation tests. | Passed |
| Role-gated stock action | `inventory_user` sees Record opening stock; `master_data_admin` does not and gets the allowed Adjust stock fallback. | `components/MaterialsPages.test.ts` — "shows inventory users sale price/GST without cost and the opening-stock action"; "shows master-data admins cost and valuation without opening-stock action". | Passed |
| Regression suites | Whole dashboard suite. | `npm run test` — **741 passed, 1 failed** (pre-existing unrelated `app/(app)/admin/models/actions.test.ts` "updates one model and returns <Name> updated."); `npm run typecheck`, `npm run lint`, `npm run build` passed. | Targeted persona suite 133 passed; full suite has one pre-existing unrelated failure |

## 2. Manual usability protocol (pending — not executed)

Derived from the Materials workflow spec §2.4 and §8. Do not mark any row passed without recording observer, date, device, task time, interaction count, outcome, confidence/SUS and evidence link.

### Participants and devices

- 5 participants per primary persona group: Stores controller (`inventory_user`), Inventory manager (`inventory_user`/`system_admin`), Master data admin (`master_data_admin`); field engineer for barcode lookup.
- Devices/input: tablet (landscape 10–11") with Bluetooth keyboard-wedge scanner where applicable; desktop 1366px+; viewport checks at 390px, 768px and 1440px.
- Pass thresholds (§2.4): >=4/5 complete each primary task without moderator help; zero critical errors (wrong movement type, wrong location, self-approval, price leak to unauthorised role); median time/clicks within budgets; post-task confidence >=4/5; System Usability Scale >=80.

### Pending execution matrix

| Persona / role | Task and acceptance check | Budget / expected result | Device / viewport | Result (2026-12-24) |
|---|---|---|---|---|
| Stores controller (`inventory_user`) | Create a material with price/GST/chargeable/cost/min level/default location. | <=120s, <=12 interactions; saved with next-step panel. | Tablet + scanner, desktop 1366px, 390/768/1440px | **Pending** — requires authenticated QA account and safe data |
| Stores controller (`inventory_user`) | Record opening stock from Inventory using scanner or search. | <=90s, <=8 interactions after first use; scanner-first focus/Enter works. | Tablet + scanner; 390/768/1440px | **Pending** — requires authenticated account, scanner hardware and safe data |
| Inventory manager (`inventory_user`/`system_admin`) | Find and approve a pending movement with stock-impact review. | <=60s, <=6 interactions; negligible critical errors. | Desktop keyboard, tablet; 390/768/1440px | **Pending** — requires authenticated accounts and representative pending data |
| Inventory manager (`system_admin`) | Override negative stock with reason. | <=90s, <=8 interactions including confirmation; blocked state explained. | Desktop, tablet | **Pending** — requires authenticated accounts and controlled data |
| `inventory_user` vs `master_data_admin` | Edit material price as authorised role; `inventory_user` sees read-only price and explanation of why. | `master_data_admin` <=45s, <=6 interactions; `inventory_user` understands locked pricing and cannot edit it. | Desktop, 390/768/1440px | **Pending** — requires two authenticated role sessions |
| `inventory_user` | Transfer stock between two locations (dispatch + receive). | <=120s, <=10 interactions; no wrong-location error. | Tablet, desktop | **Pending** — requires authenticated accounts and two active locations |
| Field engineer | Barcode lookup in field workflow. | Finds the correct active part without price/cost leak. | Android field app; device | **Pending** — requires field-app runtime/device and safe account |
| `field_visitor` / `website_admin` | Confirm inaccessible master-data navigation is not presented. | Materials/Inventory navigation hidden; direct URL reaches no-access, not master data. | Authenticated browser at 390/768/1440px; Android field navigation | **Pending** — requires each role's authenticated session; static helper/guard checks passed |
| Accessibility — keyboard | Keyboard-only run of stock entry and decision tasks (tab order, visible focus, Enter/Escape dialogs). | No keyboard traps; all actions reachable without pointer. | Desktop/tablet browser | **Pending** — requires authenticated browser session |
| Accessibility — axe | Axe scan of changed Materials screens (list, create, edit, detail, location/stock forms). | Zero serious/critical violations (login-only axe test exists in `tests/e2e/login-a11y.spec.ts`). | Browser; 390/768/1440px | **Pending** — requires authenticated pages/browser run |
| Accessibility — screen reader | Success/error banners announced; locked pricing and field errors understandable. | Announcements match visible copy; no unlabelled controls. | NVDA/JAWS/VoiceOver browser setup | **Pending** — requires screen reader and authenticated browser |
| Overflow / touch targets | 390/768/1440px layout, mobile shell scrollWidth and 44px touch targets on Materials screens. | No horizontal overflow; controls usable at each width. | Real browser at 390, 768, 1440px | **Pending** — requires authenticated browser measurement |

### Blockers to completing manual verification

1. **Accounts / safe data:** No authenticated `inventory_user`, `master_data_admin`, `system_admin`, `field_visitor` or `website_admin` QA sessions or representative/sanitised Materials dataset were supplied; `docs/qa-review/open-items.md` records this dependency.
2. **Browser automation scope:** Playwright E2E currently covers only unauthenticated `/login` accessibility (`dashboard/tests/e2e/login-a11y.spec.ts`); no authenticated Materials fixtures exist.
3. **Devices/AT:** No keyboard-wedge scanner, screen reader or Android field device/runtime is available in this environment.

### Completion steps (when accounts/data are available)

1. Seed/obtain safe non-production Materials data and one QA account per role.
2. Run each pending matrix row at 390/768/1440px (and tablet/Android where listed), recording observer, date, task time, interactions, errors, confidence/SUS and evidence paths.
3. Run axe on each Materials screen and the keyboard/screen-reader passes; file defects for failures and link their IDs.
4. Update this record from **Pending** only with real recorded evidence, then update `docs/qa-review/remediation-status.csv` for MDA-148 from `Partly fixed` to `Fixed`.

## 3. Re-verification - Batch 124 (2026-12-25)

Automated persona/accessibility regression evidence re-run on branch `manual-qa-fix` (HEAD after Batch 123 docs; no production code change):

- `npx vitest run components/MaterialForm.test.ts components/MaterialsPages.test.ts domain/access.test.ts components/NavLinks.test.ts infrastructure/dashboard-guards.test.ts` -> **5 files, 124 passed**.
- `npx vitest run "app/(app)/inventory/materials/actions.test.ts" lib/material-form.test.ts lib/materials-list.test.ts` -> **3 files, 26 passed**.
- Combined targeted persona/accessibility coverage: **8 files, 150 passed**.
- Full dashboard at same session: **853 passed, 1 failed** (pre-existing unrelated `app/(app)/admin/models/actions.test.ts` only).

Manual usability, scanner, screen-reader, axe-on-authenticated-pages, Android field and real-browser 390/768/1440px rows in section 2 remain **Pending** - no authenticated QA accounts/safe data, browser session, scanner/AT or Android device were supplied. No manual result is claimed. Outcome remains `Partly fixed` (MDA-148 Batch 124).


## 4. Re-verification - Batch 161 (2026-12-25)

Authenticated Playwright E2E was added/verified in `dashboard/tests/e2e/qa-inventory.spec.ts` against the rebuilt local Docker dev stack; **40/40 E2E tests passed** (`npm run test:e2e`, Chromium, ~2.7m), plus `npm run typecheck` and `npm run lint` pass. Real-browser evidence relevant to MDA-148:

- `inventory_user` sees sale price/GST read-only with no cost/valuation; `master_data_admin` sees cost/valuation and can edit commercial pricing.
- `field_visitor` and `website_admin` have no Inventory/Materials nav links and are denied routes; role matrix checked across all 6 roles.
- Materials list/detail/edit fit 390/768/1440px with no horizontal overflow and zero serious axe violations.
- Receipts role rendering/keyboard (system_admin cost field + Enter focus progression), transfer wizard sticky layout and inventory stock metric definitions were also browser-checked in the same run.

Section 2 manual rows remain **Pending** - no manual task-based usability session, scanner hardware, screen reader, Android field device or PostgreSQL runtime was run, and no manual result is claimed. Tracked status remains `Partly fixed` (MDA-148 Batch 161).
