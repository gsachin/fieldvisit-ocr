# Flow 17 — User & catalogue administration forms — Delivery Plan

Status: **APPROVED** (user approved 2027-01-01; decisions Q1–Q8 = recommended option A; plan scope preserved)

- Flow: Flow 17 — User & catalogue administration forms (`flow-17`)
- Tracker: `UIUX_Design_update/Dev_Handoff/02_Flow_Screen_Subscreen_Analysis_Tracker.csv` (via `tracker.py`)
- Open rows: **30** (rows 29–58) — matches tracker `open 30`; all 30 are `not started`
- Mockups: `UIUX_Design_update/previews/mockups/flow-17-user-catalogue-admin/flow.js` (11 steps), `index.html`, `feedback.md`; shared shell/styles in `_shared/ui.js`, `_shared/mockup.css`; no image assets in the flow folder.
- Scope reminder from mockup: existing fields, validation rules, roles and API behaviour are preserved; this flow makes admin forms, messages, saved states and role gates clear. No new routes, fields, validation rules, permissions, backend/API change or DB migration are planned (unless a decision below changes scope).

## 1. Open rows (30 rows = tracker `open 30`)

Every row below records: mockup source, files to change, DB/API/UI change, tests and done-when checks. Shared CSS utility additions (`.admin-split`/`.split-2`, `.field-row`, `.banner-info`, `.code-preview`, `.panel-note`, `.msg-list`, responsive rules) land in `dashboard/app/globals.css` in the first UI row that needs them and are reused afterwards.

### Row 29 — New staff account > Header and approval coverage panel
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `users-create` (`usersCreateScreen`) — page header, `Approval coverage` panel (Covered/Needs attention pill, two rows, active approvers sentence).
- Files to change: `dashboard/app/(app)/admin/users/page.tsx`, `dashboard/app/globals.css`, `dashboard/components/AdminUsersPage.test.ts`.
- DB: none. API: none — reuse existing `GET /v1/users?limit=200`, `GET /v1/teams`, `GET /v1/admin/approval-coverage`; no new fetch/field.
- UI: keep truthful `PageHeader` (`Users`, subtitle, accounts count meta) and existing `#approval-coverage` panel content; add split-2 admin layout wrapper (create form left; accounts table + guidance right) and align active-approver list presentation with the mockup without changing coverage rules or role labels.
- Tests: extend `AdminUsersPage.test.ts` for header/subtitle/coverage panel present, covered vs needs-attention text, approver names/role labels, and link `#new-staff-account`; keep `approver-coverage.test.ts` passing.
- Done when: `tracker.py run 29` targeted `AdminUsersPage.test.ts` + `approver-coverage.test.ts`, `npm run typecheck`, `npm run lint` exit 0; live `/admin/users` header/coverage panel verified at 375/768/1440 px against mockup with differences recorded.

### Row 30 — New staff account > New staff account form
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `users-create` (`usersCreateScreen`) — New staff account panel: Phone*, Name*, Email, Employee code, Team, Roles six checkboxes with default-Field-visitor hint, Create user / Cancel; field hints; panel aside “Creates an active account”.
- Files to change: `dashboard/app/(app)/admin/users/page.tsx`, new `dashboard/components/AdminUserForms.tsx` (client `UserCreateForm` with `useActionState`), new `dashboard/lib/users-admin.ts` (+ `users-admin.test.ts`), `dashboard/app/globals.css`, `dashboard/components/AdminUsersPage.test.ts`, new `dashboard/components/AdminUserForms.test.ts`.
- DB: none. API: none — existing `POST /v1/users` payload `{phone, name, email, employee_code, roles, team_id, status: "active"}` unchanged. UI: add required/optional markers and live hints (Phone digits/country code 7–15; Email/Employee code optional unique-when-entered; Team scope hint; role hint that no role ticked creates Field visitor), two-column `.field-row` grouping, Cancel button resetting the form, panel aside and clear “six role options (Accounts user not offered)” list — keep live six role labels.
- Tests: `users-admin.test.ts` for role/status constants/hints/values; `AdminUserForms.test.ts` jsdom for all six roles, required/hints, default active create body, no-role default hint, Cancel reset, inline error preservation (row 35/37); `AdminUsersPage.test.ts` updated for client form mount.
- Done when: targeted tests + `npm run typecheck` + `npm run lint` exit 0; live new-account form fields/hints/role list at 375/768/1440 px match mockup (except Accounts-user note per Q5).

### Row 31 — New staff account > Accounts table excerpt
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `users-create` (`usersCreateScreen`) — Accounts panel: “N accounts · excerpt · each row opens its edit card”, columns Account (name + phone), Role · team, Status pill; plus “Before you create” callouts.
- Files to change: `dashboard/app/(app)/admin/users/page.tsx`, `dashboard/components/AdminUsersPage.test.ts`, `dashboard/app/globals.css`; optionally a small `dashboard/components/AdminAccountsTable.tsx` if page becomes large.
- DB: none. API: none — derive table rows from already-fetched `/v1/users?limit=200` and `/v1/teams`. UI: add compact accounts table with each user’s name/phone, role labels (`roleLabel`) and team name (or “—”), status pill; each row has an Edit link to `?edit=<id>#user-<id>`; add operational “Before you create” callouts (role changes apply from next request; keep coverage covered) per Q5; preserve `/admin/users#new-staff-account` anchor (used by inventory pages/tests).
- Tests: extend `AdminUsersPage.test.ts` for table columns/rows, multi-role display, team/“—”, status pill, Edit link href, empty-users state, before-create callouts; keep existing Inventory link tests passing.
- Done when: targeted tests + typecheck/lint exit 0; live accounts table and callouts verified against mockup at desktop/mobile; axe scan no serious/critical violations.

### Row 32 — User edit & saved > Success banner
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `users-saved` (`usersSavedScreen`) — `role=status` banner “User created.” above saved card; edit flow “User updated.”.
- Files to change: `dashboard/app/(app)/admin/users/page.tsx`, `dashboard/app/(app)/admin/users/actions.ts`, `dashboard/components/AdminUserForms.tsx`, `dashboard/components/AdminUsersPage.test.ts`, new `dashboard/app/(app)/admin/users/actions.test.ts`.
- DB: none. API: none. UI: keep redirect-based saved banner pattern on success (`?created=1` / `?updated=1`), strengthen wording with `<strong>User created.</strong>` / `<strong>User updated.</strong>` and keep `role="status"`; redirect success to `?created=1&edit=<id>#user-<id>` / `?updated=1&edit=<id>#user-<id>` so the saved card is visible (Q4); no Retry button.
- Tests: `actions.test.ts` asserting successful create returns redirect URL with created/edit anchor, update redirect with updated/edit anchor, requireRole called; `AdminUsersPage.test.ts` banner markup/status; `AdminUserForms.test.ts` no success-message handling that bypasses redirect.
- Done when: targeted tests + typecheck/lint exit 0; live create/update flow shows banner + saved card after reload at 375/768/1440 px; banner copy matches mockup.

### Row 33 — User edit & saved > Account edit card
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `users-saved` (`usersSavedScreen`) — account card titled with user name + status pill, contact line `phone · email · employee code`, Name*, Status (active / suspended / pending verification) with deactivation hint, Team select, six Roles checkboxes, Save changes.
- Files to change: `dashboard/components/AdminUserForms.tsx` (`UserEditForm`), `dashboard/app/(app)/admin/users/page.tsx`, `dashboard/lib/users-admin.ts`, `dashboard/app/globals.css`, `dashboard/components/AdminUserForms.test.ts`, `dashboard/components/AdminUsersPage.test.ts`.
- DB: none. API: none — existing `PATCH /v1/users/{id}` body `{name, status, roles, team_id}` unchanged. UI: render selected account edit card (Q3) with id `user-<id>`, contact line, Name required, Status select labels active/suspended/pending verification with hint “Set to suspended to deactivate the account.”, Team select with No team, six role checkboxes pre-checked from `user.roles`, Save changes; include Cancel/reset-to-current behavior and preserve dirty edits on failed submit; no delete control; explain suspended = deactivate.
- Tests: `AdminUserForms.test.ts` jsdom for field/label/hint/status option set/prechecked roles/team selection/PATCH form values/save disabled while pending/Cancel reset; `AdminUsersPage.test.ts` selected edit card renders only for `?edit=<id>`, missing edit id shows helpful hint and no crash.
- Done when: targeted tests + typecheck/lint exit 0; live edit card for an account matches mockup fields/hints/statuses at 375/768/1440 px; updates reflect after save.

