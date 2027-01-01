# UX Designer Response to Reviews — UX Design Plan (v2.1)

**Responder role:** UX Designer (end-user advocate for field engineers and office users)  
**Response date:** 2027-01-01  
**Reviews answered:**
- `Reviews/01_Product_Owner_Review_UX_Design_Plan_v1.0.md` (PO-01…PO-08, D1–D12)
- `Reviews/02_Product_Architect_Review_UX_Design_Plan_v1.0.md` (AR-01…AR-12)
- `Reviews/03_Android_Tech_Lead_Review_UX_Design_Plan_v1.0.md` (AT-01…AT-12)

**Updated plan produced:** `UX_Master_Plan_Flowwise_LLM_v2.1.md` (v2.0 kept for history and marked superseded)  
**Status:** No implementation started. No live web, Android or backend code changed. This response and v2.1 are shared for reviewer/PO confirmation before Phase 0 design work begins.

---

## 1. How the reviews were assessed (end-user lens)

Every comment was judged against one question: **does accepting it protect or improve the end user's ability to finish their work safely on the device they actually use?**

- **Accepted** when it prevents regression, protects data/privacy, improves safety, accessibility or clarity, or corrects a factual error in the plan.
- **Partially accepted / boundary set** when the intent is right but ownership, scope or implementation risk belongs elsewhere (PO policy, Security, Backend, Android dev) or when a blanket change would add risk without a matching user benefit.
- **Not accommodated as-is** when it is product/security policy (not a UX decision), is outside visual/UX scope (new routes, new backends, navigation architecture), or would put reliability at risk for field users. Each is explained in §3 with what the owner must do instead.
- Where the reviewer themselves must correct or supply something for UX to succeed (decisions, colours, labels, test task names, sanitised evidence), it is listed in §4.

---

## 2. Point-by-point disposition

### 2.1 Product Owner review

| ID | Disposition | Reason / what v2.1 does | Owner next step |
|---|---|---|---|
| PO-01 | **Accepted** | Already-fixed features must not be rebuilt — protects users from regressions and keeps the redesign focused on real gaps. v2.1 adds §2.6 "Already implemented — preserve/verify/polish", prefilled Appendix B (41 rows) and corrected Appendix A (A6/A9/A13 resolved; A2/A3/A4 narrowed; A7 FE-only). Phase 0 is a blocking verification gate with evidence. LLM rule added: "if it already exists, only visually align/polish; never rebuild or claim missing." | PO/Architect to confirm any prefilled status changed by Phase 0 evidence. |
| PO-02 | **Accepted as PO decision gate (not a UX decision)** | UX will not guess product/security policy. v2.1 lists D1–D12, marks proposed copy/colours "pending PO decision", and lets Phase 0 design proceed with clearly labelled proposals; Phase 1/2 approvals stay gated on D1/D2/D3/D5. UX recommendations are given for D1 (Returned = amber, In progress = info), D2 (glossary + non-centre-only login headline), D3 (help copy only), D7 (no new admin route), D8/A16 (preview then decide). | **PO to confirm D1–D12** (see §4.1). |
| PO-03 | **Partially accepted** | Rollout order **Phase 0→1→2→3→4→5 first, then 6–9** is adopted as the recommended sequence. Effort is sized per screen. **Timeline, budget, team capacity and phase sign-off owner are not UX design inputs** — the UX designer cannot invent dates or staffing; the plan will not pretend otherwise. | **PO/project management to supply** priority confirmation, capacity, timeline and sign-off owner (D11). |
| PO-04 | **Partially accepted** | Measurable acceptance is added (all Blocker/Major closed; ≥4/5 task success target; time-on-task/ease improvement; axe zero critical/serious + manual checks; zero functional regression; docs updated; PO sign-off). **Real-user baseline and validation require participants** — UX supplies tasks, scripts, scoring sheet and reports actuals honestly; **recruiting/consenting ≥5 real users, scheduling sessions and approving final thresholds are PO/operations responsibilities.** Small-sample results are formative, not statistical proof; design cannot guarantee time savings before it is tested. | **PO to schedule users, approve thresholds and own go/no-go** (D12). |
| PO-05 | **Accepted** | Phase 10 adds a **documentation change pack** (User Manual/SOP/Testing manual pages + screenshots affected by labels/layout/navigation/status/Android changes, with proposed updated copy). Content/screenshot preparation is UX; publishing, training and release communication are PO/ops. | **PO/ops to name doc owners** and approve release communication. |
| PO-06 | **Accepted** | Privacy rule is now in §0.1, system prompt, output contract, Phase 0, §8 and DoD: no production/real records, credentials, tokens or tunnel URLs in previews/prompts; SAMPLE DATA only; neutral example URL. **Existing screenshots that already show a tunnel URL (e.g., `mobile-settings-url-keyboard.png`) must be redacted/retaken by the owner/DevOps before external sharing** — UX cannot un-share existing files; the keyboard defect can be shown with a neutral URL. | **Owner/DevOps to redact/retake** screenshots and supply a sanitised evidence pack for external LLM use. |
| PO-07 | **Accepted** | Fixed: 41 checklist rows (not 39), "Phase 0 sample previews" naming, owners column added in Appendix A and Appendix B. | — |
| PO-08 | **Accepted** | LLM must cite evidence per claim or mark **"Unverified — needs human"**; no guessing. If the LLM has no repo access, it works only from the Phase 0 evidence pack. **Supplying repo access or the sanitised evidence pack is a project-owner/DevOps task**, not something the plan can self-provision. | **Owner/DevOps to provide repo access or evidence pack** before handing to an external LLM. |

