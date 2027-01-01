# Product Owner Review — UX Design Plan (v2.0)

**Reviewer role:** Product Owner (interim TPO)  
**Review date:** 2027-01-01  
**Plan reviewed:** `UIUX_Design_update/UX_Master_Plan_Flowwise_LLM_v2.0.md`  
**Supporting documents reviewed:** `UxDesigner brief/UX_Design_Brief_Anita_Field_Service_v1.0.md`, `01_UIUX_Redesign_Prompt_v1.0.md`, `02_UIUX_Redesign_Plan_v1.0.md`, `UxDesigner brief/sachin_prompt/ux-review-prompt.md`, `ux-review-checklist.md`, `Build5-status-colour-requests.docx`, current dashboard code, current Android code, backend read-only routes/schemas.

## 1. Verdict

**CONDITIONALLY APPROVED.**

The direction, flow-wise structure, scope guardrails and approval gates are
good and aligned with the product. **Do not hand the plan to the mid-level LLM
for execution until the required updates in §3 and decisions in §5 are
completed.** Several findings/Appendix A items are already implemented in the
current codebase (plan was built partly from the older review checklist), and
some product decisions (status colours, terminology, route/menu, role policy)
are still open.

## 2. What is strong in the plan

- **User-task orientation:** flows follow real work (centre approval, centre
  lookup, service tickets, material approval, inventory operations, commercial,
  admin, Android field flows) with one flow per phase and approval gates.
- **Product safety:** confirms irreversible decisions, requires notes for
  return/reject, surfaces the materials-pending completion gate, protects
  destructive actions and status clarity.
- **Strict guardrails:** no API/DB/permission/route/field-name changes, no new
  dependencies, no fake data, sorting/API changes gated on approval.
- **Good definition of done:** accessibility, responsive sizes, states, tests,
  screenshot evidence and self-review rubric for the LLM.
- **Roles and permissions respected:** role-filtered navigation, landing page
  thinking, role-safe links (no dead-ends to "No access").
- **Stakeholder inputs included:** owner review checklist mapped to phases,
  Build5 status colour request, current-issue screenshots.

## 3. Product review comments (required before LLM execution)