### Row 34 — User edit & saved > Rules panel
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `users-saved` (`usersSavedScreen`) — “What saving does” kv (applies next request; audit trail actor/before→after; cannot change own roles/status; coverage guard), “After an edit” saved pattern note, “Deactivate vs delete” note; plus create-screen callouts.
- Files to change: `dashboard/app/(app)/admin/users/page.tsx`, `dashboard/app/globals.css`, `dashboard/components/AdminUsersPage.test.ts` (optionally `dashboard/components/AdminUserHelp.tsx` if reused).
- DB: none. API: none. UI: add static rules/guidance side panel (no data/API): applies from next request, audit trail, own-account restriction, coverage minimum 2 active normal and 2 active override approvers, “User updated.” saved pattern, status suspended is deactivation and there is no delete; keep it collapsible/secondary on narrow screens so forms remain primary.
- Tests: `AdminUsersPage.test.ts` asserts every rule phrase and that no delete endpoint/control or Retry button exists; verify copy matches backend `identity.py` (no backend edit).
- Done when: targeted tests + typecheck/lint exit 0; live rules panel copy/layout verified against mockup at 375/768/1440 px.

### Row 35 — User errors > Duplicate / coverage / own-account error examples
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `users-errors` (`usersErrorsScreen`) — duplicate phone create error, approver coverage blocked edit error (normal + override exact messages), own-account change error, each with What happened / Why / What to do anatomy; input kept; no Retry.
- Files to change: new `dashboard/lib/users-admin.ts` (+ `users-admin.test.ts`), `dashboard/app/(app)/admin/users/actions.ts`, `dashboard/components/AdminUserForms.tsx`, `dashboard/app/(app)/admin/users/page.tsx`, tests `AdminUserForms.test.ts`, `users/actions.test.ts`.
- DB: none. API: none — backend already returns codes/messages (`USER_ALREADY_REGISTERED`, `EMAIL_EXISTS`, `EMPLOYEE_CODE_EXISTS`, `APPROVER_COVERAGE_REQUIRED`, `FORBIDDEN`, `VALIDATION_FAILED` + `fields`); no API validation change. UI: change users actions to return structured error state (code, message, fields, submitted values) instead of redirecting errors; client forms show `role="alert"` banner with server message + A24 `What happened / Why / What to do` details for duplicate phone/email/code, coverage normal/override/combined, and own roles/status; keep all typed inputs (Q2); no Retry button; show coverage `Add another approver` / link to coverage panel where relevant; no raw status codes.
- Tests: `users-admin.test.ts` mapping for all three duplicate codes, normal/override/combined coverage copy, own-account FORBIDDEN, phone/name validation, anatomy fields; `users/actions.test.ts` returns state and preserves submitted values on ApiError without redirect, still redirects on success; `AdminUserForms.test.ts` jsdom asserts alert/banner copy, values retained after error, no Retry button.
- Done when: targeted tests + typecheck/lint exit 0; live rehearsals (or mocked UI states verified alongside live server errors) show duplicate/coverage/own-account anatomy and preserved input at 375/768/1440 px.

### Row 36 — User errors > Exact server messages list
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `users-errors` (`usersErrorsScreen`) — exact copy list: `Enter a phone number and a name.`, `Phone number is not valid.`, duplicate phone/email/employee code messages, `Enter the user name.`, `You cannot change your own roles or status.`, normal and override coverage messages.
- Files to change: `dashboard/lib/users-admin.ts` (+ `users-admin.test.ts`), `dashboard/app/(app)/admin/users/actions.test.ts`; verify only (no edit unless mismatch) `backend/app/services/identity.py` messages and `backend/app/api/errors.py`.
- DB: none. API: none — verify server `detail`/`fields` copy matches mockup; dashboard blank precheck keeps `Enter a phone number and a name.`, backend phone detail `Phone number is not valid.` (field detail may be more specific), duplicate detail strings from `identity.py`, own account `You cannot change your own roles or status.`, coverage full normal/override/combined details from `_enforce_approver_coverage`.
- UI: do not ship a static message catalogue panel by default (Q1); errors surface contextually in the forms/banners from row 35. If Q1 = B, render the list as a collapsible help panel instead.
- Tests: `users-admin.test.ts` table-driven assertion of every exact string (message + anatomy where applicable); `users/actions.test.ts` ApiError passthrough for each code; confirm no raw status codes in rendered state helper.
- Done when: targeted tests + typecheck/lint exit 0; string table compared line-by-line to `backend/app/services/identity.py` and live API responses (decision Q1 recorded).

### Row 37 — User errors > Error behaviour notes
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `users-errors` (`usersErrorsScreen`) — “Input is always kept” after rejected create/edit; “No Retry button” because validation/duplicate/coverage errors are not transient.
- Files to change: `dashboard/components/AdminUserForms.tsx`, `dashboard/app/(app)/admin/users/actions.ts`, `dashboard/app/(app)/admin/users/page.tsx`, `dashboard/components/AdminUserForms.test.ts`, `dashboard/app/(app)/admin/users/actions.test.ts`.
- DB: none. API: none. UI: ensure failed create preserves phone, name, email, employee code, team_id and checked roles; failed edit preserves edited name/status/team/roles; show guidance copy from Q1/row 35; never render Retry controls; clear/repair only on user field edits.
- Tests: jsdom fill all fields incl. multiple roles -> reject -> assert every value remains; edit card change multiple fields -> reject -> assert edited values remain; assert no button/link named Retry; `actions.test.ts` state includes full values on failures.
- Done when: targeted tests + typecheck/lint exit 0; live browser rehearsal (or seeded failing case) confirms inputs survive error and no Retry at 375/768/1440 px.

### Row 38 — Teams > Success banner and edit panel
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `teams` (`teamsScreen`) — “Team updated.” banner; Pune Service Team edit panel: Team name*, Manager active-user select (No manager option + role suffix), Save changes / Cancel.
- Files to change: `dashboard/app/(app)/admin/teams/page.tsx`, `dashboard/app/(app)/admin/teams/actions.ts`, new `dashboard/components/AdminTeamForms.tsx` (`TeamEditForm`), new `dashboard/lib/teams-admin.ts` (+ `teams-admin.test.ts`), `dashboard/app/globals.css`, new `dashboard/components/AdminTeamsPage.test.ts`, new `dashboard/components/AdminTeamForms.test.ts`, new `dashboard/app/(app)/admin/teams/actions.test.ts`.
- DB: none. API: none — existing `PATCH /v1/teams/{id}` `{name, manager_user_id}` unchanged. UI: keep redirect success banner pattern with `<strong>Team updated.</strong>`; selected edit panel via `?edit=<id>` (Q3) titled team name with member count aside, Team name required, Manager select from active users only formatted `Name · role` (roleLabel of first role, or Name if none), No manager option, hint “Only active users appear in this list. Leave as No manager if the team has no manager yet.”, Save changes + Cancel; preserve typed values on error (same error state pattern).
- Tests: `AdminTeamForms.test.ts` jsdom for labels/hint/active-only options/role suffix/no-manager default/PATCH values/Cancel reset/preserve on error; `teams-admin.test.ts` client validation/formatting; `teams/actions.test.ts` role guard, API payload, success redirect to `?updated=1&edit=<id>#team-<id>`, error state preservation; `AdminTeamsPage.test.ts` edit panel selected only with valid `?edit=`.
- Done when: targeted tests + typecheck/lint exit 0; live teams edit flow shows banner + edit card at 375/768/1440 px.

### Row 39 — Teams > New team panel
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `teams` (`teamsScreen`) — New team panel: Name*, Manager select default No manager, hint active users only, Create team / Cancel, aside “Creates an empty team”.
- Files to change: `dashboard/app/(app)/admin/teams/page.tsx`, `dashboard/components/AdminTeamForms.tsx` (`TeamCreateForm`), `dashboard/lib/teams-admin.ts`, `dashboard/components/AdminTeamForms.test.ts`, `dashboard/components/AdminTeamsPage.test.ts`.
- DB: none. API: none — existing `POST /v1/teams` unchanged. UI: add New team panel with Name required, Manager active-only options (suspended/non-active users excluded server-side already by page filter and tested in helper), No manager default, hint, panel aside, Create team + Cancel reset; stable anchor `#new-team`.
- Tests: helper test filtering active users and excluding suspended; jsdom Assertions for required marker, hint, default No manager, POST form values, Cancel reset; page test verifies active filter and zero active users case (only No manager).
- Done when: targeted tests + typecheck/lint exit 0; live create-team panel matches mockup at 375/768/1440 px; creating a team shows created banner (row 41).