### 2.2 Product Owner decisions D1–D12 (needed from PO for UX to succeed)

| # | UX feedback / recommendation | What PO must provide |
|---|---|---|
| D1 | Status colours/names: keep colour + icon + text; recommend **Returned = amber** (engineer must act; recoverable, not terminal failure like Rejected) and **In progress = info/primary** (healthy active state). Build5 has names but no colour values. | Explicit status→tone/icon mapping and canonical names; confirm Returned and In progress. |
| D2 | Approve glossary: "Centre approvals", "Service tickets", "Service types" vs "Services (catalogue)", status labels; replace centre-only login headline with whole-console wording (e.g., covering centre approvals, service tickets, inventory, commercial — exact copy to be approved in Phase 1 preview); Android keeps role-specific "My tickets" / "Ticket queue" titles. | Approved glossary + canonical role display names (also needed for Android `roleLabel`). |
| D3 | Recommend **help copy only** ("Contact your administrator") on login; a real reset flow is a new backend feature → product backlog, not this redesign. | Confirm help-copy approach or approve reset feature separately. |
| D4 | Interim clear format hint on login; UK-without-+44/India heuristic is backend/validation work A5. | Confirm if A5 is in scope. |
| D5 | Display whatever role is true; implicit `field_visitor` caption is identity policy, not UX. | Policy decision with Security/RBAC (A10). |
| D6 | UX reflects `domain/access.ts`; accounts role landing uses commercial approvals/register/finance export. | Confirm accounts role pages + role docs/training. |
| D7 | Recommend **no new Admin Dashboard route** in this redesign; use existing role landings with existing pending data. New route = scope creep and permission design. | Confirm A15 decision. |
| D8 / A16 | Bottom nav can help one-handed field use, but it is a structural navigation change. UX will show a gated concept preview (Home, Tickets, Proposals, Settings only) for decision; validate with field users before build. | PO + Android Tech Lead decide after preview. |
| D9 | Current code already hides ticket links from `inventory_user` (`canOpenTicket`). Changing access is a security/permission decision, not UX. | Confirm keep-hidden (recommended) or approve permission change with Security. |
| D10 | Approve only genuine gaps: A1 centre phone search; A2 search for tickets/inventory (queue already has search); A3 sort for tickets/inventory (queue oldest-first and centres sort already exist); A14 remaining table sort via backend contract. Do not duplicate queue/centres work. | Prioritised approved list for Backend lead. |
| D11 | Sequence 0→5 first, then 6–9. Timeline, budget, capacity, phase owners are PO/project management. | Confirm priority, timeline, budget, sign-off owner. |
| D12 | UX provides usability tasks, scripts, scoring sheet and reports results; PO schedules ≥5 real users, consents them and approves thresholds. | Approve protocol, participants, thresholds. |

