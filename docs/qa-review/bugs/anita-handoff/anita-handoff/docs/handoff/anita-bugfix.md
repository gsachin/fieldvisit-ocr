# Anita Operations: bug analysis and HLD/LLD

Prepared by Claude, 27 December 2026 · Code read: `gsachin/fieldvisit-ocr`, branch `manual-qa-fix`, commit `67879bf`

## 1. Summary

The two bug sheets hold 19 rows (6 Android, 13 Dashboard), which fall into 7 groups. The most urgent is G1: quotations cannot be issued because no seller GST state is configured. Findings come from reading the code; no bug was reproduced. Whoever implements this follows the Handoff prompt and Work orders tabs.

| Group | Impacted area | Bugs | Root cause status | DB | API | Dashboard | Android |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G1 | Quotation issue blocked (GST) | AND-04, AND-05, AND-06, WEB-06 | Found in code; environment to be checked | Yes | Yes | Yes | Yes |
| G2 | Quotation content and lifecycle | AND-03, WEB-03 | Found: features missing | Yes | Yes | Yes | Yes |
| G3 | Centre submission view and resubmit | AND-01, AND-02 | Found: screens missing | No | Yes | No | Yes |
| G4 | Centre master data | WEB-01, WEB-04 | Found | Yes | Yes | Yes | Yes |
| G5 | Menu and access | WEB-07, WEB-09 to WEB-13 | Not found; needs reproduction | Yes | Yes | Yes | No |
| G6 | Notification count | WEB-05 | Likely, not confirmed | No | No | Yes | No |
| G7 | Grids and layout | WEB-02, WEB-08 | Sorting missing; layout unconfirmed | Indexes | Yes | Yes | No |

**Recommended order:** G1, G3, G4, G5 and G6, G2, G7. G2 depends on the decisions in section 7.

## 2. Consolidated bug register

All rows are priority 1 except WEB-02 (priority 2). IDs are assigned here, in sheet order.

| ID | Screen / user | Rewritten bug | Expected result | Group |
| --- | --- | --- | --- | --- |
| AND-01 | Centre capture / Local Admin | A submitted centre cannot be viewed | Read-only view of submitted data, on all submit functions | G3 |
| AND-02 | Centre capture / Local Admin | A returned centre cannot be edited | Edit and resubmit the returned request | G3 |
| AND-03 | New quotation / Field visitor | Services cannot be added | Searchable service picker fed by a Service Master | G2 |
| AND-04 | New quotation / Field visitor | Issue fails: seller GST state not configured | Quotation issues | G1 |
| AND-05 | Configuration / Local Admin | No GST state setting | GST state can be set, shown by name | G1 |
| AND-06 | Block / Local Admin | Quotation cannot be submitted | Submission works | G1 |
| WEB-01 | Change request / Local Admin | Both “Post Office” and “Post Office Name” appear | One “Post Office” field, filled from the PIN entered on mobile | G4 |
| WEB-02 | All grids (raised on Notifications) | No column sorting; headers not in capitals | Ascending/descending on every column; uppercase headers | G7 |
| WEB-03 | Commercial register / Field Visitor manager | Quotation stays in Draft, is not generated | Totals incl. GST and contingency, commercial approval, acceptance, material release, stock update | G2 |
| WEB-04 | Change request / Local Admin | Centre Code is blank | Code generated automatically | G4 |
| WEB-05 | Notifications / Reporting Manager | Menu shows 2, screen shows none | Counts agree | G6 |
| WEB-06 | Commercial register / Reporting Manager | Issue fails with GST state error (ref. 18a497f9-da51-4943-870c-d33e1fb41ce0) | Quotation issues | G1 |
| WEB-07 | Inventory menu / Local Admin | Opens “No access” | Menus shown per role, configurable by admin | G5 |
| WEB-08 | Centre directory / Reporting Manager | Fields stack vertically | Horizontal layout that fits the page | G7 |
| WEB-09 | Materials / Master Data Admin | Opens “No access” | As WEB-07 | G5 |
| WEB-10 | Supplier receipts / Master Data Admin | Opens “No access” | As WEB-07 | G5 |
| WEB-11 | Stock transfers / Master Data Admin | Opens “No access” | As WEB-07 | G5 |
| WEB-12 | Cycle count / Master Data Admin | Opens “No access” | As WEB-07 | G5 |
| WEB-13 | Stock holds / Master Data Admin | Opens “No access” | As WEB-07 | G5 |

## 3. Group analysis

UI changes below follow the existing Anita components and styling. I took the UI/UX role myself; a human designer has not reviewed them.

### G1. Quotation issue blocked by GST configuration

**Bugs:** AND-04, AND-05, AND-06, WEB-06.

**Root cause**

- `issue_quotation` (`backend/app/services/commercial.py`) raises `COMMERCIAL_SELLER_NOT_CONFIGURED` when neither `COMPANY_STATE_CODE` nor `COMPANY_GSTIN` gives a state.
- Both are blank in `backend/.env.example`. The `environment:` block of `deploy/local/docker-compose.dev.yml` does not pass them to the container, so adding them to the compose `.env` alone would not help.
- There is no screen to set them: admin configuration is read-only and environment-backed.
- Drafts created without a seller state get taxable-only totals, with no GST and no warning.