### Row 40 — Teams > Teams list cards
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `teams` (`teamsScreen`) — Teams panel: “N teams”, list cards with team name, `Manager: <name> · N members` or `No manager · 0 members`, Edit team action.
- Files to change: `dashboard/app/(app)/admin/teams/page.tsx`, `dashboard/lib/teams-admin.ts`, `dashboard/components/AdminTeamsPage.test.ts`, `dashboard/app/globals.css`; new `dashboard/components/AdminTeamsList.tsx` optional.
- DB: none. API: none — use existing `GET /v1/teams` (`manager_user_id`, `member_count`) and `GET /v1/users?limit=200` for manager names/roles; fallback label when manager is outside the fetched 200-user window. UI: render teams list cards with manager name/role or “No manager”, member count with singular/plural, Edit team link to `?edit=<id>#team-<id>` (preserve selected edit card on same page); keep all teams visible and page heading count.
- Tests: `AdminTeamsPage.test.ts` asserts card list count, manager name/member text, no-manager text, singular/plural, Edit link href + active selection state, fallback when manager missing from users page; `teams-admin.test.ts` helper for manager display.
- Done when: targeted tests + typecheck/lint exit 0; live teams list cards with existing seeded teams match mockup wording at 375/768/1440 px.

### Row 41 — Teams > Outcomes panel
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `teams` (`teamsScreen`) — Outcomes & errors panel: “Team created.”, “Enter a team name.” + guidance, “Choose an active user as the team manager.” + guidance; “Members are not added here” note (membership set on Users → person → Team, member count updates from assignments).
- Files to change: `dashboard/app/(app)/admin/teams/page.tsx`, `dashboard/lib/teams-admin.ts` (+ `teams-admin.test.ts`), `dashboard/components/AdminTeamForms.tsx`, `dashboard/components/AdminTeamsPage.test.ts`, `dashboard/app/(app)/admin/teams/actions.test.ts`.
- DB: none. API: none — backend `identity.py` returns validation detail `The manager is not available.` with field message `Choose an active user as the team manager.`; dashboard maps field message + guidance without changing API (see conflicts). UI: implement contextual created/updated banners and error banners/alerts; for blank name show `Enter a team name.` + “The team was not saved — type the name and choose Create team again.”; inactive manager shows `Choose an active user as the team manager.` + “The selected manager is suspended or no longer available. Pick an active user or No manager, then save again.”; add the “Members are not added here” note (not a static full outcomes catalogue per Q1 — outcomes are exercised live/tested).
- Tests: `teams-admin.test.ts` maps blank name and manager field error to exact banner + guidance; `actions.test.ts` errors return state; `AdminTeamsPage.test.ts` note copy; jsdom error state rendering and preserved values.
- Done when: targeted tests + typecheck/lint exit 0; live create/edit success and failure rehearsals show exact outcome copy at 375/768/1440 px.

### Row 42 — New service type > Header and info banner
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `service-type-create` (`serviceTypeCreateScreen`) — header `Service types` + subtitle; info banner separating Service types (visit purposes: approval + checklist, no price) from Services (billable quotation items).
- Files to change: `dashboard/app/(app)/admin/service-types/page.tsx`, `dashboard/app/globals.css`, `dashboard/components/AdminMastersPages.test.ts`.
- DB: none. API: none. UI: keep existing `PageHeader` title/subtitle + meta counts; add `banner banner-info` (define `.banner-info` CSS if absent) with exact two-part explanatory copy; optionally link “Services” to `/admin/services` (same `MASTER_DATA_ROLES` gate, no new route); panel aside “Used as visit purpose on tickets”.
- Tests: `AdminMastersPages.test.ts` asserts header subtitle, info banner copy/class and Services link (if included), create panel present.
- Done when: targeted tests + typecheck/lint exit 0; live `/admin/service-types` header/info banner verified at 375/768/1440 px.

### Row 43 — New service type > New service type form
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `service-type-create` (`serviceTypeCreateScreen`) — Label*, Code* with normalised preview (“Saved as pm_ct_scan”), checklist editor, Requires manager approval with effective hint, Create service type / Cancel.
- Files to change: `dashboard/components/ServiceTypeCreateForm.tsx`, `dashboard/lib/service-types-admin.ts` (+ test), `dashboard/components/ServiceTypeAdminForms.test.ts`, `dashboard/app/globals.css`.
- DB: none. API: none — existing `POST /v1/service-types` fields/payload unchanged; code preview is display-only, server duplicate check remains. UI: keep live fields/hints/effective hint; align preview label to mockup “Saved as” (update existing “Will be saved as” test), add Cancel reset to create form, keep required asterisks and disabled-while-pending; saved banner remains inline (row 45).
- Tests: update `ServiceTypeAdminForms.test.ts` preview wording; add Cancel reset clears label/code/checklist/approval/client errors; keep helper copy tests stable; `service-types-admin.test.ts` unchanged/updated helper tests.
- Done when: targeted tests + typecheck/lint exit 0; live create form includes labels, preview `PM-CT-SCAN → pm_ct_scan`, approval effective hint, Cancel reset at 375/768/1440 px.

### Row 44 — New service type > Checklist editor
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `service-type-create` (`serviceTypeCreateScreen`) — Checklist items editor: numbered rows, move up/down, Remove, Add item, `N items · max 50 items`, “Engineers will see” preview, 200 chars each.
- Files to change: `dashboard/components/ChecklistEditor.tsx`, `dashboard/lib/service-types-admin.ts` (+ test), `dashboard/components/ServiceTypeAdminForms.test.ts`, `dashboard/app/globals.css`.
- DB: none. API: none. UI: align legend to “Checklist items”, hint copy to “Engineers tick these items before completing a visit. Up to 50 items, 200 characters each. Blank rows are ignored.” (reuse `SERVICE_CHECKLIST_HELP` + blank note); keep existing add/move/remove/count/preview/200-char/50-item/duplicate enforcement and accessibility labels; show remaining/limit status.
- Tests: extend `ServiceTypeAdminForms.test.ts` for legend/hint/count grammar (1 item vs N items), max 50 limit disables Add, 200-char error, blank ignored in count/preview, move/remove/reorder preserving values; `service-types-admin.test.ts` helper coverage (existing).
- Done when: targeted tests + typecheck/lint exit 0; live checklist editor keyboard/mouse interactions and preview verified at 375/768/1440 px.

### Row 45 — New service type > List excerpt, code rules and saved message
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `service-type-create` (`serviceTypeCreateScreen`) — Service types panel: table columns Service type (label + code + checklist count), Status, Approval; Code rules panel (normalisation, 2–40 pattern, live preview/duplicate check); After you save panel with `<label> created.` message.
- Files to change: `dashboard/app/(app)/admin/service-types/page.tsx`, `dashboard/lib/service-types-admin.ts` (+ test), `dashboard/components/AdminMastersPages.test.ts`, `dashboard/components/ServiceTypeAdminForms.test.ts`.
- DB: none. API: none — use existing list response (`label`, `code`, `active`, `requires_approval`, `checklist`, `ticket_count`). UI: keep existing accessible `<details class="service-type-summary">` accordion (Q6) but ensure summary displays mockup columns: label, code, checklist count, status pill, approval required/not-required plus existing history/reports links; add a “Code rules” help panel/disclosure with the three mockup rules (constant in lib); keep inline saved banner `serviceTypeSavedMessage("create", label)` showing “`<label> created.`” with focus (`role=status`).
- Tests: `AdminMastersPages.test.ts` asserts summary metadata, code rules copy, saved message constant in form test; `ServiceTypeAdminForms.test.ts` after success resets fields and shows `<label> created.` focus/role; `service-types-admin.test.ts` normalisation/pattern messages.
- Done when: targeted tests + typecheck/lint exit 0; live create list/summary, code rules and saved banner verified at 375/768/1440 px.