| ID | Severity | Finding | Evidence / current code | Required product action |
|---|---|---|---|---|
| PO-01 | **Major** | **Plan/checklist is partly stale vs current code.** Several items listed as to-fix or "Needs backend" already exist. | Current code: `/queue` already has status filters, search `q`, order `oldest/newest`, cursor pagination and status counts (`dashboard/app/(app)/queue/page.tsx`; backend `change_requests.py` accepts `q`, `order`, `cursor`, `counts`). `/centres` already wires `district`, `pin`, `status`, `sort`, `cursor` and backend supports them (`centres/page.tsx`, `centres.py`); only phone search needs backend. Inventory movement page already shows **Stock impact** card with current on-hand, proposed change and projected after approval derived from `/v1/inventory/availability` (`inventory/[id]/page.tsx`, `lib/stock-movement.ts projectedStockOnHand`); reject requires 10–500-char reason (`lib/material-decision.ts`, `MaterialDecisionForm.tsx`, `inventory/[id]/actions.ts`); ticket link is already guarded by `canOpenTicket = hasRole(TICKET_APPROVER_ROLES)`; `formatDateTime` already formats in `Asia/Kolkata` with `formatUtcDateTime`/`utcTimestampTitle` helpers (`lib/format.ts`). Centre approval `DecisionForm` already has confirmation dialogs and duplicate acknowledgement; `MatchList` already shows `scorePercent` and update-specific empty copy. Ticket decision action already requires a note for return/reject (`tickets/[id]/actions.ts`). | Treat **Phase 0 verification as mandatory and blocking**. Update Appendix A and the LLM checklists to reflect actual current status before any LLM session: mark implemented items "Already fixed — do not redesign from scratch" and remove unnecessary backend requests. The plan must instruct the LLM: "if it already exists, only visually align/polish; never rebuild or claim missing." |
| PO-02 | **Major** | **Product decisions needed** before design/implementation (listed in §5). | Status colour values/labels from Build5 are not defined as colours; terminology conflicts (menu "Approvals" vs page "Centre approvals", statuses Pending / Pending Approval / Proposed, "Services" vs "Service types", Android "visits" vs web "tickets"); Login headline is centre-only while product is broader; forgot-password/help; email/phone normalization; implicit `field_visitor` role caption; new dashboard route; Android bottom navigation; inventory_user opening ticket from movement link. | PO must confirm decisions in §5 (or explicitly defer with an accepted interim rule) before Phase 1/2 designs are approved. |
| PO-03 | **Major** | **Scope/priority vs capacity.** Plan includes 11 phases covering all web modules + Android; original review pack only covered 6 web areas. Timeline/budget/team capacity still not provided. | Brief/plan open questions; Phase 6–9 add inventory operations, commercial, master-admin/insight, Android. | Confirm business priority order for rollout: recommended **Phase 0 → 1 → 2 → 3 → 4 → 5** first (core review flows), then 6–9 based on capacity. Define owner and target dates per phase; plan explicitly says no timeline/budget yet — PO must add. |
| PO-04 | **Major** | **Success measures are not measurable enough yet.** | Plan §10 lists generic measures; no baseline exists; usability test not scheduled; no target thresholds. | Adopt measurable acceptance (see §6): e.g., all Blocker/Major findings closed; usability test with ≥5 users per core task success ≥4/5 and improved time-on-task vs Phase 0 baseline; axe zero critical/serious; zero functional regression; PO sign-off per phase. |
| PO-05 | **Minor–Major** | **Missing change management & documentation updates.** Existing User Manual/SOP and Testing manual screenshots/instructions will go stale after terminology, navigation, layout, status changes. | Repo has `User_Manual/`, `Testing_doc_manual/`, `User_Manual/screenshots/web|mobile/` used as references. | Add a Phase 10 deliverable: update user manual/SOP/testing docs/screenshots affected by each flow; release note/communication for role landing/terminology changes; support/training note. |
| PO-06 | **Major** | **Sensitive/real data exposure risk when sharing with LLM/designer.** Screenshots include mobile server tunnel URL and internal screens/data; credentials could be shared separately. | `screenshots/current-issues/mobile-settings-url-keyboard.png` shows trycloudflare URL; user manual screenshots contain internal dev data; plan uses dev tunnel URLs. | Rule: share only test/sample data, never production data or credentials/tunnel URLs with external LLM/designer; previews use **SAMPLE DATA** only; screenshots containing tunnel URL should be redacted/retaken for external sharing if needed. (Dev/test only rule also required.) |
| PO-07 | **Minor** | **Plan hygiene inconsistencies.** | Plan says "39 checklist items" in §1/Appendix B but Appendix B has **41** data rows (5+6+10+4+6+7+1+2 = 41); Phase 0 delivers "Phase 1 samples" which is confusing with Phase 1 sign-in; some actions say "verify" without owner. | Rename Phase 0 sample deliverables to "Phase 0 sample previews"; correct count to 41 (or reconcile with checklist categories); add RACI/owner column for verify items. |
| PO-08 | **Minor** | **LLM reliability assumption.** The plan expects the LLM to read the repo, but a mid-level LLM may not have repo/browser access or may skip deep verification. | Plan §0 instructs reading source files and verifying code; external LLM may only receive the document. | Before handing to the LLM, ensure it has repo access or attach the Phase 0 evidence pack + exact file paths + current screenshots to the prompt; require it to cite evidence for every checklist item and to list "Unverified — needs human" rather than guessing. |

## 4. Truth-check: claims in the plan vs current code