**Fix**

1. Immediate: pass both variables through compose and Helm and set finance-supplied values. Do not guess the state; code 27 is Maharashtra.
2. Permanent: add a company tax profile edited under Administration → Configuration, with the environment as fallback.
3. Recalculate GST on existing drafts, and show “GST not calculated” when it cannot be computed.

**UI (Configuration, system admin)**

```
Company tax profile
Legal name   [______________________________]
GSTIN        [_______________]
GST state    [ 27 – Maharashtra           v ]
Address      [______________________________]
                              [ Save tax profile ]
```

A GSTIN whose first two digits differ from the chosen state is rejected inline. On Android, the Issue error reads “The office has not set the company GST state. Ask your administrator.”

**Accept when:** an intra-state quotation shows CGST and SGST, an inter-state one shows IGST, and both issue from Android and the web.

### G2. Quotation content and lifecycle

**Bugs:** AND-03, WEB-03.

**Root cause**

- There is no billable Service Master. `service_types` holds ticket purposes (AMC, Breakdown and so on) with no charge, SAC or GST rate.
- Android “Add service line” adds a free-text line.
- The Android form opens with a blank service line. After a material is picked, that empty line still fails validation until removed, which blocks saving.
- The dashboard has no quotation create or edit action; only mobile creates them.
- There is no contingency field and no Accounts or Inventory step. If no approval rule matches, a draft goes straight to Issued.
- Parts release records a `PartsRelease` but writes no inventory transaction, so stock falls only when a later movement is recorded.

**Fix**

1. Add a Service Master with admin screen and search API; Android picks service and quantity, and the server prices it.
2. Start the Android form with no lines.
3. Add web quotation preparation with contingency.
4. Make commercial approval mandatory, then inventory verification, then issue for acceptance.
5. On physical issue of material, deduct stock once, in the same database transaction as the release.

**Target lifecycle**

| Stored status | Label shown | Action that moves it on | Who |
| --- | --- | --- | --- |
| `draft` | Draft | Submit for approval | Preparer |
| `pending_approval` | Pending commercial approval | Approve, or return with reason | Accounts |
| `commercial_approved` | Commercial approved | Verify stock, or return | Inventory |
| `inventory_verified` | Inventory verified | Issue to customer | Preparer |
| `issued` | Pending acceptance | Accept or reject whole quotation | Field visitor or Centre Owner |
| `accepted` | Accepted | Release material | Inventory |

A rejection after issue should keep the quotation number and open a new revision. Today only issued or expired quotations can be amended, numbers are unique, and each issue allocates a new one, so this needs a schema change. The existing `expired` status stays.

**UI (Android, new quotation)**

```
New quotation
[ Search services or materials        ]
  Service   SRV-012  Tube calibration
  Material  MAT-003  Cooling fan

Tube calibration           Qty [-] 1 [+]   Remove
Cooling fan                Qty [-] 2 [+]   Remove

[ Save draft ]
```

**UI (web, quotation detail)**

```
QT draft · Centre name        [Draft]
Draft > Commercial > Inventory > Acceptance > Release
Item          Qty   Rate   GST   Amount
...
Contingency                        [ ______ ]
Taxable · CGST · SGST / IGST · Total
                      [ Submit for approval ]
```

**Accept when:** a service can be picked on Android; the web shows every transition above; releasing the same request twice deducts stock once.

### G3. Centre submission view and resubmit

**Bugs:** AND-01, AND-02.

**Root cause**

- `ProposalsScreen.kt` lists requests, but cards cannot be opened.
- `FieldApi.kt` has no call to `GET /v1/change-requests/{id}`, although the backend provides it and limits field users to their own requests.
- The backend already accepts `supersedes_request_id` to replace a returned request. Android never sends it and has no edit path.

**Fix:** add a detail screen and an “Edit and resubmit” action that pre-fills the centre form and posts with `supersedes_request_id`. Extend the Android value models to every field first, so resubmitting does not drop data. The backend needs a change too: a proposal marks its submission as proposed, and returning the request does not reset it, so reusing it for a new centre is refused (409). Allow reuse only when the request supersedes your own returned request with the same `submission_id`.

**UI (Android)**

```
My proposals > Sunrise Diagnostics      [Returned]
! Reviewer: “PIN does not match district”
Centre     name, owner, contact, phones, GSTIN
Address    lines, locality, PIN, Post Office
Services   ...          Attachments  [img] [img]
[ Edit and resubmit ]     (only when Returned)
```

Returned cards use the warning tone instead of neutral and say “Needs changes”. A replaced request shows “Resubmitted” with a link to the new one.

**Scope note:** “all screens/functions” also covers tickets, quotations, visits and material entries. Ticket and quotation detail screens exist; the others need a QA pass.

**Accept when:** every submitted request opens read-only; a returned one is resubmitted with the old one linked; pending and approved ones cannot be edited.