### Row 46 — Service type edit > Edit panel and validation summary
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `service-type-edit` (`serviceTypeEditScreen`) — Edit panel: validation summary banner “Changes not saved — 1 field needs attention.”, Code (cannot be changed), Label* inline error “Enter a service type label.”, checklist editor, Status Active/Inactive, Requires manager approval, Save changes / Cancel.
- Files to change: `dashboard/components/ServiceTypeEditForm.tsx`, `dashboard/lib/service-types-admin.ts` (+ test), `dashboard/components/ServiceTypeAdminForms.test.ts`, `dashboard/app/globals.css`.
- DB: none. API: none — existing `PATCH /v1/service-types/{id}` unchanged. UI: add validation summary banner (`role="alert"`, class `validation-summary`) whenever client or server field errors exist, with singular/plural copy “Changes not saved — N field(s) needs/need attention. Fix the highlighted field(s) below and save again. Your other edits are kept.”; count excludes `form` general errors; keep locked CopyableCode, inline errors, deactivation confirmation dialog, dirty-state beforeunload; add Cancel button resetting fields/errors to `baseline` (no server call).
- Tests: helper `serviceTypeValidationSummary` counts 1 vs many; `ServiceTypeAdminForms.test.ts` asserts validation summary for client blank label and server field error, inline error association (`aria-invalid`/`aria-describedby`), Cancel reset, locked code, deactivation dialog still works; `service-types-admin.test.ts` summary copy.
- Done when: targeted tests + typecheck/lint exit 0; live edit validation summary/inline error/locked code/Cancel at 375/768/1440 px.

### Row 47 — Service type edit > Exact messages list
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `service-type-edit` (`serviceTypeEditScreen`) — Exact messages list: label blank/length, code blank/pattern, duplicate `Code already exists — choose another.`, checklist length/count, role `Your role cannot manage service types.`.
- Files to change: `dashboard/lib/service-types-admin.ts` (+ `service-types-admin.test.ts`), `dashboard/components/ServiceTypeAdminForms.test.ts`; verify `backend/app/services/masters.py` messages and `FORBIDDEN` backend guard (no backend edit).
- DB: none. API: none — note backend duplicate detail is `A service type with this code already exists.` while dashboard mapper shows mockup’s `Code already exists — choose another.`; backend role detail is generic guard while dashboard maps `FORBIDDEN` to `Your role cannot manage service types.` (preserve existing mapper contract, see conflicts).
- UI: no static exact-messages panel by default (Q1); messages appear inline/summary contextually. If Q1 = B, render collapsible list.
- Tests: table-driven `service-types-admin.test.ts` asserting all eight exact strings from validation/mappers; `ServiceTypeAdminForms.test.ts` OR `actions.test.ts` ensures duplicate/forbidden server responses display mapped copy.
- Done when: targeted tests + typecheck/lint exit 0; string list checked against `lib/service-types-admin.ts` and live API error mapped display (Q1 recorded).

### Row 48 — Service type edit > Checklist behaviour note and saved banner
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `service-type-edit` (`serviceTypeEditScreen`) — Saved banner “`<label> updated.`” with inactive status note; checklist editor behaviour (move, remove, add, count, engineers preview, blanks ignored).
- Files to change: `dashboard/components/ServiceTypeEditForm.tsx`, `dashboard/components/ChecklistEditor.tsx`, `dashboard/lib/service-types-admin.ts` (+ test), `dashboard/components/ServiceTypeAdminForms.test.ts`.
- DB: none. API: none. UI: ensure saved banner renders `serviceTypeSavedMessage("update", saved.label)` in `role="status"` with focus, `!dirty` gating after baseline update; display status-inactive note in context (existing status hint + dialog); keep checklist editor behaviour/hint from row 44 and preview; optionally add compact “Checklist editor behaviour” help note only if it does not duplicate editor hint (prefer existing hint, no static catalogue panel per Q1).
- Tests: `ServiceTypeAdminForms.test.ts` update success shows updated banner + saved label + focus; inactive transition dialog cancel/confirm reloads baseline and keeps other panel edits; `service-types-admin.test.ts` saved message and deactivation warning copy.
- Done when: targeted tests + typecheck/lint exit 0; live edit save shows updated banner with new label and checklist edits preserved at 375/768/1440 px.

### Row 49 — Services form > Edit panel and fields
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `services` (`servicesScreen`) — Services info banner separating Services vs Service types; edit panel for a service: validation summary, Name*, Code (cannot be changed), Description, SAC/HSN, Status, Standard charge (rupees)*, GST rate (%)* with hints and inline GST error; Save changes / Cancel.
- Files to change: `dashboard/app/(app)/admin/services/page.tsx`, `dashboard/components/ServiceCatalogueCreateForm.tsx`, `dashboard/components/ServiceCatalogueEditForm.tsx`, `dashboard/lib/service-catalogue-admin.ts` (+ new `service-catalogue-admin.test.ts`), `dashboard/app/globals.css`, new `dashboard/components/ServiceCatalogueAdminForms.test.ts`, new `dashboard/components/ServicesAdminPage.test.ts` (or extend `AdminMastersPages.test.ts`).
- DB: none. API: none — existing `POST /v1/service-catalogue` and `PATCH /v1/service-catalogue/{id}` payloads unchanged; server still converts rupees/GST to paise/basis points. UI: add Services info banner (“Services are the billable catalogue used on quotations (SAC/HSN, standard charge, GST). Service types are visit purposes on tickets — a different page.”), validation summary on both create/edit (`Changes not saved — N field(s) needs/need attention...`), inline errors/hints for every field, locked code, create without Status (starts active), edit with Status + deactivation dialog, field-row grouping, Save changes/Create service + Cancel reset; keep change-impact callout and unsaved changes/ beforeunload behavior.
- Tests: `service-catalogue-admin.test.ts` validation messages incl. GST range, helper summary; `ServiceCatalogueAdminForms.test.ts` jsdom for fields/hints/required markers, create body (no status), edit PATCH body/status, inline GST error + validation summary, typed values preserved, Cancel reset, deactivation dialog; `ServicesAdminPage.test.ts` header subtitle + info banner + no Status field on create + API call.
- Done when: targeted tests + typecheck/lint exit 0; live services create/edit forms including invalid GST 150 state (via browser/mocked state) and info banner at 375/768/1440 px.

### Row 50 — Services form > Catalogue table excerpt
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `services` (`servicesScreen`) — Services catalogue panel table: Service (name + code + SAC), Charge, GST, Status; rows for active/inactive services.
- Files to change: `dashboard/app/(app)/admin/services/page.tsx`, `dashboard/components/ServicesAdminPage.test.ts` (or `AdminMastersPages.test.ts`), reuse `dashboard/lib/format.ts` (`formatInrFromPaise`, `formatGstPercent`); `dashboard/app/globals.css` if table/summary alignment tweaks.
- DB: none. API: none — existing `/v1/service-catalogue?include_inactive=true` supplies name, code, SAC, charge paise, GST bp, active. UI: keep accessible `<details>` accordion list (Q6) and ensure each summary displays name, code, SAC/HSN (or “No SAC”), formatted charge in rupees (use `formatInrFromPaise` matching mockup `₹…`), formatted GST %, status pill, History link; filters/search/empty state/truncation behavior remain.
- Tests: `ServicesAdminPage.test.ts` asserts list summary contains name/code/SAC/₹ charge/GST %/status pill/History link, inactive included with `include_inactive=true`, filtered/empty states; `format.test.ts` existing formatter tests pass.
- Done when: targeted tests + typecheck/lint exit 0; live services list (active + inactive) matches mockup columns/formatting at 375/768/1440 px.

### Row 51 — Services form > Messages list and saved banner
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `services` (`servicesScreen`) — Exact messages list (name, code, duplicate, charge, GST incl `GST rate must be between 0% and 100%.`, SAC, role `Your role cannot manage the Service Master.`); Saved banner “`<name> updated.`” plus note create has same fields minus Status and starts Active; saved `<name> created./updated.`.
- Files to change: `dashboard/lib/service-catalogue-admin.ts` (+ `service-catalogue-admin.test.ts`), `dashboard/components/ServiceCatalogueCreateForm.tsx`, `dashboard/components/ServiceCatalogueEditForm.tsx`, `dashboard/components/ServiceCatalogueAdminForms.test.ts`.
- DB: none. API: none — verify existing `serviceCatalogueFormErrorState` maps `SERVICE_CATALOGUE_ALREADY_EXISTS` → `Code already exists — choose another.`, `FORBIDDEN` → `Your role cannot manage the Service Master.`; `material-pricing.ts` already produces GST messages (`GST rate must be between 0% and 100%.`). UI: keep inline saved banners `serviceCatalogueSavedMessage(mode, name)` in `role=status` with focus, resetting create form after success and updating edit baseline; add focus management if missing; no static messages catalogue by default (Q1).
- Tests: table-driven `service-catalogue-admin.test.ts` for all exact validation/mapped messages and saved message singular create/update; jsdom `ServiceCatalogueAdminForms.test.ts` for saved banner text/role/focus, create reset, edit saved state and server duplicate/forbidden mapping.
- Done when: targeted tests + typecheck/lint exit 0; live create/update banner and message copy verified against `lib/service-catalogue-admin.ts`/`material-pricing.ts` at 375/768/1440 px.