### 2.3 Product / Solution Architect review

| ID | Disposition | Reason / what v2.1 does | Owner next step |
|---|---|---|---|
| AR-01 | **Accepted** | §2.6 + prefilled Appendix A/B + Phase 0 evidence gate as PO-01. No rebuilding; no unnecessary backend requests. | Backend lead confirms genuine gaps A1/A2/A3/A8/A14. |
| AR-02 | **Accepted (UX rules) / Backend-owned contract** | v2.1 accepts: sort arrows only on server-sortable columns; never fake full-table sort from loaded page; existing `order`/`CENTRE_SORTS` remain; keyset cursor + tie-breaker; NULL/text/date ordering; reset cursor on sort change; `aria-sort`/keyboard; contract-first with OpenAPI/registry/tests/indexes. **Backend contract, indexes, OpenAPI and endpoint implementation are Backend lead + Architect work**; UX only states which columns users need sorted, and only after approval. | Backend lead + Architect to write mini-specs for approved A1/A2/A3/A14, contract updates, indexes. |
| AR-03 | **Partially accepted (intent accepted; mechanics are FE/Architect choice)** | Accepted: `:root` semantic tokens alongside existing, no removal until migrated, namespaced/scoped classes, deliberate fix of `.empty` collision, preserve `aria-*`/`data-testid`/DOM semantics, no new CSS frameworks/deps, previews standalone, run checks/CSS size watch. **UX does not prescribe the CSS class-naming/refactor mechanics** — that is frontend implementation; UX owns tokens/visual specs and requires no visual regression/global collision. | Frontend/Architect to choose namespacing and isolation approach; confirm `.empty` fix plan. |
| AR-04 | **Accepted with UX refinement** | Accepted: no new blocking layout fetches; breadcrumbs from a single `ROUTE_ACCESS`-derived map; server `requireRole` stays authoritative; keep skip-link/main/landmarks/`h1`; add branded `not-found.tsx`; fix no-access/logout loop and login redirect via `homeRouteForRoles`; preserve OIDC. **UX refinement:** when an ancestor is not openable by the current role, show it as a **plain-text crumb** (not a link, not removed) so users keep position context without hitting No access. Auth/session redirect edits need Security/RBAC review before implementation. | Security/RBAC review of Phase 1 auth fixes; FE implements `not-found.tsx` + route map. |
| AR-05 | **Accepted** | Preserve action signatures/endpoints/payloads/redirects/revalidate/idempotency/permissions; client validation earlier (inline return/reject note, reject confirm modal, show/hide password) without weakening server; login retention via client state/`defaultValue` from `searchParams`, OIDC preserved; confirm dialog focus management, pending/disabled, scroll-to-first-error, typed text preserved, hidden fields intact, `data-testid` preserved. Added to §4.0 and phase tables. | FE to keep server authoritative; backend note-enforcement policy decided by PO/Backend/Security. |
| AR-06 | **Accepted** | No dead links; conditional role-based rendering, never hidden CSS; no permission/role-gate changes in redesign (A9/A10 need Security/RBAC + PO); BFF AUD-01/AUD-02/DISC-032/T-03 are tracked security items outside UI scope — flagged to Security lead, not "fixed" in UI; previews SAMPLE DATA/no secrets/tunnel URLs. | Security/RBAC lead to own BFF issues and permission decisions. |
| AR-07 | **Accepted** | §2.6 "Already implemented — preserve/verify/polish" added; phase tables rewritten in verify/polish language; existing components/format helpers/nav preserved. | FE verify evidence in Phase 0. |
| AR-08 | **Accepted, with factual correction** | Plan v2.1 accepts: no ViewModel/repository/API/offline changes; Material 3 `NavigationBar` existing dep only; existing destinations; dark theme/Manrope/48dp/insets; state-level My tickets fix; build/test gates. **Correction: current `MainActivity.kt` has 23 routes, not 22** (lines 148–457); Login/Loading are outside NavHost. Full details are in AT responses and Phase 9 rewrite. | Architect to correct AR-08 route count; Android Tech Lead to confirm A16 scope. |
| AR-09 | **Accepted** | Verification gates added; evidence log added; preview files standalone under `previews/`; rollback/commit-per-flow is developer workflow (not design-phase LLM). Android exact test task to be confirmed by Android lead. | Android lead confirms `:app:testDebugUnitTest`; QA lead confirms evidence template. |
| AR-10 | **Accepted** | Backend mini-spec requirement, additive-only responses, existing conventions, masking, contract-first §4.0; already-present items removed/reclassified; genuine gaps remain approval-gated. | Backend lead to own mini-specs; PO to approve scope. |
| AR-11 | **Accepted** | No extra blocking layout API calls; SSR-first, lean CSS, bounded related-record fetches; pagination not full client loads; static previews; privacy. | FE/DevOps verify bundle/CSS/API counts. |
| AR-12 | **Accepted** | 41 rows fixed; "Phase 0 sample previews" naming fixed; evidence pack/`Unverified — needs human` rule; "do not trust Appendix A statuses as facts"; preview format/privacy clarified. | Owner/DevOps to provide evidence pack/repo access if LLM external. |