### G4. Centre master data

**Bugs:** WEB-01, WEB-04.

**Root cause**

- `addresses` has two columns, `post_office` and `post_office_name`, carried through extraction, API, Android and dashboard. The geocoder writes the same value into both.
- `centre_code` is optional and nothing generates it. Approval copies whatever was supplied, usually nothing.

**Fix**

1. Keep only `post_office`, holding the office name. Load a PIN directory (from India Post data). One PIN can have several offices, so offer a picker when it does.
2. Generate `centre_code` at approval when blank, as `AM-<GST state code>-<6-digit sequence>` (format to be confirmed). Backfill existing centres; never change an existing code.

**UI:** Android shows “PIN” then “Post Office” (auto-filled for one match, a dropdown for several, manual entry if the PIN is unknown). The review screen shows Centre Code as “Generated on approval”.

**Accept when:** only one Post Office label appears anywhere; every approved centre has a unique code, including under concurrent approvals.

### G5. Menu items open “No access”

**Bugs:** WEB-07, WEB-09, WEB-10, WEB-11, WEB-12, WEB-13.

**What the code says:** `dashboard/domain/access.ts` allows `inventory_user`, `master_data_admin` and `system_admin` on all six pages, for both menu and page guard. The seed script gives Local Admin `system_admin` and Master Data Admin Dev `master_data_admin`. On this branch these users should get in.

**Possible causes to check, in order**

1. The tested build is older than the branch.
2. The accounts in that environment hold different roles.
3. The sidebar still shows a previous user’s menus after switching accounts in one browser, while the session cookie belongs to the new user.

**Fix:** reproduce first, recording the required and current roles printed on the “No access” page. Force a full page load on sign-in and sign-out. Then add the requested admin-configurable menu permissions. Configuration may only narrow the roles the server already allows, so it cannot grant new powers.

**UI (Administration → Menu access)**

```
Menu item          Field  Rep.Mgr  MasterData  Inventory  SysAdmin
Inventory            –       –        [x]         [x]       [x]
Materials            –       –        [x]         [x]       [x]
...                                              [ Save access ]
```

Dashes are locked. The system admin’s access to this screen cannot be removed.

**Accept when:** for every role, each visible menu opens its page and each hidden one is refused by URL.

### G6. Notification count mismatch

**Bug:** WEB-05.

**Analysis:** the unread count and the inbox list use the same recipient and template filters, so the queries are not the obvious cause. Likely causes: the badge is fetched in the shared layout, which is not re-fetched on in-app navigation; the list call fails while the count succeeds; or the account-switch problem in G5.

**Fix:** refresh the layout when Notifications opens, after read or dismiss actions, and when the window regains focus. If the list fails, show the error with Retry, never “No notifications”.

**UI:** badge and “Unread (n)” tab show the same number; when Unread is empty but All is not, offer “View all”.

**Accept when:** badge equals the unread tab after new, read, dismiss, restore and account switch.

### G7. Grids and layout

**Bugs:** WEB-02, WEB-08.

**Analysis**

- Grids are built two ways (HTML tables and CSS grid rows) with no sortable header component. I found sort or order parameters only on centres, change requests and one masters list.
- Lists are paged by cursor, so sorting must happen on the server; sorting only the loaded page would give wrong results.
- Centre directory turns into stacked cards at 760 px width or less. A narrow window or browser zoom would explain WEB-08; at full desktop width, check for a stale stylesheet.

**Fix:** one `DataTable` component with sortable, uppercase headers; `sort` and `dir` on every list API; the directory stacks only when its own container is under 600 px.

**UI**

```
CENTRE ▲ | CODE | DISTRICT | PHONES | APPROVED | UPDATED | OPEN
```

The whole header is a keyboard-focusable button with `aria-sort`; the sort is kept in the URL. Uppercase is applied by CSS so screen readers get normal words. Action columns such as Open are not sortable.

**Accept when:** each data column sorts both ways across pages, and the directory is tabular at 1280 px and 100% zoom.

## 4. High-level design

One design per system, covering all groups.

### 4.1 Database (PostgreSQL, Alembic)

- New: `company_tax_profile`, `service_catalogue`, `pincode_directory`, `centre_code_counters`, `role_menu_access`.
- Changed: `quotations` (contingency, new statuses), `quotation_lines` (service link), `addresses` (one post office column), `centres` (backfilled codes), inventory ledger (issue posting against the existing release link).
- New role: `accounts`. Sort indexes for large lists.

### 4.2 APIs and backend (FastAPI)

- Commercial: seller profile lookup, server-side pricing, explicit approval and verification steps, material issue that posts stock.
- Masters: service catalogue and PIN lookup.
- Centres: code generation in the approval transaction; change-request detail reused; new-centre resubmission must accept the already-proposed submission.
- Platform: menu access, common `sort`/`dir` contract.

### 4.3 Dashboard (Next.js)

- New: tax profile form, service catalogue admin, quotation create/edit, inventory verification and material issue queues, menu access matrix.
- Changed: quotation detail stepper, centre pages, all grids, notification refresh, sign-in/out reload.