### Row 52 — Catalogue models > New model panel
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `models` (`modelsScreen`) — New model panel: validation summary, Product code*, Name*, Brand*, Family, Public description with counter, Status, Website published checkbox, publish-rule inline error, Create model / Cancel.
- Files to change: `dashboard/components/ModelCreateForm.tsx`, `dashboard/app/(app)/admin/models/page.tsx`, `dashboard/components/ModelAdminForms.test.ts`, `dashboard/components/AdminMastersPages.test.ts`, `dashboard/lib/model-admin.ts` (+ test), `dashboard/app/globals.css`.
- DB: none. API: none — existing `POST /v1/models` fields unchanged. UI: retitle panel “New model” (from “Create model”), add required markers, field-row grouping, Cancel reset, align checkbox label to “Website published” (from “Publish to the website”; update tests), keep public-description `N/2000 characters` counter and all hints; keep model list/search/tabs/table and import-scope callout.
- Tests: update `ModelAdminForms.test.ts` label/field assertions; add Cancel reset; `AdminMastersPages.test.ts` panel title/new model form mount; `model-admin.test.ts` helper assertions; keep URL/query/tabs/truncation/empty tests passing.
- Done when: targeted tests + typecheck/lint exit 0; live New model panel fields/labels/counter/Cancel at 375/768/1440 px.

### Row 53 — Catalogue models > Validation and publish rule
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `models` (`modelsScreen`) — validation summary “Changes not saved — 1 field needs attention…”, inline publish error `An inactive model cannot be published to the website. Unpublish it or keep it active.`; duplicate code `A model with this product code already exists.`; length/role messages.
- Files to change: `dashboard/components/ModelCreateForm.tsx`, `dashboard/components/ModelEditForm.tsx`, `dashboard/app/(app)/admin/models/actions.ts`, `dashboard/lib/model-admin.ts` (+ `model-admin.test.ts`), `dashboard/components/ModelAdminForms.test.ts`, `dashboard/app/(app)/admin/models/actions.test.ts`.
- DB: none. API: none — fix dashboard validation gap using existing backend rule: pass `active` and `website_published` into `validateModelInput` in both `ModelCreateForm` submit and `createModelAction` (currently create validation omits them); show live `modelPublicationWarning(active, published)` inline on create as edit already does; add validation summary combining client + server field errors (not only clientErrors) on create and edit; ensure server field errors (`website_published`, duplicate `MODEL_ALREADY_EXISTS`) display inline + summary; no rule change, no API change.
- Tests: `model-admin.test.ts` publish rule + duplicate + lengths + summary helper; `actions.test.ts` create with inactive+published returns state `fieldErrors.website_published` and does **not** call apiPost; active/published path sends payload; server duplicate/forbidden mapping; `ModelAdminForms.test.ts` jsdom: toggle inactive + published shows inline rule before submit, client validation blocks action, server field error shows summary/inline and preserves typed values, edit same; update any label expectation.
- Done when: targeted tests + typecheck/lint exit 0; live create/edit publish-rule rehearsal (inactive+published) shows inline message + summary and preserves input at 375/768/1440 px.

### Row 54 — Catalogue models > Catalogue models excerpt
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `models` (`modelsScreen`) — Catalogue models table: Model (name + product code), Brand, Family, Status, Usage (`Used by N equipment records`); active/inactive rows.
- Files to change: `dashboard/app/(app)/admin/models/page.tsx`, `dashboard/components/AdminMastersPages.test.ts`, `dashboard/app/globals.css`.
- DB: none. API: none — existing `/v1/models?...` response supplies name/product_code/brand/family/active/website_published/equipment_usage_count; keep existing search/tabs/pagination notice (200 cap)/Edit/History/Review equipment links. UI: split combined Brand · Family column into separate Brand and Family columns matching mockup (responsive data-label for mobile), keep status pill + publication sublabel, usage label with singular/plural, Edit/Close + History links; no new endpoint.
- Tests: `AdminMastersPages.test.ts` asserts separate Brand/Family headers/cells, status/publication sublabel, usage text, Review equipment link only when usage > 0, Edit/Close + History links, responsive labels; existing URL/query/tabs tests remain green.
- Done when: targeted tests + typecheck/lint exit 0; live models table with active/inactive rows matches mockup structure at 375/768/1440 px.

### Row 55 — Catalogue models > Messages and edit rules
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `models` (`modelsScreen`) — Outcomes & messages list: saved `Name created.`/`Name updated.`, duplicate, publish rule, length, role `Your role cannot manage catalogue models.`; editing rules: Product code (cannot be changed) read-only, website-published flag saved for future public catalogue (not live yet), full journey in Flow 11.
- Files to change: `dashboard/lib/model-admin.ts` (+ `model-admin.test.ts`), `dashboard/components/ModelEditForm.tsx`, `dashboard/components/ModelAdminForms.test.ts`, verify `backend/app/services/masters.py` message and action mapping (no backend edit).
- DB: none. API: none. UI: verify edit form heading `Product code (cannot be changed)` and CopyableCode readonly, `MODEL_PUBLISH_HELP` says public catalogue not live yet, saved inline banner `<Name> created./updated.` in `role=status` with focus (add focus if missing), deactivation dialog unchanged; no static messages catalogue by default (Q1).
- Tests: `model-admin.test.ts` table-driven exact messages (duplicate, publish, lengths, forbidden, saved messages); `ModelAdminForms.test.ts` edit readonly/label/saved banner role/focus/dact deactivate cancel+confirm/server errors mapping; no raw status codes asserted.
- Done when: targeted tests + typecheck/lint exit 0; live model edit rules/saved banner verified at 375/768/1440 px; string list checked against `lib/model-admin.ts`/backend.

### Row 56 — Access rules > Role access matrix
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `access` (`accessScreen`) — Role access matrix: Users and Teams System admin only; Service types, Services and Catalogue models Master data admin or System admin; all other roles blocked (including reference columns for Accounts/Website/Field visitor).
- Files: verify-only — `dashboard/domain/access.ts`, `dashboard/domain/access.test.ts`, `dashboard/infrastructure/dashboard-guards.test.ts`, `dashboard/app/(app)/admin/*/page.tsx`, `dashboard/app/(app)/no-access/page.tsx`; add/extend assertions in `dashboard/domain/access.test.ts` or guard test for the five admin route access sets if not already explicit.
- DB: none. API: none. UI: none (no new `/admin/access` route under recommended Q8) — document matrix/verify existing `requireRole` guards and `ROUTE_ACCESS` entries; ensure `SYSTEM_ADMIN_ROLES` vs `MASTER_DATA_ROLES` remain exact and dashboard-only scope (Accounts user/backend roles unchanged).
- Tests: `domain/access.test.ts` assert `ROUTE_ACCESS` for `/admin/users` & `/admin/teams` = `SYSTEM_ADMIN_ROLES`; `/admin/service-types`, `/admin/services`, `/admin/models` = `MASTER_DATA_ROLES`; `dashboard-guards.test.ts` existing page/action guard matrix passes.
- Done when: those tests exit 0 via tracker run; live role-matrix spot checks (system_admin sees all five; master_data_admin opens service-types/services/models and redirects to `/no-access` on users/teams; another role blocked) recorded; no app code change needed except test assertions.