### 2.4 Android Tech Lead review

| ID | Disposition | Reason / what v2.1 does | Owner next step |
|---|---|---|---|
| AT-01 | **Accepted** | §2.5 rewritten: 23 composable routes, Login/Loading outside NavHost, barcode embedded in `MaterialScreen`, no notifications/history (A18 out of scope; empty `feature:*`/`core:navigation`/`core:notifications` scaffolds), legacy unrouted screens out of scope. Phase 9 diagram corrected. | Android lead confirms no other hidden routes/screens. |
| AT-02 | **Accepted** | Bottom nav (A16) stays Decision; candidate existing destinations only (Home, Tickets, Proposals, Settings); 9A concept preview labelled "pending A16"; implementation as separate structural task with back-stack/OIDC/Activity-ViewModel/role-title/inset criteria; no bottom nav in 9A if A16 not approved. | PO + Android Tech Lead to decide A16 after preview/usability check; Android lead to estimate structural task. |
| AT-03 | **Accepted** | Shared keyboard-safe/inset pattern in `AnitaComponents.kt` (Compose foundation only: `imePadding`, scroll, `bringIntoViewRequester`, no double nav-bar insets, no new deps) applied to Login/Settings in 9A and rolled to forms in 9B–9D; keyboard-open 360dp light/dark screenshots as acceptance; `CaptureScreen` insets preserved/verified. | Android dev confirms implementation in shared component; QA/Android lead defines emulator matrix. |
| AT-04 | **Partially accepted (state contract accepted; timeout value is Android dev's)** | Accepted: full state matrix for `TicketsScreen` (initial loading with label; slow-network hint + Retry/Refresh; error + Retry using `userMessage()`; empty; refresh-with-existing-list error banner; offline existing messaging); root-cause note (state reset only on success/failure, bare spinner, OkHttp 10s/60s/30s, `LaunchedEffect(Unit)` reload); no Room cache invention; preserve approver "Ticket queue" vs field "My tickets"; no Android sort unless A17. **Not specified by UX:** a hard-coded timeout number — field networks vary; UX specifies the feedback states, **Android dev/lead decides the slow-load threshold/timeout and confirms feasibility**; copy must not promise a duration until agreed. | Android dev confirms threshold + timeout/cancellation behaviour; UX finalises hint copy after confirmation. |
| AT-05 | **Partially accepted (component-local token fix; no global `AnitaShapes` rewrite in 9A)** | Accepted: token map light/dark; resolve gradient/radius conflict; `StatusPill` icon+text using `material-icons-core` only (no extended dependency); Manrope, BrandMark, dark theme preserved; contrast AA. **Decision:** `HeroCard` becomes flat/subtly tinted with **12dp** corner and `AnitaCard` radius becomes **12dp component-locally** (no decorative gradient); **existing Material 3 field/button/dialog/sheet shapes from `AnitaTheme` (10/14/20/28dp scale) stay as a documented exception** until a separate full-app audit. Reason: changing global `AnitaShapes` affects all 23 routes, dialogs and fields; the end-user benefit of tighter radii everywhere is marginal compared with the regression risk to layouts and focus/keyboard work. | Android lead to confirm component-local radius change + core icon availability; revisit global shape audit as separate task if desired. |
| AT-06 | **Accepted** | Login/Settings constraints added: show/hide password local state only (48dp accessible label; text toggle/existing core icon, no new icon dep); preserve `EndpointValidator` HTTPS/host rules, OIDC branch, connection test states, no secrets; sign-out stays current unless confirmation approved; role labels follow PO D2. | PO D2 supplies canonical role names; Android dev updates `roleLabel` display map after decision. |
| AT-07 | **Accepted** | "Do not change" runtime list added to Phase 9 guardrails (ViewModels, data/API, Room, `SyncWorker`, DataStore, OCR/ML Kit, CameraX, location, barcode, PDF, OIDC/EndpointValidator, manifest/Gradle/routes); OCR stages map only to existing state; replacement-evidence UI (Completion/Material) is existing code to polish only; CaptureScreen inset/camera alignment verified. | Android lead to confirm state names for OCR stages if unsure. |
| AT-08 | **Accepted** | Phase 9 tables list exact files + composables + line entry points; legacy unrouted screens (`HomeScreen`, `ReviewScreen`, `VisitDetailScreen`, `EditVisitScreen`) out of scope; no migration into empty `feature:*` modules; no Gradle changes. | Android lead to confirm legacy screens are unused and schedule cleanup as separate task. |
| AT-09 | **Accepted** | 9A–9E rewritten with acceptance criteria; Android sort removed/gated on A17; 9E trimmed; flow diagram corrected (Login → Home; Settings via Home gear; no notifications/history). | PO + Android lead to decide A17 (recommend defer). |
| AT-10 | **Accepted** | Exact Android commands added (`cd android`; `.\gradlew.bat :app:assembleDebug`; `.\gradlew.bat :app:testDebugUnitTest`), 20 JVM tests/no `androidTest` noted, no new test/instrumentation deps without approval (A19), manual emulator checklist added. | Android lead to confirm exact Gradle unit-test task name and emulator availability. |
| AT-11 | **Accepted** | ≥48dp for buttons/TextButtons/tabs/retry/show-hide etc.; `StatusPill` truncation at large font scale; TalkBack labels; dark contrast; error focus/announcement; no colour-only status; no new accessibility libs. | Android dev/FE verify per screen; accessibility specialist reviews previews before Phase 0 sign-off. |
| AT-12 | **Accepted** | Phase 0 mobile sample shows current Home without bottom nav + separately labelled "bottom-nav concept — pending A16" variant (or defers if A16 rejected); Android design-system sheet added (light/dark swatches, typography, StatusPill variants, button/field states, 360dp + keyboard frame); ViewModel/data files added to reading list. | Android lead reviews Phase 0 token sheet. |

---

## 3. Points not accommodated as-is, with reasons and owner actions

These are deliberate boundaries, not ignored comments. None compromises the end user.

| # | Comment | What is not accommodated | Reason (end-user / responsibility) | What the owner must do instead |
|---|---|---|---|---|
| 1 | PO-03 / D11 | UX plan defining timeline, budget, team capacity and dates | UX cannot commit engineering capacity/budget; invented dates would mislead planning. The plan gives priority order and effort sizing only. | PO/project management sets priority, timeline, budget, capacity and phase sign-off owner. |
| 2 | PO-04 / D12 | UX alone running the real-user baseline/validation and guaranteeing improvement thresholds | Baseline and after-tests need ≥5 real users, consent, scheduling and access to the current app — PO/operations own participants and go/no-go. UX supplies tasks, script, scoring; results are reported honestly, not assumed. | PO schedules users/consents, approves thresholds, owns interpretation; UX provides instruments. |
| 3 | AR-03 | UX prescribing frontend CSS class-naming/refactoring mechanics | Implementation mechanics belong to FE/Architect; UX specifies tokens, visual outcomes and no-regression constraints (no global collisions, preserve `aria-*`/`data-testid`). | FE/Architect chooses namespacing/isolation and `.empty` fix plan; reviews with UX on visual outcome. |
| 4 | AR-08 / AT-02 | Implementing bottom navigation inside the visual redesign / 9A | Navigation rebuild touches simple back behaviour, OIDC deep-link return, Activity-scoped drafts and role titles. For a field engineer, a broken Back button or lost draft is worse than no bottom bar. A16 is pending; preview first. | PO + Android lead decide A16 after concept preview; Android lead runs separate structural task with back-stack/OIDC/ViewModel/inset acceptance. |
| 5 | AT-05 | Rewriting global `AnitaShapes` / all radii in 9A | Global shape tokens affect every card, field, dialog and sheet across 23 routes; risk of clipping/keyboard regressions for marginal user benefit. Cards/HeroCard are fixed component-locally (12dp, flat); small controls keep Material 3 shapes as a documented exception. | Android lead confirms component-local change; if full radius consistency is still desired, schedule a separate full-app token audit with before/after evidence. |
| 6 | AT-04 | UX specifying a fixed timeout/slow-load threshold number | Correct timeout/threshold is an implementation/network decision; a wrong constant would show false errors for field users on slow mobile networks. UX defines states and feedback; Android dev sets threshold after testing. | Android dev/lead confirms threshold, timeout/cancellation fix; UX then finalises the hint copy without promising a duration. |
| 7 | AT-09 / A17 | Android list sorting in Phase 9 | Android APIs only send `limit` (and `requester_phone` for proposals); sorting the loaded page of ≤50 tickets/proposals would mislead users into thinking it is all records. Sorting is the only allowed new feature and must be genuine/approved. | Defer A17; if PO insists later, either approve backend sort params (A14) or explicitly approve client-side-only sort with a clear "loaded items only" label. |
| 8 | AT-01 / A18 | Android notifications/history design | No routes/screens/state exist; empty `feature:notifications`/`feature:history` modules are scaffolds. Creating them is a new feature, not a visual redesign. | Product backlog/feature approval if wanted later; not part of this UX redesign. |
| 9 | PO-02 D1–D10 | UX deciding status colours, glossary, security/permission policies, password reset feature, admin route, backend scope | These are product/security/backend policy decisions. UX proposed recommendations and interim rules, but cannot approve policy on the PO's or Security's behalf. | PO decisions D1–D12 + Security/RBAC for A9/A10 and auth fixes; Backend lead for A1/A2/A3/A14. |
| 10 | PO-06 | UX un-sharing existing screenshots that already contain a tunnel URL | UX can set the rule and avoid adding new ones, but existing repo screenshots and any externally shared copies must be redacted/retaken by the owner/DevOps. | Owner/DevOps redacts/retakes before external sharing; provide sanitised evidence pack. |

---

## 4. What reviewers/owners must do for UX design to succeed

### 4.1 Product Owner

1. Confirm **D1** status→tone/icon mapping (especially Returned = amber, In progress = info/primary) and canonical status names.
2. Confirm **D2** glossary and canonical role display names (needed on web and Android `roleLabel`); approve or revise the broader login headline in Phase 1 preview.
3. Confirm **D3** forgot-password (recommend help copy only), **D4** phone normalization scope (A5), **D5/A10** implicit `field_visitor` policy with Security, **D6** accounts role pages.
4. Confirm **D7/A15** (recommend no new Admin Dashboard route), **D9** (recommend keep ticket link hidden for `inventory_user`), **D10** backend scope priority (A1/A2/A3/A14), **D8/A16** after the gated concept preview.
5. Supply **D11** priority confirmation/timeline/budget/capacity and phase sign-off owner.
6. Supply **D12** participants for ≥5-user baseline and after-usability sessions; approve thresholds.
7. Confirm documentation owners for the Phase 10 docs change pack.
8. Provide repo access or a sanitised evidence pack for the LLM; confirm no production data/credentials/tunnel URLs are shared externally.

### 4.2 Product / Solution Architect

1. Correct the route count in AR-08 (23 routes, not 22); brief references if any.
2. Own backend mini-specs, contracts/OpenAPI/registry updates, indexes and key-set cursor design for any approved A1/A2/A3/A14 item; confirm with PO before LLM designs sort/search promises.
3. Confirm frontend ownership of CSS token/class isolation mechanics (§4.0).
4. Confirm BFF/session findings (AUD-01/AUD-02, DISC-032/T-03) remain tracked with Security and are not UX blockers.
5. Review §4.0 guardrails as the implementation baseline after design approval.

### 4.3 Android Tech Lead

1. Confirm the exact Gradle unit-test task (`.\gradlew.bat :app:testDebugUnitTest`) and emulator/build availability for Phase 9 evidence.
2. Confirm the slow-load threshold/timeout/cancellation fix approach for My tickets (AT-04) and reply with the threshold so UX copy can be finalised.
3. Confirm legacy unrouted screens (`HomeScreen`, `ReviewScreen`, `VisitDetailScreen`, `EditVisitScreen`) are unused and schedule any cleanup separately.
4. Confirm which status/content icons exist in `material-icons-core` (else text/existing drawable fallback); confirm component-local `AnitaCard`/`HeroCard` 12dp radius change.
5. After PO D2, provide canonical role display names so `roleLabel` in `SettingsScreen.kt` can be updated (display mapping only).
6. Confirm A16 destination set and structural implementation estimate after the 9A concept preview; confirm `NavigationBar` insets approach.
7. Confirm no screen migration into empty `feature:*` modules and no Compose/test dependency changes (A19).

### 4.4 Other review gates (per PO/Architect reviewer lists — implementation gates, not blockers for this plan review)

The user confirmed only the Android Tech Lead review was needed for this version of the design plan. The PO/Architect lists of other reviewers are accepted as **implementation gates**; PO decides scheduling:

- **Security / RBAC & Identity lead:** before Phase 1 auth-related implementation (no-access switch-account logout, login redirect `homeRouteForRoles`, 404/auth paths), A9/A10 decisions, role caption/seeding policy, auth/BFF scope issues.
- **Backend / API lead (contract owner):** before any backend work (A1/A2/A3/A14) and ticket note backend-enforcement decision; owns mini-specs, OpenAPI/contract updates, indexes.
- **QA / Test lead:** regression strategy, test-data/reset plan, Android emulator evidence, usability test execution support.
- **Accessibility specialist:** review of Phase 0 previews/component library (light+dark, contrast, focus, status icon+text, 48dp, font scale) before Phase 0 sign-off.
- **DevOps / Platform:** sanitised evidence pack for external LLM, preview file handling, testing-instance sync (`sync_to_testing.ps1 -Rebuild`), build/check gates.
- **Business role representatives** (reporting manager, inventory user, accounts, master data admin): terminology/status/landing validation in usability tests.

---

## 5. What changed in the plan (v2.0 → v2.1)

1. **Header/status:** v2.1 labelled as UX Designer response; v2.0 marked superseded; review links added.
2. **§0 rules/system prompt/output contract/reference map:** verify-first + already-fixed polish-only + "Unverified — needs human" + data privacy/SAMPLE DATA + sorting rules + Android 23-route/guardrails + exact file paths and verification commands.
3. **§1:** review-integration summary; 41-row correction; assumptions updated with verified facts and owner decisions.
4. **§2.3:** terminology/status colour marked pending D1/D2 with UX recommendations (Returned amber, In progress info).
5. **§2.5:** rewritten Android inventory (23 routes, login outside NavHost, no notifications/history, barcode embedded, legacy screens out).
6. **§2.6 (new):** "Already implemented — preserve, verify, polish only" table with code evidence.
7. **§3:** phase table updated with real backend approvals/decisions (A6/A9/A13 resolved; A16–A19 added); priority/ownership note.
8. **§4.0 (new):** cross-phase engineering guardrails from AR-02…AR-06, AR-09…AR-11.
9. **Phase 0:** all 41 rows verified with prefilled evidence; Android token map + Phase 0 sample previews (mobile without bottom nav + labelled A16 concept); privacy rule; usability baseline protocol with PO scheduling note; corrected flow diagram.
10. **Phase 1:** known open fixes (no-access logout loop, login retention/show-hide/headline/OIDC, branded 404, role-safe breadcrumbs with plain-label fallback, no extra layout fetches); Security/RBAC review flag.
11. **Phase 2:** queue search/filter/order/cursor/counts + DecisionForm confirmations/duplicate ack/idempotency already exist — verify/polish only; no backend request.
12. **Phase 3:** filters/sort/paging already wired — verify/polish; only phone search A1 backend; related links A7 FE-only using existing APIs; cursor reset/aria-sort preserved.
13. **Phase 4:** existing panels/filters/note validation verified; add missing Returned/Rejected tabs via existing status filter; reject confirmation modal; backend note-enforcement flagged as PO/Backend/Security decision.
14. **Phase 5:** Stock impact/negative warning/override confirm/reject validation/ticket-link guard already exist — verify/polish; add explicit reject confirmation modal; A6/A9 resolved.
15. **Phase 6–8:** §4.0 guardrails, verify/polish language, sorting only after A14 approval, no client-side totals/unmasking, `.empty` collision.
16. **Phase 9:** fully rewritten (guardrails, exact files/composables, corrected flow, 9A–9E acceptance, A16/A17/A18/A19, shared keyboard pattern, token decisions, My tickets state matrix, verification commands and emulator evidence).
17. **Phase 10:** docs change pack, honest usability reporting with PO-scheduled users, Android token map in style guide, updated flow diagram, measurable measures of success.
18. **Appendix A:** A1–A19 with owners and corrected statuses (A6/A9/A13 already implemented/fixed; A2/A3/A4 reclassified; A7 FE-only; A16 decision; A17 deferred; A18 out of scope; A19 not approved by default).
19. **Appendix B:** 41 rows prefilled with review evidence + owner column; Phase 0 still confirms.
20. **§7–§9:** rubric adds existing-implementation respect, evidence & honesty, data safety, dark/font-scale/Android rows; screenshot sharing/redaction note; DoD updated with exact commands, security/backend gates, docs pack and evidence log.

---

## 6. Next-step proposal (for approval before implementation)

1. **Reviewers/PO:** confirm this response and v2.1 satisfy the conditional-approval conditions (or list remaining items).
2. **PO:** start returning D1/D2 (needed for Phase 0 tokens/glossary sign-off) and D3/D7/D9/D10/D11/D12; schedule users for baseline usability test.
3. **UX:** begin **Phase 0 only** after PO acknowledges the plan — verify all 41 rows against current code with evidence, produce tokens/glossary proposals and the four Phase 0 sample previews (including the Android token sheet and gated bottom-nav concept), then stop for PO approval.
4. **No implementation** (web or Android) starts until each phase's preview is approved; Phase 1 auth fixes need Security/RBAC review; any backend change needs Backend mini-spec + PO approval; A16 bottom nav needs PO + Android Tech Lead decision and a separate structural task.
5. **Android Tech Lead / Architect:** send the confirmations in §4.2–§4.3 (Gradle task name, timeout threshold approach, legacy screen status, icon availability, role label names after D2, AR-08 count correction).

**UX Designer sign-off:** v2.1 is ready for reviewer/PO confirmation. No end-user requirement was dropped; every accepted comment is traceable to a plan section, and every boundary has a named owner action.