| Plan / old checklist claim | Current code reality | Product decision / correction |
|---|---|---|
| Centre approval queue "no search, sort or paging; oldest-first needs backend" (P3-1/2, A2/A3/A4) | `/queue` already has `status`, `q`, `order=oldest|newest`, `cursor`, `counts`; backend `GET /v1/change-requests` supports them. | **Already fixed** — plan's Phase 2 should focus on layout/ordering/readability/decision safety and confirm old checklist items; do not request backend sort/search for queue. |
| Centre directory "no filters, sorting or paging; district/PIN return nothing" (P4-2) and phone search (P4-1) | `/centres` page already wires `district`, `pin`, `status`, `sort`, `cursor`; backend supports q (name only), district, pin, status, sort, cursor; phone search not supported. | Only **phone search** remains backend item (A1); district/PIN/sort/paging are frontend-existing (verify visual polish). |
| "Movement page no before/after stock" (P6-1/A6) | Inventory detail already shows Stock impact card: current on-hand, change, projected after approval (uses `/v1/inventory/availability`; `projectedStockOnHand`), negative-stock warning, override confirm dialog. | **Already implemented** — verify current layout/copy; remove A6 unless a real gap found. |
| "Reject needs no note or confirmation" (P6-4 / P5-3) | Material reject requires 10–500 char reason client + action; ticket return/reject note validated in `decideTicketAction`. Confirmation dialog exists for centre decisions; ticket reject has note but no separate confirm modal; material reject has validation but no explicit confirm dialog visible in client code. | Keep only missing confirmations/UX (Phase 4/5), decide whether backend should also enforce ticket note (currently `TicketDecision.comment` optional at API level). |
| "Ticket link sends inventory_user to No access" (P6-5/A9) | Inventory detail computes `canOpenTicket = hasRole(TICKET_APPROVER_ROLES)` and guards link. | **Already fixed** — verify across any remaining ticket links; remove A9 or convert to verification. |
| "Dates set no time zone" (across) / A13 | `formatDateTime` already uses `timeZone: "Asia/Kolkata"`; UTC helpers exist (`formatUtcDateTime`, `utcTimestampTitle`). | **Already implemented** — only verify consistent usage/zone label if desired; remove/reclassify A13. |
| "Update request says this looks like a new centre" (P3-5) / "match reasons token overlap 1.00" (P3-7) | `MatchList` already shows percent score (`scorePercent`) and update-specific copy when no matches. Backend `reasons` strings may still contain raw tokens. | Verify; remaining work is human-readable reasons + side-by-side duplicate comparison; update design brief accordingly. |
| "No confirmation on approve/reject in centre approval" (P3-4) | `DecisionForm.tsx` already has confirmation dialog copy for approve/return/reject/link duplicate/reject duplicate and duplicate acknowledgement. | **Already fixed** — Phase 2 should validate UX flows, not rebuild. |
| "No overview page/pending count"; role landings No access (P1-1/P1-2) | `ROLE_HOME` maps roles; `NAV_LINKS` role-filtered; layout fetches queue/equipment/inventory/notification pending counts for sidebar badges. | Already improved — verify current role matrix and preserve badges; plan's role table matches code. |
| No-access "Sign in with another account" returns No access (P2-1) | Confirmed still open: no-access links `<Link href="/login">`; LoginPage redirects an existing session to `/queue` (not logout); only sidebar `logoutAction` clears cookie. | Fix in Phase 1: no-access switch-account must call logout action (server action) then redirect to `/login`; consider login page redirect to `homeRouteForRoles` (currently hard-coded `/queue`). |
| Login wrong password clears phone / no show-hide / no forgot password / centre-only headline (P2-2/5) | Confirmed open: inputs have no `defaultValue`; error via query; `type="password"` with no toggle; headline "Every service visit starts with a verified centre"; placeholder only +91. | Phase 1 design fixes; forgot password = help copy unless feature approved. |
| 404 bare page (P2-4) | No `not-found.tsx` in `dashboard/app`. | Phase 1 add branded 404; verify Next app router behaviour. |
| No top bar/breadcrumbs | Confirmed: `(app)/layout.tsx` = skip link + sidebar + `<main>`; `PageHeader` = title/subtitle/meta only. | Phase 1 design valid; implement sidebar/topbar/breadcrumb carefully with role-safe links. |
| Visits/equipment links on centre detail (P4-3/A7) | Backend already supports `/v1/tickets?centre_id=`, `/v1/equipment?centre_id=`, `/v1/change-requests?centre_id=`, audit query; centre detail currently links audit/change requests but not visits/equipment. | Likely **frontend-only**; verify filters/role gates before design. |
| Sorting "every table across all records" | Only `/centres` has server sort (`DataTable` + `GET /v1/centres` allow-list); other tables lack generic sort params; tickets list lacks search/sort; many bespoke tables. | Keep backend approval gate A14; prioritise sorting after core flows; do not promise universal sort in early phases. |