### Row 57 — Access rules > API role messages and no-access explanation
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `access` (`accessScreen`) — API role messages: `Your role cannot manage service types.`, `Your role cannot manage the Service Master.`, `Your role cannot manage catalogue models.`; Users/Teams page guard redirects before form loads; No access page names required/current roles, offers workspace + switch account, never reveals hidden records.
- Files to change/verify: `dashboard/lib/service-types-admin.test.ts`, new `dashboard/lib/service-catalogue-admin.test.ts`, `dashboard/lib/model-admin.test.ts`, `dashboard/infrastructure/dashboard-guards.test.ts`, `dashboard/components/NoAccessPage.test.ts`; verify `dashboard/app/(app)/no-access/page.tsx` & `infrastructure/auth.ts` (keep Flow 03 wording per Q7; no app change expected).
- DB: none. API: none — no backend message/role change; confirm frontend `FORBIDDEN` mappers output the three exact messages and `requireRole` redirects to `/no-access?required=<roles>`; confirm `/no-access` shows current role + required role labels, home workspace link and sign-out/switch form (existing Flow 03 tests).
- UI: no new panel; messages surface contextually in module forms/actions; no raw HTTP status codes. If Q7 = B, update no-access copy/button and Flow 03 tests; if Q5/Q1 change, adjust corresponding note only.
- Tests: mapper `FORBIDDEN` tests for all three libs; guard test ensures each admin page/action calls `requireRole` with correct constant; `NoAccessPage.test.ts` current-role/allowed-role/workspace/sign-out/unknown-required sanitization pass.
- Done when: targeted tests + typecheck/lint exit 0; live role refusal (master_data_admin on `/admin/users` and `/admin/teams`) lands on `/no-access` naming roles; direct forbidden action response maps to plain copy (Q7/Q8 recorded).

### Row 58 — Access rules > Rules and gate behaviour
- Mockup: `flow-17-user-catalogue-admin/flow.js` step `access` (`accessScreen`) — roles re-read from database each API call; every admin create/update audited with actor + before→after; role errors not retried/never show raw status codes.
- Files: verify-only/tests — `dashboard/lib/users-admin.ts` (+ test), `dashboard/lib/teams-admin.ts` (+ test), `dashboard/lib/service-types-admin.test.ts`, `service-catalogue-admin.test.ts`, `model-admin.test.ts`, `dashboard/infrastructure/dashboard-guards.test.ts`; backend references read-only: `backend/app/services/identity.py`, `masters.py`, `audit.py` (no backend change).
- DB: none. API: none — no new audit/role-net changes; verify existing backend re-reads roles in `require_role`/deps and audit records create/update actions; dashboard displays mapped plain messages from row 35/41/47/51/55 and never renders raw statuses.
- UI: none new; ensure no Retry button on non-transient role/validation errors (covered by forms), helper copy states roles apply from next request (users/teams rules panels).
- Tests: assert every admin error helper maps `FORBIDDEN`/role errors to plain messages and never includes `403`/`FORBIDDEN` raw text; guard tests pass; verify backend audit/role re-read via static reference/live manual check (backend pytest environment limitation recorded in baseline).
- Done when: targeted dashboard tests + typecheck/lint exit 0; live role-refusal rehearsal has no raw status code and no Retry; audit/role-re-read references documented (Q7/Q8 recorded).

## 2. HLD summary

- Area: dashboard admin forms only — `/admin/users` & `/admin/teams` (System admin), `/admin/service-types`, `/admin/services`, `/admin/models` (Master data admin or System admin). No new route, navigation item, backend endpoint, DB model/migration, OpenAPI contract, or permission.
- Page server components keep existing guards (`requireRole(SYSTEM_ADMIN_ROLES)` for users/teams; `requireRole(MASTER_DATA_ROLES)` for service-types/services/models) and existing data fetches:
  - users: `GET /v1/users?limit=200`, `GET /v1/teams`, `GET /v1/admin/approval-coverage`
  - teams: `GET /v1/teams`, `GET /v1/users?limit=200`
  - service types: `GET /v1/service-types?include_inactive=true`
  - services: `GET /v1/service-catalogue?include_inactive=true`
  - models: `GET /v1/models?...` via existing URL filters/tabs
- Client forms: users/teams move from redirect-only server action forms to controlled client forms (`useActionState`) that return structured error state (preserve values, show A24 anatomy/mapped messages) and keep redirect success banners (`?created=1`/`?updated=1` with selected edit anchor). Service types/services/models keep their existing inline action-state forms/saved banners, gaining validation summaries, publish-rule pre-warning, Cancel resets, label/copy alignment.
- Shared helpers: `lib/users-admin.ts`, `lib/teams-admin.ts` (new), plus existing `lib/service-types-admin.ts`, `lib/service-catalogue-admin.ts`, `lib/model-admin.ts` extended with exact-message/validation-summary helpers; `lib/format.ts` (`formatInrFromPaise`, `formatGstPercent`) reused in services list; `lib/approver-coverage.ts` and `domain/access.ts` unchanged.
- Presentation: split-2 admin layout with side guidance/table panels, `.banner-info`, `.field-row`, `.validation-summary`, `.code-preview`, `.panel-note`, responsive collapse at ≤860/560 px using existing tokens; accessibility via labels, `aria-invalid`/`aria-describedby`, `role=status`/`role=alert`, focus saved banners, keyboard-operable controls.
- Security: unchanged guards and backend RBAC authoritative; frontend only maps `FORBIDDEN` to plain messages; sessions still read role claims while backend re-reads roles from DB; no secrets/personal data added; no new dependency required.

## 3. LLD details

### Users (`app/(app)/admin/users`, `lib/users-admin.ts`, `components/AdminUserForms.tsx`)
- `UserFormValues`: `{ phone, name, email, employee_code, team_id, roles, status }`; `UserFormState`: `{ error: string | null; errorCode?: string; fieldErrors?: Record<string,string>; values: UserFormValues; anatomy?: UserErrorAnatomy }`; `initialUserCreateValues` / `initialUserEditValues(user)`.
- `users-admin.ts`: export `USER_ROLE_OPTIONS` (six codes/labels matching live), `USER_STATUSES` (`active`, `suspended`, `pending_verification`), helpers for labels/hints, `normalizeUserError(error, values, mode)` mapping ApiError/code/fields/messages to state + anatomy:
  - blank precheck → `Enter a phone number and a name.`; phone invalid → `Phone number is not valid.`
  - `USER_ALREADY_REGISTERED` → `A user with this phone number already exists.`; `EMAIL_EXISTS` → `A user with this email already exists.`; `EMPLOYEE_CODE_EXISTS` → `A user with this employee code already exists.`
  - `APPROVER_COVERAGE_REQUIRED` → preserve full server `detail` (normal / override / combined), anatomy explains removing role/suspending would leave fewer than two active approvers in the group; override group note.
  - `FORBIDDEN` self-change message `You cannot change your own roles or status.` → own-account anatomy; generic FORBIDDEN → plain error.
  - `VALIDATION_FAILED` name → `Enter the user name.`; fields mapped to individual inputs; unknown fallback `The user could not be created.` / `The user could not be saved.`.
- `actions.ts`: `createUserAction(previousState, formData)` & `updateUserAction(previousState, formData)`; keep `requireRole(SYSTEM_ADMIN_ROLES)` first; build payload exactly as today (`status:"active"` on create; `{name,status,roles,team_id}` on update; idempotency key on create); on client blank validation return state (not redirect); on `ApiError` return `normalizeUserError` state with submitted `values`; on success `revalidatePath("/admin/users")` and `redirect("/admin/users?created=1&edit=<id>#user-<id>")` / `?updated=1&edit=<id>#user-<id>` (ID from API result; fallback no edit anchor if absent). Existing action guard file mapping remains valid (`requireRole` per exported action).
- `AdminUserForms.tsx`: `UserCreateForm({teams})` and `UserEditForm({user, teams})`; controlled values; form fields with labels/hints/required markers; server error banner `<div className="banner banner-error" role="alert"><strong>{state.error}</strong>` + anatomy `<dl className="kv">` rows What happened / Why / What to do (when anatomy exists); no Retry; submit disabled pending; Cancel resets create fields or edit fields to user/baseline and clears local/state error display via handling new submission with baseline values (or reset key); on error values remain.
- `page.tsx`: sanitize `edit` id (`/^[A-Za-z0-9_-]{1,64}$/`); fetch existing three endpoints; render `PageHeader` unchanged plus success/legacy error banners; Approval coverage panel unchanged content/ids; split layout left New staff account panel (`UserCreateForm`) and selected edit `<Panel id={`user-${user.id}`} title={user.name} aside={<StatusPill .../>}>` with contact line; right Accounts table (name/phone, roles/team, status pill, Edit link) + Before-you-create callouts (Q5) + rules/deactivate panel (row 34). Keep `#new-staff-account` id on create panel. Empty users state message. No delete.