### 4.4 Android (Compose)

- New: proposal detail and resubmit, service picker.
- Changed: quotation form (no prices entered, no blank line), PIN and Post Office, friendly GST error, new status labels.

### 4.5 Deployment

- Pass seller variables in compose and Helm. Run migrations before the new backend; drop `post_office_name` one release later, after old app versions are gone.

## 5. Low-level design

### 5.1 Database

| Migration | Change | Group |
| --- | --- | --- |
| 0048 | `company_tax_profile(id, legal_name, gstin, state_code CHAR(2) NOT NULL, address, updated_by, updated_at)`, single row | G1 |
| 0049 | `service_catalogue(id, code UNIQUE, name, description, sac_code, gst_rate_bp, standard_charge_paise, active, timestamps)` | G2 |
| 0050 | `quotations.contingency_paise INTEGER DEFAULT 0`; status is free text up to 20 characters, so no constraint change; `quotation_lines.service_id` FK; inventory transaction `parts_release_id` already exists on inventory transactions (posting rule to be designed); role `accounts` | G2 |
| 0051 | `pincode_directory(pin CHAR(6), office_name, office_type, district, state)`, index on `pin`; set `post_office = COALESCE(NULLIF(post_office_name,''), post_office)` | G4 |
| 0052 | `centre_code_counters(state_code PK, last_sequence)`; backfill blank codes; unique index on `lower(centre_code)` after a duplicate check | G4 |
| 0053 | `role_menu_access(role_code, menu_key, visible, updated_by)`, PK `(role_code, menu_key)` | G5 |
| 0054 | Indexes on `(sort column, id)` for large lists | G7 |

Numbers follow the current head, `0047`.

### 5.2 APIs and backend

| Endpoint | Behaviour | Roles |
| --- | --- | --- |
| `GET, PUT /v1/admin/tax-profile` (new) | Validate GSTIN against state; audit | system admin |
| `GET /v1/service-catalogue?q=` (new) | Active services, max 20; charge hidden from field users | signed in |
| `POST, PATCH /v1/service-catalogue` (new) | Maintain services | master data, system admin |
| `POST, PATCH /v1/quotations` | Line accepts `service_id` or `material_id` plus `quantity`; server fills rate, SAC/HSN, GST. `contingency_paise` for web roles only | existing, narrowed per field |
| `POST /v1/quotations/{id}/issue` | Draft → `pending_approval` always | preparer |
| `POST /v1/approval-decisions/{id}/decision` | Approval → `commercial_approved`, no auto-issue; return needs a reason | accounts |
| `POST /v1/quotations/{id}/verify-stock` (new) | Point-in-time check, no reservation → `inventory_verified` | inventory |
| `POST /v1/quotations/{id}/send-for-acceptance` (new) | Allocate number → `issued` | preparer |
| `POST /v1/releases` | Lock stock, check, write release and negative ledger entry, idempotency key | inventory |
| `GET /v1/pincodes/{pin}` (new) | Offices, district, state; 404 allows manual entry | signed in |
| `POST /v1/change-requests/{id}/decision` | On approval of a new centre, allocate code under row lock | approvers |
| `GET, PUT /v1/admin/menu-access` (new), `GET /v1/me/navigation` (new) | Stored visibility intersected with code role limits | system admin / signed in |
| All list `GET`s | `sort` (allow-list), `dir=asc,desc`; cursor encodes sort value and id; nulls last | unchanged |

Key rules:

- Seller state: tax profile first, then environment, else the existing 409 error.
- A later “used” movement that references an issued release must record consumption without deducting again. Test this before shipping.
- Existing issued and accepted quotations keep their status and stored totals.
- Update the OpenAPI contracts and route authorisation matrix with each change.

### 5.3 Dashboard

| Route or file | Change | Group |
| --- | --- | --- |
| `admin/config` | Tax profile form | G1 |
| `commercial/quotations/[id]/actions.ts` | Map new statuses and errors | G1, G2 |
| `commercial/quotations/new`, `[id]/edit` (new) | Preparation with pickers and contingency | G2 |
| `commercial/quotations/[id]` | Stepper, role-based actions | G2 |
| `admin/services`, `inventory/issues` (new) | Catalogue admin; verify and issue queue | G2 |
| `centres/[id]`, `submissions/[id]`, `queue/[id]`, `lib/centre-correction.ts` | Remove Post office name; show Centre Code | G4 |
| `domain/access.ts`, `(app)/layout.tsx`, `admin/menu-access` (new) | Effective navigation from API | G5 |
| Sign-in and sign-out flow | Full reload | G5, G6 |
| `notifications/actions.ts`, page | `revalidatePath` with layout scope; refresh on focus; error state | G6 |
| `components/ui/DataTable.tsx` (new), all list pages, `globals.css` | Sorting, uppercase headers, container query | G7 |

### 5.4 Android