## 5. Product decisions required (PO)

| # | Decision | Options / recommendation |
|---|---|---|
| D1 | **Status colour matrix & labels** (Build5) | Approve explicit status→tone mapping and canonical names. Recommendation: green = Approved/Completed/Active/In stock/Sent; amber = Pending/Pending approval/Below minimum/Returned? (decide returned); red = Rejected/Failed/Out of stock/Variance; neutral = Draft/Inactive/Non-active/Not counted; info = Issued/Inventory verified/In progress? (confirm). Keep existing status names map (`StatusPill.tsx`) or adjust copy; never colour alone. |
| D2 | **User-facing terminology** | Use "Centre approvals", "Service tickets" (confirm vs "visits"), "Service types" vs "Services (billable catalogue)"; status labels `Pending approval`, `Approved`, `In progress`, `Returned`, `Rejected`, `Completed`, `Cancelled`; approve glossary. |
| D3 | **Forgot password / help on login** | Recommend help text ("Contact administrator") only; a real reset flow is a new backend feature → defer to product backlog unless approved. |
| D4 | **Phone normalization** | Decide if UK-without-+44 / 10-11 digit heuristic fix is in scope (Needs backend A5); interim: clear format hint. |
| D5 | **Implicit `field_visitor` role caption** | Decide whether self-registered/CLI accounts should keep implicit field_visitor or strip/display differently (A10); affects user trust/role clarity. |
| D6 | **Accounts role pages** | Confirm accounts role uses commercial approvals/register/finance export; update any role docs/training. |
| D7 | **Admin Dashboard route** | Recommendation: no new route in this redesign; use existing role landings + pending counts (A15 deferred). If approved later, requires role-gate design. |
| D8 | **Android bottom navigation** | Recommend approve bottom navigation for existing destinations only after user test/preview; no new destinations; plan A16. |
| D9 | **inventory_user opening ticket from material** | Product/security decision: keep link hidden/plain reference (current code) or grant view permission; not a design-only change. |
| D10 | **Backend search/sort scope** | Approve only genuinely missing items: centres phone search, tickets search/oldest sort/paging gaps, inventory material/queue searches not already supported, table sort APIs; do not duplicate existing queue/centres features. |
| D11 | **Priority & timeline** | Confirm Phase 0–5 first, then 6–9; agree timeline/budget and PO sign-off owner per phase. |
| D12 | **Usability test & baseline** | Approve ≥5 users × core tasks before/after protocol and success thresholds (§6). |

## 6. Product acceptance criteria / measures of success

- Phase 0: all 41 checklist findings verified on current code with evidence
  (Fixed/Open/Needs backend/Decision); approved design tokens, status matrix,
  glossary and sample previews; baseline usability scores recorded.
- Every phase: no Blocker/Major findings left unresolved before moving on; PO
  approves designs and then implementation.
- Core task usability test (≥5 users, e.g., manager approves a centre,
  approves a ticket, inventory decides a movement, user finds a centre,
  engineer raises a ticket and completes visit): ≥4/5 success per task and
  time-on-task improvement vs baseline; ease score improvement.
- Accessibility: axe zero critical/serious; keyboard path works; status never
  colour-only; 48dp touch targets on Android.
- No functionality regression: existing web unit tests/playwright/e2e pass
  (updated only where markup selectors change), Android build + unit tests pass,
  backend/contracts untouched unless approved; existing role permissions intact.