### Teams (`app/(app)/admin/teams`, `lib/teams-admin.ts`, `components/AdminTeamForms.tsx`)
- `TeamFormValues`: `{ name, manager_user_id }`; `TeamFormState` analogous error/values/fieldErrors; `activeManagerOptions(users)`: filter `status === "active"`, label `${name} · ${roleLabel(roles[0])}` when role exists else name, stable order; `managerLabel(team, users)` fallback `No manager` or “Manager assigned”.
- `teams-admin.ts` error mapping: blank name → banner `Enter a team name.` + guidance “The team was not saved — type the name and choose Create team again.”; `VALIDATION_FAILED` with `manager_user_id` field (or message `The manager is not available.`) → `Choose an active user as the team manager.` + guidance “The selected manager is suspended or no longer available. Pick an active user or No manager, then save again.”; generic fallback `The team could not be created.` / `The team could not be saved.`; `FORBIDDEN` plain message.
- `actions.ts`: `createTeamAction(previousState, formData)` / `updateTeamAction(previousState, formData)`; guards `SYSTEM_ADMIN_ROLES`; POST `/v1/teams`, PATCH `/v1/teams/{id}` unchanged; validation/API errors return state with values (no redirect); success `revalidatePath("/admin/teams")` + redirect `/admin/teams?created=1&edit=<id>#team-<id>` / `?updated=1&edit=<id>#team-<id>`.
- `AdminTeamForms.tsx`: controlled forms; manager select receives `managers` active-only options + `No manager` value `""`; Team name/Name required/hints; cancel reset; Save/Create disabled pending; error banner/guidance; team edit shows panel title + member count aside.
- `page.tsx`: fetch teams/users; parse `created/updated/edit`; build managers; selected edit panel via `?edit=<id>` (valid id present in teams) with id `team-<id>`, plus New team panel (id `new-team`); right Teams list cards (name, manager + member count or No manager, Edit team link preserving selection), count meta, “Members are not added here” note; banners strong copy; legacy `?error` fallback banner.