| File | Change | Group |
| --- | --- | --- |
| `FieldApi.kt`, `FieldRepository.kt` | Change-request detail, service search, PIN lookup, `supersedes_request_id` | G2, G3, G4 |
| `FieldModels.kt` | Complete proposal value fields | G3 |
| `ui/proposals/ProposalDetailScreen.kt` (new), `ProposalsScreen.kt`, `MainActivity.kt` | Route `proposal/{id}`, clickable cards, resubmit | G3 |
| `CentreForm.kt`, `CentreDraftViewModel.kt` | Pre-fill from a returned request; single Post Office with picker | G3, G4 |
| `CommercialForms.kt`, `QuotationFormScreen.kt` | Empty initial list, require one line, service picker, no price inputs | G2 |
| `QuotationsScreens.kt` | New status labels, clearer GST error | G1, G2 |

If offline drafts store either post office field, migrate the local database too.

## 6. Test and delivery plan

| Release | Content | Key checks |
| --- | --- | --- |
| R1 hotfix | G1 configuration, Android blank line | Issue works on Android and web |
| R2 | G3, G4, G5 reproduction and fix, G6 | Resubmit flow; migration dry run on a data copy; role-by-menu matrix |
| R3 | G2 | Full lifecycle, permissions, single stock deduction |
| R4 | G7, menu configuration | Sorting across pages; desktop, tablet and zoom layouts |

Add backend pytest, dashboard vitest/Playwright and Android unit tests with each group.

## 7. Requirement conflicts and gaps

### 7.1 Decisions needed before G2

| # | Conflict | Proposed answer |
| --- | --- | --- |
| 1 | Ticket spec bars prices and quotation creation on mobile (FR-MOB-046, 073; BR-10, 11), but the bugs ask for New quotation there | Mobile selects items and quantity only; the server prices; web prepares and issues |
| 2 | Service quantity: FR-MOB-051 requires it; BR-07 and TC-009 forbid it | Keep quantity, as the current data model has it |
| 3 | WEB-03 has one commercial approval; the spec adds inventory verification (BR-13) | Follow the spec |
| 4 | Acceptance by Centre Owner, Field Visit User, or either | Field visitor records it first; Centre Owner login later |
| 5 | Four material requirement types (FR-MOB-038) against three (BR-05) | Four, including Repair |
| 6 | Is GST charged on contingency? | Finance to decide |
| 7 | The role table lists “Reporting Manager” three times with different duties | Confirm who prepares quotations |

### 7.2 Requirements not covered by these bugs

These are new work and are not designed here. The list rests on keyword searches and the files read, not a full audit.

- **Business Development module:** no lead entity, lead ID, lifecycle, catalogue mapping, follow-ups, lead notifications, dashboard or reports were found. It needs its own HLD/LLD.
- **Ticketing:** a ticket holds one `service_type_id`, while the spec requires multiple services mapped to materials. Material requirement types, Centre Owner access and nearest-five centre search were not found.
- **Purpose list:** FR-MOB-032 hides Business Development from ticket Service Purpose, while the BD spec selects it as a Service Type. Keep the two dropdowns separate.

# Handoff prompt

Give the agent one task per session, using the prompt below. A less capable agent does better with a small job and a hard stop than with the whole backlog.

## Before the first session (you)

1. Export all tabs of this doc as Markdown and commit it to the repo as `docs/handoff/anita-bugfix.md`. The agent may not be able to open this page.
2. Fill in the Answer column of the decisions table in Work orders. Tasks that need a blank answer stay blocked.
3. Run the agent on a new branch cut from `manual-qa-fix`, with no production credentials or data.
4. Set `TASK_ID` in the prompt. Start with T0, then T1.

## Prompt to paste

```
You are fixing bugs in the repository gsachin/fieldvisit-ocr (Anita Medical field-service
platform: FastAPI backend, Next.js 15 dashboard, Kotlin/Compose Android app).

TASK_ID = <T0 ... T15>
Specification = docs/handoff/anita-bugfix.md
Base branch = manual-qa-fix (analysed at commit 67879bf)

Do ONLY the task named by TASK_ID. Do not start, prepare or "quickly fix" any other task.

BEFORE YOU EDIT
1. Read CLAUDE.md, then in the specification: "Rules", "Verified facts", "Baseline",
   "Decisions", your work order, and the matching group in the design tab.
2. Check the task is not BLOCKED. If it needs a decision whose Answer is blank: STOP.
3. Run `git status` and `git log -1`. Report the commit. If it is not 67879bf, check
   every file and function named in your work order still exists before relying on it.
4. Open every file you will change and read the functions involved. Search for all
   callers of anything whose signature you change.
5. Write a plan: files to change, what changes in each, tests to add. Then implement.

WHILE YOU WORK
- Never invent an endpoint, field, table, file, library, role or status. Confirm each
  one by searching the code. If the specification and the code disagree, STOP and
  report both, quoting file and line.
- Make the smallest change that meets every acceptance check. No refactoring, renaming,
  reformatting or dependency upgrades outside the task.
- Follow the patterns already in the neighbouring code (errors, audit records, role
  checks, tests, UI components). Do not introduce a second way of doing something.
- Enforce permissions on the server. Hiding a button is not access control.
- Money is integer paise. Never use floating point for money or tax.
- Never edit an existing Alembic migration. Add a new one after the current head and
  make upgrade and downgrade both work.
- Never make a test pass by deleting, skipping, loosening or rewriting its assertions.
  If an old test now contradicts the specification, STOP and report it.
- Never invent business data: GSTIN, state code, prices, tax rates, SAC codes, PIN or
  post office data. Never commit secrets or personal data.

STOP AND ASK when: a decision is missing; a step fails twice for the same reason; you
would need to delete or rewrite data; the change grows beyond the files in the work
order by more than three; you cannot run a required check.

FINISH
1. Add the tests listed in the work order and run every command in "Baseline" for each
   part you touched. Compare with the baseline numbers.
2. Read your own `git diff` line by line and remove anything unrelated.
3. Reply with exactly these headings:
   TASK and COMMIT
   FILES CHANGED (one line of reason each)
   ACCEPTANCE CHECKS (each one: PASS / FAIL / NOT RUN, with the command or test name)
   TEST OUTPUT (the real summary lines, pasted)
   NOT DONE / ASSUMPTIONS / RISKS
   QUESTIONS
Write NOT RUN when you did not run something. An honest partial result is acceptable;
a claimed result you did not observe is not.
```