- Documentation: User Manual/SOP/testing docs updated for changed screens and
  terminology; support handover notes ready.

## 7. Phase-wise PO comments

| Phase | PO decision | Comment |
|---|---|---|
| Phase 0 — Verify & design system | **Approve with conditions** | Must produce the current-code verification matrix first and update Appendix A before LLM sessions; approve status matrix/glossary/sample previews. |
| Phase 1 — Sign in/access/shell | **Approve** | High priority; fix no-access/logout redirect bug, login input retention, 404, header/breadcrumbs, role landings. Forgot-password stays help text unless approved. |
| Phase 2 — Centre approval | **Approve** | Priority. Many safety features already implemented (confirmation dialogs, search/order/cursor); focus on layout/ordering/duplicate compare/updates; do not duplicate backend work. |
| Phase 3 — Centre directory | **Approve** | District/PIN filters/sort/paging already exist; verify + polish; phone search is A1 backend if approved; add related links if APIs support. |
| Phase 4 — Service tickets | **Approve** | Priority; unify terminology/stepper/gate; confirmations for reject; materials links role-safe; search/sort/oldest backend if approved. |
| Phase 5 — Materials & stock approval | **Approve** | Priority; stock impact/before-after, reject reason validation and role-safe ticket link already exist — validate UX/polish; reject confirmation and history entry improvements remain. |
| Phase 6 — Inventory operations | **Approve (secondary)** | After core flows; form/table consistency; no new features; sorting API approval. |
| Phase 7 — Commercial | **Approve (secondary)** | After core flows; preserve pricing/GST/masking; status mapping; sorting approval. |
| Phase 8 — Master data/admin/insight | **Approve (secondary)** | Fix service-types overlap/teams layout; consistent forms/statuses; status colour mapping; no new routes. |
| Phase 9 — Android | **Approve as separate track** | After web core or in parallel with capacity; fix My tickets loading and settings keyboard; bottom-nav approval D8; preserve offline/OIDC/navigation. |
| Phase 10 — Synthesis/testing/rollout | **Approve** | Include documentation updates, ≥5-user usability test, accessibility audit, regression gates, PO sign-off. |

## 8. Other reviewers needed before implementation (not performed here)

The Product Owner review cannot alone approve implementation. Recommend
obtaining these reviews (some before Phase 0 sample approval, some before
backend work / Phase 2):

1. **Security / RBAC & Identity lead** — role gates, no-access/logout/session
   redirect behaviour, role caption policy, links visibility, BFF identity and
   record-scope concerns (see `CLAUDE.md` AUD-01/AUD-02), pricing masking in
   previews, external LLM/data-sharing/privacy of screenshots.
2. **Backend/API lead & contract owner** — Appendix A backend items
   (phone search, ticket/inventory search/sort/paging, sorting keyset APIs),
   OpenAPI/contracts/registry updates, permissions, indexes/performance,
   audit/idempotency.
3. **QA / Test lead** — regression strategy for existing unit/playwright/axe
   suites, test data/reset plan, Android test plan, usability-test scripts and
   acceptance evidence.
4. **Accessibility specialist** — WCAG 2.2 AA review of designs (contrast,
   focus, aria, status colour+icon+text, touch targets, keyboard).
5. **Android tech lead** — Phase 9 feasibility, Material 3/Manrope component
   approach, bottom-nav navigation change, edge-to-edge/keyboard/safe areas,
   offline/sync/OIDC regressions.
6. **DevOps / Platform** — no new dependencies/pipelines, preview file
   handling, testing-instance sync, performance of added CSS/SSR fetches.
7. **Business operations representatives** (reporting manager, inventory user,
   accounts, master data admin) — confirm terminology, status colours, role
   landings and workflow labels via the ≥5-user usability test.

**PO sign-off:** Conditional approval granted subject to PO-01 to PO-07
updates and decisions D1–D12 being recorded before the relevant phase is
handed to the LLM/designer/developer.