### Service types (`app/(app)/admin/service-types`, `components/ServiceType*`, `ChecklistEditor`, `lib/service-types-admin.ts`)
- `lib/service-types-admin.ts`: add `SERVICE_CODE_RULES` (3 bullet strings) and `serviceTypeValidationSummary(errors)` returning `{ count, message }` counting non-form field keys: singular `Changes not saved — 1 field needs attention. Fix the highlighted field below and save again. Your other edits are kept.`, plural `... fields need attention. Fix the highlighted fields below and save again. Your other edits are kept.` (or generic helper shared).
- `ServiceTypeCreateForm`: add summary banner when `clientErrors`/`state.fieldErrors` non-empty; preview wording `Saved as <code>`; Cancel button resets label/code/checklist/requiresApproval/clientErrors/cleared (keep saved message? clear local errors, don't clear server message unless appropriate); controlled inputs already preserve values.
- `ServiceTypeEditForm`: add summary banner from merged visible field errors (client first, else public server field errors minus `form`); Cancel resets to `baseline` values/errors/cleared and closes any? (not dialog); keep dirty/beforeunload/dialog; saved banner already role=status focus; ensure validation summary hidden when `dirty` cleared? show when errors exist; error association ids stay.
- `ChecklistEditor`: legend `Checklist items`; hint combine `SERVICE_CHECKLIST_HELP` + “Blank rows are ignored.”; preserve all controls/ARIA/limits/preview; render count `N item(s) · max 50`; no API.
- `page.tsx`: add info banner with exact copy; panel aside “Used as visit purpose on tickets”; Code rules help panel/disclosure using constants; keep `<details>` summary structure/metadata and history/reports links; filters/truncation/empty states unchanged.

### Services (`app/(app)/admin/services`, `components/ServiceCatalogue*`, `lib/service-catalogue-admin.ts`)
- `service-catalogue-admin.ts`: add `serviceCatalogueValidationSummary(errors)` same singular/plural copy; export `SERVICE_CATALOGUE_MESSAGES`/helper list for tests (message constants only if useful); ensure validation messages tested: `Enter a service name.`, `Name must be 2-200 characters.`, `Enter a service code.`, `Use 2-40 characters for the service code.`, `Code already exists — choose another.`, `Enter a standard charge.`, `The standard charge is too large.`, `Enter a GST rate.`, `GST rate must be between 0% and 100%.`, `Keep the SAC/HSN code to 20 characters or fewer.`, `Your role cannot manage the Service Master.`, `Keep the description to 2000 characters or fewer.`, saved `<name> created./updated.`.
- `ServiceCatalogueCreateForm`/`EditForm`: add `validation-summary` banner on client/server field errors from helper; add Cancel reset (create clears fields/errors/idempotency key; edit resets to baseline values/errors); preserve controlled values; keep create without Status and edit deactivation dialog/change-impact callout; align field rows (SAC+Status, charge+GST) via existing `.field-row`; saved banner role=status focus (`tabIndex={-1}`) if missing; existing inline errors kept with `aria-describedby`.
- `page.tsx`: add info banner; use `formatInrFromPaise` + `formatGstPercent` in summary instead of raw `rupees` text; keep `<details>` accordion + metadata/History links; keep filters/empty state; tests updated for formatted text.

### Models (`app/(app)/admin/models`, `components/Model*`, `lib/model-admin.ts`)
- `model-admin.ts`: add `modelValidationSummary(errors)` same copy; keep `MODEL_PUBLICATION_ERROR` and message constants; helper `mergedFieldErrors(client, server)` maybe for summary; tests cover exact messages.
- `ModelCreateForm`: `validateModelInput` submit call includes `active: active === "true", website_published: published`; live `modelPublicationWarning(active === "true", published)` displayed inline with stable id/aria-describedby and `aria-invalid`; validation summary uses merged client + server visible errors; controlled values preserved; required markers; label `Website published`; Cancel reset (name initialName? reset to initialName or blank? live prefilled initialName from query; reset to initialName prop/blank per current reset behavior; choose initialName); field-row; no API on invalid; saved banner role=status/focus optional.
- `actions.ts`: create validation includes `active` and `website_published`; update unchanged except any summary-related state; server errors mapped as today (`MODEL_ALREADY_EXISTS`, `FORBIDDEN`, field errors) and returned inline; no API change.
- `ModelEditForm`: summary includes merged client + server field errors; add Cancel reset to baseline; keep publication warning inline, readonly Product code label, deactivation dialog, dirty state; saved banner role=status focus if missing.
- `page.tsx`: panel title `New model`; table columns split `Brand` and `Family` (data-label); preserve search/tabs/filters/edit query `?edit=`, usage, review/audit links, import scope callout; keep subtitle live (see conflicts).

### Role gates / messages (rows 56–58)
- No code change planned beyond tests/message helper verification; keep `domain/access.ts` + `infrastructure/auth.ts` `requireRole` redirect query (`/no-access?required=...`) and `NoAccessPage` Flow 03 copy (Q7). Error helpers map `FORBIDDEN` to module messages; no raw statuses; audit/role re-read verified against backend files/live behavior.

### Migrations / contracts
- DB migrations: none. Backend/OpenAPI changes: none. New dashboard dependencies: none. No new routes.

## 4. Baseline (recorded 2027-01-01, before changes)

- Git: branch `commercial-quotation-workflow-delta`; working tree has many pre-existing uncommitted Flow 03/other dashboard changes and untracked tracker/CSV/`docs/flows/` — all left untouched. Flow 17 directory created only for this plan.
- Docker: `anita-dev-dashboard-1` healthy on `127.0.0.1:3000`; `anita-dev-backend-1` healthy on `127.0.0.1:18010`; `anita-dev-postgres-1` running (local `postgres` also observed on 55432 per earlier check). No changes made to Docker/deploy files.
- Dashboard baseline (all exit 0):
  - `cd dashboard && npm run typecheck` → exit 0
  - `cd dashboard && npm run lint` → exit 0
  - `cd dashboard && npm run test` → exit 0, 131 test files / 992 tests passed (vitest 2.1.8)
  - `cd dashboard && npm run build` → exit 0 (Next.js 15.5.29 production build)
- Backend baseline (environment blocker, not a code failure): pytest could not run in this environment:
  - system `python3` (3.9) → `ModuleNotFoundError: No module named 'pydantic_settings'`
  - `backend/.venv/bin/python` (Python 3.9) → SQLAlchemy `MappedAnnotationError` on `Mapped[str | None]` (venv incompatibility with codebase Python 3.12 annotations)
  - `/opt/homebrew/bin/python3.12 -m pytest` → `No module named pytest`
  - `docker exec anita-dev-backend-1 python -m pytest` → `No module named pytest`
  - Flow 17 plans **no backend/API/DB change**, so backend validation relies on existing live API behavior checks and dashboard tests; if backend pytest is required later, fixing the local Python 3.12 test environment is outside Flow 17 scope and will be raised if blocked.
- Android: not in scope for this web dashboard flow.
- Playwright baseline: not run as part of plan preparation (will be used for live row verification after approval).

## 5. Questions / conflicts / decisions (two options each)

Recommended option is **A** for each unless you choose otherwise.

**Q1 — Should static “Exact messages you may see” / “Outcomes & errors” panels be shipped in the product UI?**
Mockup uses those side panels to communicate validation copy to reviewers; production forms already show messages contextually and many are long lists.
- Option A (recommended): Implement contextual banners/inline errors/guidance and verify exact message catalogues with unit tests/plan evidence; do not ship static message-catalogue panels. Add only useful operational help (code rules, users/teams rules, members note, model edit rules). Smaller, cleaner admin pages.
- Option B: Ship collapsible/static message-list panels on users, teams, service types, services and models exactly as shown in the mockup's side panels. Literal visual parity but adds verbose non-task UI and duplicate copy to maintain.

**Q2 — How should users/teams forms preserve input on validation/API errors?**
Current users/teams actions redirect to `?error=...`; redirect drops all typed form values, conflicting with mockup “Input is always kept”.
- Option A (recommended): Client form components (`AdminUserForms`, `AdminTeamForms`) using `useActionState`; actions return structured error state with submitted values and A24/banner details; successful saves still `redirect(...)` to keep the live redirect-banner pattern. Preserves all values incl. roles/team/status; no API change; update action signatures/tests.
- Option B: Keep action redirects and encode all field values in query params/prefill (phone, name, email, code, team, roles, status). Server-action signature stays `(formData)`, but URLs get long/sensitive-ish and repeated error state/prefill logic is fragile; not recommended.

**Q3 — Users and Teams list/edit interaction: single selected edit card vs all edit panels open?**
Mockup shows accounts table/team cards with each row opening an edit card; currently every user/team renders a full edit panel.
- Option A (recommended): Use a `?edit=<id>#user-<id>` / `?edit=<id>#team-<id>` selected edit card (same pattern as `/admin/models`), with table/card list always visible and Edit links; after create/update redirect to `?created=1&edit=<id>#…` so banner + saved card appear together. `#new-staff-account`/`#new-team` remain stable.
- Option B: Keep all edit panels stacked open below the list/form, and add table/card excerpt links that scroll to each panel anchor. Smaller behavioural change, but page is very long for many users/teams and does not match “row opens its edit card”.

**Q4 — Where should create/update success redirects point?**
- Option A (recommended): Redirect to `/admin/users?created=1&edit=<id>#user-<id>` (and teams equivalent, updated variant for edits) so the banner and saved card/row are both visible. Mockup’s “banner + saved card” pattern preserved; tests assert URL.
- Option B: Keep existing `/admin/users?created=1` / `?updated=1` (teams equivalent) banner-only redirect without selecting the edit card. Less URL change, but saved card/row is not immediately shown as in mockup.

**Q5 — Should the internal PO confirmation note “Accounts user is not in this list” appear in production UI?**
The mockup shows it in “Before you create” because feedback.md confirms the six-role list; it reads like a review question.
- Option A (recommended): Omit that internal confirmation note from production; keep the two operational callouts (role changes apply from next request; keep coverage covered) and keep the live six role options unchanged. PO can supply a permanent sentence if desired.
- Option B: Render the note verbatim in the page callout panel. Literal mockup parity, but exposes an internal design question to end users.

**Q6 — Service types/Services lists: keep `<details>` accordion summaries or convert to tables?**
Mockup shows compact tables; live pages use accessible `<details class="service-type-summary">` inline edit panels with existing G11 tests.
- Option A (recommended): Keep `<details>` accordion list (inline editing, multiple unsaved edits possible) and ensure each summary shows the mockup columns (label/name, code, checklist count/SAC, status, approval/charge/GST) with links; no test churn/loss of inline edit UX.
- Option B: Convert both lists to static tables with separate edit panel selected by query param/button. Closer to mockup table layout, but larger change to existing G11 patterns/tests and multi-panel unsaved-edit behavior.

**Q7 — No-access page wording vs Flow 03 approved copy?**
Mockup step access says “No access. ‘Your account cannot open this page.’ names the required role and the role you have, with Go to your workspace and Sign in with another account.” Current `/no-access` (Flow 03 completed) says “No access to this page” and button “Sign out / switch account”; it already lists current role/allowed role and never reveals records.
- Option A (recommended): Keep Flow 03 page copy/tests unchanged; verify it names required/current roles, offers workspace + sign-out/switch, and reveals no records; document wording difference. Avoids reopening completed Flow 03 rows.
- Option B: Change `/no-access` heading/body/button to exact mockup wording (“No access”, “Your account cannot open this page.”, “Sign in with another account”) and update `NoAccessPage.test.ts` + e2e expectations. Literal copy parity, but touches Flow 03-owned UI/tests.

**Q8 — Should Access rules (rows 56–58) become a live `/admin/access` page?**
Mockup step `access` is a reference frame (“Who can open and change these pages”, crumb “Administration / Access rules”); cover/approval sheet says no new routes.
- Option A (recommended): Do not add a route/nav item; treat rows 56–58 as verification/documentation rows: assert guard/role matrix and message mappers in tests, spot-check live role redirects, keep access rules documented in this plan. Matches scope check.
- Option B: Add a read-only `/admin/access` dashboard page showing the role matrix and helper copy, with nav/route access updates and tests. New route/UI scope not in mockup scope check; extra maintenance surface.

### Conflicts / discrepancies recorded (resolution proposed)
- **Static message catalogues**: mockups show full “Exact messages you may see” panels; see Q1 (recommend contextual UI + tests).
- **Users/teams error preservation vs redirect banner**: current redirect-on-error loses typed values; mockup requires input kept and live redirect banner kept. Resolution: return state on errors, redirect on success (Q2/Q4), no API change.
- **Team manager error copy**: backend `detail` is `The manager is not available.` with field message `Choose an active user as the team manager.`; mockup uses field message + guidance. Resolution: dashboard maps field message + guidance, backend untouched.
- **Phone/name validation copy**: dashboard blank precheck returns `Enter a phone number and a name.`; backend `detail` for invalid phone is `Phone number is not valid.` (field message may be `Phone number must have 7 to 15 digits.`/`Phone number has no digits.`); backend name detail/field is `Enter the user name.`. Resolution: display server `detail`/mapped field copy per row 35/36 without changing backend.
- **Service type duplicate copy**: backend detail `A service type with this code already exists.`; dashboard mapper shows mockup `Code already exists — choose another.`. Resolution: keep mapper contract and test it; no backend edit.
- **Model create validation gap**: `ModelCreateForm` and `createModelAction` currently omit `active`/`website_published` from `validateModelInput`, so inactive+published is only caught by backend; mockup requires inline publish rule on new model. Resolution: pass both fields to existing validator and show live warning (row 53) — no new rule.
- **Model label/preview wording**: mockup `Website published` vs live `Publish to the website`; mockup service code preview `Saved as` vs live `Will be saved as`. Resolution: align labels/preview and update tests (rows 43/52).
- **Live saved patterns differ by module**: users/teams use redirect banners; service types/services/models use inline saved banners. Resolution: preserve each module’s live pattern while showing mockup copy/anchor; no forced pattern change.
- **Service/type lists**: mockup tables vs live `<details>` summaries; see Q6 (recommend summaries matching mockup columns).
- **No-access wording/button**: see Q7 (recommend keep Flow 03 copy).
- **Accounts user role**: backend has accounts role for commercial approvals; Users create/edit role list intentionally has six dashboard roles (no accounts option) — keep live list; PO confirmation item 1 in `feedback.md` remains as confirmation, no new role.
- **Confirmations assumed from feedback.md (live behaviour preserved unless PO says otherwise)**: (1) Accounts user not offered on form (six roles); (2) team manager active-user rule only (no role check); (3) new accounts created active with no status field; (4) service codes normalise lower-case/underscores (`PM-CT-SCAN → pm_ct_scan`); (5) new service has no Status field and starts Active; (6) coverage minimums 2 active normal + 2 active override approvers. If any confirmation changes, plan/scope must be revisited before implementation.

## 6. Approval

Reply with approval (or changes to Q1–Q8 / confirmations). After approval, `APPROVED` will be written to this file (with approved options) and rows 29–58 executed one at a time via `tracker.py`; no code has been changed yet.