## Reviewing what comes back (you)

- [ ] The diff touches only files the task explains.
- [ ] No test was removed, skipped or weakened: search the diff for `skip`, `xfail`, `@Ignore` and deleted `assert` or `expect` lines.
- [ ] You ran the tests yourself and the counts match the report.
- [ ] Every new endpoint checks roles on the server and has a test for a refused user.
- [ ] Each migration upgrades and downgrades on a copy of real-shaped data.
- [ ] Android was built and tried on a device or emulator. The analysis never ran it.
- [ ] For T3 and T13 to T15, a person with finance or inventory knowledge reviewed the result.

# Work orders

Sixteen tasks, one per agent session. T0 to T7 and T9 to T12 can start now; the rest wait for a decision or a file. Where a work order and the design tab differ, the work order wins.

## Rules

1. Code beats this document. If a named file or behaviour is not there, stop and report.
2. Android screens live under `android/app/src/main/java/com/anitamedical/fieldvisit/`. Do not edit similarly named code under `android/core` or `android/feature` without evidence that the screen uses it.
3. Migration numbers in the design tab are only examples. Use the next number after the current head (`0047` at analysis).
4. A changed or new API also needs its entry in the OpenAPI contracts and the route authorisation matrix, in the same change.
5. One task, one branch, one pull request.

## Verified facts

Checked in the code at `67879bf`. Do not assume otherwise without re-reading.

| Fact | Where |
| --- | --- |
| `quotations.status` is a 20-character string with no database check; values in use include draft, pending\_approval, issued, accepted, rejected, expired | `db/models/commercial.py` |
| Quotation numbers are unique; only issued or expired quotations can be amended | `services/commercial.py`, `amend_quotation` |
| `_seller_state_code` takes only `settings` and has several callers | `services/commercial.py` |
| Inventory transactions already have `parts_release_id`; used and replaced movements are summed against a release | `services/inventory.py` |
| Creating a parts release writes no inventory transaction | `services/commercial.py` |
| A new-centre proposal requires a submission in extracted or corrected status, then marks it proposed; returning the request does not reset it | `services/centres.py`, `create_proposal` |
| Update requests are sent to `POST /v1/centres/{centre_id}/change-requests` and already accept `supersedes_request_id` | `api/v1/centres.py`, `tests/test_g09_queue.py` |
| Centres already accept `sort` = newest, oldest, name\_asc, name\_desc, updated | `services/centres.py`, `CENTRE_SORTS` |
| Helm gives the backend its environment through `backend-configmap.yaml` and a secret | `deploy/helm/anita-platform/templates` |

## Baseline

Results on the unchanged branch. A task must not make any of these worse.

| Part | Commands | Result at analysis |
| --- | --- | --- |
| Backend (Python 3.12) | `cd backend`; `pip install -r requirements.txt -r requirements-dev.txt`; `pytest -q` | 632 passed, 3 skipped, 0 failed. Takes over 5 minutes; run test files in groups if your shell times out |
| Dashboard (Node 22) | `cd dashboard`; `npm ci`; `npm run typecheck`; `npm run lint`; `npm run test` | Typecheck and lint pass; 855 tests pass, 2 fail |
| Contracts (repo root) | `python scripts/check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `check_contract_parity.py` | All pass |
| Architecture | `python scripts/check_architecture_boundaries.py --strict-modules` | Fails with 2 existing violations |
| Android | `cd android`; `./gradlew testDebugUnitTest assembleDebug` | Not run (no Android SDK). Run it before editing to get your own baseline |
| Playwright | `cd dashboard`; `npm run test:e2e` | Not run |

**Existing failures, not yours to fix:** `components/EquipmentReviewPage.test.ts` (oldest-first queue), `app/(app)/admin/models/actions.test.ts` (updates one model), and boundary violations from `app/(app)/centres/[id]/actions.test.ts` and `components/LocationCreateForm.tsx`.

## Decisions

Only a person fills the Answer column. A dash means unanswered, and the agent must not treat the proposal as approved.

| ID | Question | Proposal | Answer | Blocks |
| --- | --- | --- | --- | --- |
| D1 | May field users create quotations on mobile? | Items and quantity only; server prices | Yes — mobile draft/request only: materials/services + quantity, server prices; no mobile totals, contingency or issue; web prepares and issues | T13, T14 |
| D2 | Do services carry a quantity? | Yes | Yes — quantity is required for service and material lines; default service quantity 1, allow positive values within existing bounds | T13 |
| D3 | Add inventory verification after commercial approval? | Yes | Yes — mandatory `inventory_user` verification after Accounts approval and before issue; point-in-time availability check for material lines, return requires reason, no stock reservation/deduction | T14 |
| D4 | Who accepts a quotation? | Field visitor first; Centre Owner later | Field visitor records the single acceptance/rejection for the whole issued quotation now; authenticated Centre Owner later; rejection requires mandatory remarks; partial acceptance not allowed | T14 |
| D5 | Which material requirement types? | Four, including Repair | Four — Placement, New, Damage, Repair | Ticketing work, not in T0–T15 |
| D6 | Is GST charged on contingency? | Finance decides | No — contingency is outside the GST base (no HSN/SAC or rate); show it separately and add after GST to the Grand Total; revisit with Finance if a contingency rate/SAC is configured later | T14 |
| D7 | Who prepares quotations and who is Accounts? | Confirm roles | Add role `accounts` (Accounts user) for commercial approval of quotations; `reporting_manager` prepares/submits on web; `field_visitor` creates server-priced drafts and records acceptance; `inventory_user` verifies stock and releases; `system_admin` administers; `master_data_admin` stays master data only | T14 |
| D8 | Centre Code format? | `AM-<state code>-<6 digits>` | `AM-<2-digit GST state code>-<6-digit per-state sequence>` (e.g. `AM-27-000123`); state from valid centre GSTIN first two digits, else `address.state` mapped by `state_code_for_name`, else `00` (state not recorded); generate only when blank; keep existing codes; backfill blanks; case-insensitive unique index after duplicate report | T8 |
| D9 | Which PIN directory file, and who supplies it? | India Post data | Free text — no PIN directory; manual entry | T7 part B |

**D9 recorded (2026-12-28):** PIN and Post Office are free-text inputs. Do not build a PIN directory, lookup endpoint or picker; T7 Part B is not required.

**D1–D8 recommended answers recorded (2026-12-28):** options, analysis and task guidance are in `blocked-decisions-brief.md`; these answers unblock T8, T13 and T14. D6 (Finance) and D7 (product/security) are recommendations the owner may amend before go-live. T15 remains after T14.

The company GSTIN and state code are set by a person in each environment. No agent task needs their real values.

## Tasks

### T0. Baseline

- **Do:** run every Baseline command. Change no file.
- **Done when:** the report lists each result and any difference from the table above.

### T1. Pass GST settings to the backend (AND-04, AND-06, WEB-06)

- **Files:** `deploy/local/docker-compose.dev.yml`, `deploy/local/README.md`, `backend/.env.example` (comment only), Helm `backend-configmap.yaml` and `values.yaml`.
- **Do:** pass `COMPANY_STATE_CODE` and `COMPANY_GSTIN` through with empty defaults. Document that a person must set them.
- **Do not:** put any real or example value into a config file, or change `commercial.py`.
- **Done when:** `docker compose config` shows both variables taking values from the shell (or NOT RUN is reported); backend tests match the baseline. The bug closes only after a person sets the values and issues a quotation.

### T2. Android blank service line (part of AND-03)

- **Files:** `ui/commercial/QuotationFormScreen.kt`, `CommercialFormsTest`.
- **Do:** a new quotation opens with no lines. Any line can be removed. Saving with none shows the existing “at least one line” message.
- **Check:** editing an existing draft still loads its lines.
- **Done when:** adding one material to a new quotation can be saved, and a unit test covers the empty list.

### T3. Company tax profile (AND-05)

- **After:** T1.
- **Files:** one migration, a model, `services/commercial.py`, admin API and schema, dashboard `admin/config`, contracts, tests.
- **Do:** single-row table; `GET` and `PUT /v1/admin/tax-profile` for system admin, audited. Seller state comes from the profile, then the environment, then the existing `COMMERCIAL_SELLER_NOT_CONFIGURED` error. Update every caller of `_seller_state_code`. Show “GST not calculated” on a draft with no seller state.
- **Done when:** tests cover profile over environment, environment fallback, neither set, GSTIN and state mismatch, a refused non-admin, CGST+SGST and IGST.

### T4. Read-only submitted centre (AND-01)

- **Files:** `data/FieldApi.kt`, `data/FieldRepository.kt`, `data/FieldModels.kt`, `ui/proposals/`, `MainActivity.kt`.
- **Do:** call `GET /v1/change-requests/{id}`; route `proposal/{id}`; cards open it. Show every field the response holds, the status and the reviewer comment. Include loading, error and retry states.
- **Done when:** new-centre and update requests in pending, approved and returned states open read-only.

### T5. Allow resubmitting a returned new centre (backend, AND-02)

- **Files:** `services/centres.py`, `tests/test_g09_queue.py`.
- **Do:** in `create_proposal`, accept a proposed submission only if `supersedes_request_id` names a request that is returned, belongs to the caller, has the same `submission_id` and has not already been replaced.
- **Do not:** reset the submission status on return or relax the check for any other case.
- **Done when:** tests show the allowed case succeeds and these are refused: no id, another user’s request, a request that is not returned, a different submission, a second replacement.

### T6. Edit and resubmit on Android (AND-02)

- **After:** T4 and T5.
- **Do:** “Edit and resubmit” on returned requests only. Pre-fill every field and send `supersedes_request_id`. New centres use the proposals endpoint; updates use the centre change-requests endpoint.
- **Done when:** a test proves that resubmitting without edits sends the same values as the original, with nothing dropped, and the old request shows as replaced.

### T7. One Post Office field (WEB-01)

- **Part A, do now:** every screen on dashboard and Android shows one field labelled “Post Office”. Writes go to `post_office`; reads fall back to `post_office_name`. A migration copies a non-empty `post_office_name` into an empty `post_office`, and reports rows where both differ without overwriting them.
- **Do not:** drop the column or remove it from the API. Older app versions still send it.
- **Part B (D9 answered 2026-12-28: free text — not required):** do not add a PIN table, `GET /v1/pincodes/{pin}` endpoint or picker; PIN and Post Office remain free-text inputs. Never generate or sample PIN data yourself.
- **Done when:** searching the UI code for “Post office name” finds no label, and tests cover old clients sending only `post_office_name`.

### T8. Generate Centre Code (WEB-04). D8 answered 2026-12-28 (see `blocked-decisions-brief.md`)

- **Do:** assign on approval when blank, from a counter row locked in the same transaction. Backfill blanks. Never change an existing code. Report existing duplicates before adding a unique index.
- **Done when:** tests cover two approvals at once, an existing code being kept and backfill run twice.

### T9. Reproduce “No access” (WEB-07, WEB-09 to WEB-13)

- **Do:** with the seeded Local Admin and Master Data Admin users, open all six pages. Then sign out, sign in as another role in the same browser, and compare the sidebar with that role.
- **Fix only if reproduced:** force a full reload on sign-in and sign-out.
- **Do not:** widen any role list, remove any `requireRole` guard, or build the menu-access screen.
- **Done when:** the report states the build, user, roles, steps and result for each page. “Could not reproduce” is a valid result.

### T10. Notification count (WEB-05)

- **Do:** first reproduce and say which cause it is. Then refresh the badge on opening Notifications, after read and dismiss, and on window focus. A failed list shows an error with Retry.
- **Done when:** tests cover badge refresh after each action and the failed-list state.

### T11. Centre directory layout (WEB-08)

- **Do:** check 1280, 1024 and 768 px at 100% and 150% zoom before changing anything. Make stacking depend on the table container being under 600 px, not the window.
- **Done when:** the table is horizontal at 1280 px and nothing overflows the page at 375 px. Attach screenshots or report NOT RUN.

### T12. Sortable grids and uppercase headers (WEB-02)

- **Do:** build `components/ui/DataTable.tsx` and use it on the centre directory first. Keep the existing `sort` values working and extend the server allow-list for the other columns. Uppercase with CSS. Then convert one list per later session.
- **Do not:** sort only the loaded page in the browser, or change the text of headings in the code to capitals.
- **Done when:** each data column sorts both ways across two pages of results, cursors stay correct with equal and empty values, and headers are buttons with `aria-sort`.

### T13. Service Master and picker (AND-03). D1, D2 answered 2026-12-28 (see `blocked-decisions-brief.md`)

- **Do:** service table, admin screen, search API, `service_id` on quotation lines, Android picker with no price inputs. The server sets rate and tax.
- **Done when:** a field user cannot set a price through the API, proven by a test. A person enters the service data.

### T14. Quotation lifecycle and web preparation (WEB-03). D1, D3, D4, D6, D7 answered 2026-12-28 (see `blocked-decisions-brief.md`)

- **First session:** write a design note only, for a person to approve: state transitions, roles, the new `accounts` role, approval-rule behaviour, what happens to quotations already pending, and how a revision keeps its number given numbers are unique today.
- **Then:** implement in small pull requests: backend transitions, then dashboard, then Android labels.
- **Done when:** every allowed and refused transition has a test, and existing quotations keep status and totals.

### T15. Deduct stock on material issue (WEB-03). After T14

- **First session:** design note only. List every place that calculates stock or counts consumption against a release. Show with worked quantities that issue, use, return and reversal never count a unit twice.
- **Trap:** posting an ordinary used movement at issue time would count against the release and can block the engineer’s later usage entry.
- **Done when:** a person has approved the note, and tests cover issue, use, return, reversal and a repeated request.
