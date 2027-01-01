# Android Tech Lead Review — UX Design Plan (v2.0)

**Reviewer role:** Android Tech Lead  
**Review date:** 2027-01-01  
**Plan reviewed:** `UIUX_Design_update/UX_Master_Plan_Flowwise_LLM_v2.0.md`  
**Supporting documents reviewed:** `UxDesigner brief/UX_Design_Brief_Anita_Field_Service_v1.0.md`, `Reviews/01_Product_Owner_Review_UX_Design_Plan_v1.0.md`, `Reviews/02_Product_Architect_Review_UX_Design_Plan_v1.0.md` (cross-reference only), `UxDesigner brief/screenshots/current-issues/` and `screenshots/mobile/`, current Android application code (read-only).

**Code inspected (read-only, current branch):** `android/settings.gradle.kts`, `android/app/build.gradle.kts`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/res/values-night/themes.xml`, `MainActivity.kt`, `ui/auth/LoginScreen.kt`, `ui/settings/SettingsScreen.kt`, `ui/home/FieldHomeScreen.kt`, `ui/home/HomeScreen.kt`, `ui/service/ServiceScreens.kt`, `ui/service/ServiceViewModel.kt`, `ui/components/AnitaComponents.kt`, `ui/completion/CompletionScreen.kt`, `ui/completion/CompletionViewModel.kt`, `ui/inventory/MaterialScreen.kt`, `ui/inventory/MaterialForm.kt`, `ui/inventory/BarcodeScannerScreen.kt`, `ui/proposals/*`, `ui/commercial/*`, `ui/report/*`, `core/ui/src/main/java/com/anitamedical/fieldvisit/core/ui/theme/{Color,Theme,Type}.kt`, `data/ApiClient.kt`, `data/FieldApi.kt`, `data/FieldRepository.kt`, `sync/SyncWorker.kt`, `db/*`, `app/src/test/**`.

**Scope note:** This review covers the Android field-app track only (master plan §2.5, Phase 9 / 9A–9E, Phase 0 mobile samples, A16, Android DoD rows). No Android application code, Gradle files or dependencies were changed for this review. Web phases 0–8 are not reviewed here.

---

## 1. Verdict

**CONDITIONALLY APPROVED — Android track (Phase 9).**

The plan's overall direction is right: Android is treated as a separate track, the guardrails (visual/UX-only, no API/DB/validation/dependency changes, preserve ViewModels/offline/OIDC/navigation) fit the app, and the two current-issue screenshots named in the plan match real code defects/gaps. The plan is **not yet safe to hand to a mid-level LLM for Phase 9** until the corrections in §4 are applied. Specifically:

1. The route/screen inventory contains destinations and flows that **do not exist in the Android app** (notifications/history), and the route count in the supporting reviews is stale (23 `composable` routes, not 22).
2. **Bottom navigation (A16) is a structural navigation change**, not a visual tweak. It must remain gated on an explicit decision and must not be implied by Phase 0 samples or Phase 9A previews.
3. **Keyboard/IME + edge-to-edge safe-area handling is an app-wide gap**, not just Settings: no screen currently uses `imePadding()` or `bringIntoViewRequester`.
4. **"My tickets" stuck loading needs root-cause/state-contract instructions**, not only a spinner redesign; the design alone will not fix a hung network call.
5. The plan's style rules (no gradients, 8–12dp radii, status icon+colour+text) **conflict with the current Compose theme/components** (gradient `HeroCard` with 24dp corners, theme `large = 20dp` / `extraLarge = 28dp`, dot-only `StatusPill`). Phase 9A must give an exact token/component mapping and dark-theme acceptance.
6. Phase 9 sub-phases need **exact file/composable targets, dead-code exclusion, and Android-specific verification commands** (the repo has JVM unit tests only; no instrumentation/Compose UI tests).

Web Phases 0–8 are unaffected by these Android conditions. Phase 9A design/implementation should not start until §4–§8 are incorporated and A16 is decided.

---

## 2. What is accurate and strong in the plan

- **Separate-track framing is correct.** Plan lines 141, 337 and 771–804 make Android its own phase and exclude it from the web review prompts. This prevents a web-oriented LLM from editing Compose code or Next.js code across tracks.
- **Guardrails match the app.** "Material 3 + Manrope + existing Material icons", no new dependencies, preserve ViewModels/API/offline/sync/navigation (plan lines 776–778) is the right constraint for this codebase.
- **Current-issue screenshots are real.**
  - `mobile-settings-url-keyboard.png` corresponds to `SettingsScreen.kt` having no IME/keyboard avoidance (`SettingsScreen.kt:75-80`) and no screen in the app using `imePadding()`/`bringIntoViewRequester`.
  - `mobile-my-tickets-loading.png` corresponds to the indefinite `CenteredSpinner` branch in `TicketsScreen` (`ServiceScreens.kt:686`, spinner at `1222-1229`) with no timeout/progress feedback and long OkHttp read timeout (`ApiClient.kt:58-60`).
- **Screen coverage direction is right.** Phase 9A–9D names mostly map to real composables (corrections in AT-08): login/settings/home, capture/centre/proposals, service-centres/equipment/new-ticket/tickets/ticket detail/material/completion/service report, quotations/POs.
- **Replacement-evidence UI already exists on Android.** `CompletionScreen.kt:89-384` (attach replacement photo, `"Required for a Replaced movement"` at 346, button at 380-384, picker at 122-132), `CompletionViewModel.kt:76-80, 131-162`, `MaterialScreen.kt:492-524`, `MaterialForm.kt:26-59`, `FieldRepository.attachTicketMaterialEvidence` (`FieldRepository.kt:250`). Phase 9C must treat this as an existing component to polish, not a new feature.
- **Phase 9C/9D reminders are valid:** preserve role masking/server pricing (commercial tests exist: `QuotationFormRoleTest`, `QuotationMoneyDisplayTest`, `CommercialLifecycleUiTest`), and do not invent API fields on the commercial screens.
- **DoD intent (360dp, ≥48dp targets, light/dark, keyboard/safe areas) is the correct baseline** for this app; it just needs to be made concrete for Compose (AT-03, AT-09, AT-10, AT-11).

---

## 3. Findings summary

| ID | Severity | Finding | Phase affected |
|---|---|---|---|
| AT-01 | Major (blocking) | Non-existent Android notifications/history flow in plan; stale route count (23 routes, login outside NavHost); barcode is in-screen, not a route | Plan §2.5, Phase 9 diagram, 9E |
| AT-02 | Major (blocking) | Bottom navigation (A16) is a structural NavHost change; must be explicitly gated, scoped to existing destinations, with back-stack/OIDC/ViewModel preservation criteria | Phase 0 samples, 9A |
| AT-03 | Major | Keyboard/IME + edge-to-edge gap is app-wide; shared keyboard-safe pattern needed, not only Settings; no `imePadding`/`bringIntoView` anywhere today | 9A–9D |
| AT-04 | Major | My tickets stuck loading needs root-cause + state contract; `LaunchedEffect(Unit)` reload and 60s read timeout behaviour must be acknowledged, not hidden by previews | 9C |
| AT-05 | Major | Plan style rules conflict with current theme/components (gradient HeroCard 24dp, shapes 8–28dp, dot-only StatusPill); token map + dark-theme + icon-dependency rules needed | 9A |
| AT-06 | Medium | Login/Settings visual updates must not alter auth/HTTPS/EndpointValidator/OIDC behaviour; show/hide password and role labels need constraints | 9A |
| AT-07 | Medium | Must list app runtime behaviours that are off-limits (Room/SyncWorker/drafts/OCR/CameraX/location/barcode/OIDC/insets) and map OCR stages to existing state | 9B–9E |
| AT-08 | Medium | Replace loose screen names with exact files/composables; exclude legacy unrouted screens (`HomeScreen`, `ReviewScreen`, `VisitDetailScreen`, `EditVisitScreen`); do not migrate into empty `feature:*` modules | All Phase 9 |
| AT-09 | Medium | Phase 9 sub-phase comments + missing acceptance criteria; Android "sort" options on tickets/proposals need API/approval gate | 9A–9E |
| AT-10 | Major | Verification gates must match actual test setup: 20 JVM tests, no `androidTest`; exact Gradle commands; no new test dependencies without approval | DoD |
| AT-11 | Medium | Android accessibility specifics: ≥48dp for TextButtons and tab items, StatusPill `maxLines=1` truncation at large font scale, TalkBack labels, dark contrast, no colour-only status | 9A–9E |
| AT-12 | Minor | Phase 0 mobile sample with bottom-nav concept conflicts with pending A16; add Android token sheet (light+dark, 360dp); plan hygiene | Phase 0 |

---

## 4. Detailed findings and required corrections

### AT-01 — Android route inventory: 23 routes, login outside NavHost, and no notifications/history (Major, blocking)

**Evidence (current code):**
- `MainActivity.kt` registers **23** `composable(...)` routes (lines 148–457): `home`, `capture`, `centre-review`, `proposals`, `proposal/{proposalId}`, `proposal/{proposalId}/edit`, `service-centres`, `service-centre/{centreId}`, `nameplate-capture/{centreId}`, `equipment-review/{centreId}`, `new-ticket/{centreId}/{equipmentId}`, `tickets`, `ticket/{ticketId}`, `ticket/{ticketId}/quotations`, `ticket/{ticketId}/quotations/new`, `quotation/{quotationId}`, `quotation/{quotationId}/edit`, `quotation/{quotationId}/purchase-order/new`, `purchase-order/{poId}`, `ticket/{ticketId}/service-report`, `ticket/{ticketId}/material`, `ticket/{ticketId}/complete`, `settings`.
- `LoginScreen` and `LoadingScreen` are **outside** the `NavHost`: `MainActivity.kt:95-112` renders them based on `settingsRepository.settings` and blank token/phone. `LoginScreen` is not a `composable` route.
- `FieldNavHost` has `startDestination = "home"` (`MainActivity.kt:144-147`).
- Plan line 795 has flowchart node `TD --> NL["Notifications / history"]`; plan line 804 lists 9E "notifications/history".
- There are **no** notifications or history composables under `app/src/main/java/com/anitamedical/fieldvisit/ui/` (47 files, no notifications/history package). `settings.gradle.kts` includes `:core:navigation`, `:core:notifications`, `:feature:notifications`, `:feature:history`, and all `feature:*` modules, but every one of those modules contains only a single-line `AndroidManifest.xml` (empty scaffold; verified with `find` and `wc -l`). Real screens live in `:app`; theme lives in `:core:ui`.
- `BarcodeScannerScreen` exists at `ui/inventory/BarcodeScannerScreen.kt:51`, but it is **embedded inside** `MaterialScreen` (`MaterialScreen.kt:104`), not a NavHost route.
- `Reviews/02_Product_Architect_Review_UX_Design_Plan_v1.0.md` AR-08 also says "22 routes"; the live count is 23.

**Required action:**
- Correct `UX_Master_Plan_Flowwise_LLM_v2.0.md` §2.5 and Phase 9:
  - State the real count (23 `composable` routes) and note that Login/Loading are an auth gate outside `NavHost`.
  - Remove `Notifications / history` from the Phase 9 Mermaid diagram and from 9E, or explicitly mark it "Not present on Android today — out of scope; requires separate feature approval". The LLM must not create routes/screens for it (plan guardrail: no new features/menu items).
  - Describe barcode scanning as an existing in-screen component of `MaterialScreen`, not a route.
- Instruct the LLM to read `MainActivity.kt` first and confirm the route list before designing; never add, rename or reorder routes without approval.
- Fix the "22 routes" reference in AR-08/brief if those documents are consolidated later (note only; this review does not edit other reviews).

### AT-02 — Bottom navigation (A16) is a structural navigation change (Major, blocking for 9A implementation)

**Evidence:**
- `FieldNavHost` (`MainActivity.kt:133-459`) is a flat `NavHost` with 23 routes and **no** `Scaffold(bottomBar = …)` anywhere. Navigation out of Home is via callbacks passed to `FieldHomeScreen` (`MainActivity.kt:148-156`: `onNewCapture`, `onProposals`, `onServiceVisit`, `onTickets`, `onSettings`).
- Every screen renders its own `Scaffold` + `AnitaTopBar(onBack = …)`; back behaviour is screen-local callback-driven.
- ViewModels are **Activity-scoped** (`MainActivity.kt:55-64`: draft, equipment draft, service, material, completion, service report, commercial `by viewModels()`) and passed into `FieldNavHost` (lines 99–112, 133–140). Navigation changes must not recreate or reset these shared state holders.
- OIDC return is handled in `onNewIntent` → `handleOidcRedirect` (`MainActivity.kt:66-78`, scheme `anita://auth/callback` in `AndroidManifest.xml:42-44`).
- Role affects navigation content: `isApprover = rolesIncludeApprover(settings.roles)` (`MainActivity.kt:142`, passed at 308/320); `TicketsScreen` shows title "Ticket queue" / subtitle "Tickets across the field team" for approvers and "My tickets" / "Service visits you have raised" otherwise (`ServiceScreens.kt:672-677`).
- Plan line 800 says "Home: bottom-navigation concept for existing destinations only (approval A16)"; A16 status is "Decision" (`UX_Master_Plan…md:873`), and PO review D8 recommends approving only after preview/user test.

**Required action:**
- Keep A16 as an explicit decision with named approvers (PO + Android Tech Lead). Do not treat "concept" as approval.
- Prescribe the exact candidate destination set using **existing top-level destinations only** — recommended: `Home`, `My tickets / Ticket queue` (`tickets`), `Proposals` (`proposals`), `Settings` (`settings`). Do not add Capture, Service centres, or any new destination as a tab unless explicitly approved; they are steps inside flows. Use Material 3 `NavigationBar`/`NavigationBarItem` (already in `material3` dependency, no new dependency) and `material-icons-core` icons only (verify the icon exists in core at compile time).
- Split deliverables:
  1. **9A design deliverable:** static bottom-bar concept preview + a navigation map showing which existing routes live under each tab, back/up behaviour, role-dependent labels, and how tickets title switches for approver vs field visitor. Label it "Concept — blocked on A16 approval."
  2. **Implementation task (only after A16 = Approved):** dedicated Android change with acceptance criteria:
     - Existing route strings and `startDestination = "home"` preserved; route callbacks still work for existing in-screen buttons.
     - Tab navigation uses standard state-preserving navigation (`launchSingleTop`, `popUpTo(graph start)` + `saveState`/`restoreState`) so back-stack does not grow unboundedly; system Back from a non-Home tab returns to Home; Back from Home exits; top-bar back on child routes (`capture`, `service-centres`, `ticket/{id}`, etc.) behaves as today (check whether each screen uses `navController.popBackStack()` or navigate-to-home; previews must not assume a change).
     - Activity-scoped ViewModels (`draftViewModel`, `equipmentDraftViewModel`, `serviceViewModel`, `materialViewModel`, `completionViewModel`, `serviceReportViewModel`, `commercialViewModel`) keep their state across tab switches; no ViewModel/repository/API model changes.
     - OIDC `anita://auth/callback` return still works (including cold start and while logged out); Settings remains reachable from Home top bar as today, and Settings route remains after login.
     - Bottom bar handles gesture and 3-button navigation insets, does not cover scroll content or the IME, and is hidden on camera capture (`CaptureScreen`) and full-screen PDF/report views.
     - Role behaviour unchanged: `isApprover` still drives tickets title/subtitle/visitor display; no new permission logic.
     - Evidence: emulator screenshots of each tab (light + dark, 360dp), back-stack walk, process-death restore check, OIDC return check, unit tests still pass.
- If A16 is not approved before 9A starts, 9A designs **without** bottom navigation; the bottom-nav concept must not appear in 9A previews as if approved.

### AT-03 — Keyboard/IME and edge-to-edge safe areas are an app-wide gap (Major)

**Evidence:**
- `MainActivity.onCreate` calls `enableEdgeToEdge()` (`MainActivity.kt:84`); manifest has `android:windowSoftInputMode="adjustResize"` (`AndroidManifest.xml:32`); `targetSdk = 36` / `compileSdk = 36` (`build.gradle.kts:31-36`).
- A grep across `app/src/main/java` and `core` finds **no** `imePadding`, no `WindowInsets.ime`, no `bringIntoViewRequester`. The only inset usage is manual `statusBarsPadding()` / `navigationBarsPadding()` in `CaptureScreen.kt:174,242`.
- `SettingsScreen.kt:75-80` builds `Column.fillMaxSize().padding(padding).verticalScroll(...).padding(horizontal = 20.dp, vertical = 8.dp)` — `Scaffold` inner padding does not include the IME, so the Server URL field and action buttons are covered by the keyboard (matches `mobile-settings-url-keyboard.png`).
- `LoginScreen.kt:43-45` uses the same scroll-column pattern (plus its own server URL field at line 126).
- `AnitaTextField` (`AnitaComponents.kt:429-464`) has no IME action/next/done wiring, no focus requester, and no scroll-to-field behaviour.
- Plan line 800 mentions only "Settings keyboard-safe (`imePadding`)"; line 777 mentions "keyboard/IME handling" generally but lines 801/802 do not carry the requirement to every form.

**Required action:**
- Replace the narrow 9A item with a **shared keyboard-safe form pattern** added to `AnitaComponents.kt` in 9A (Compose foundation APIs already bundled — no new dependency), e.g. `imePadding()` + vertical scroll + `bringIntoViewRequester` on focused field/first error, without double-applying nav-bar insets on top of `Scaffold` padding. The exact implementation is the Android dev's choice; the plan must require the behaviour and acceptance test, not just the word `imePadding`.
- Apply it in 9A to Login and Settings (keyboard-open reachability of Server URL, Test connection, Save server URL, Reset to build default, phone, password); roll the same pattern into all form screens in 9B (capture/centre/proposal forms), 9C (equipment/new ticket/material/completion), 9D (quotation/PO forms). List the keyboard-open acceptance per sub-phase.
- Do not disable edge-to-edge, add fixed heights, or remove `adjustResize`. Preserve `CaptureScreen`'s manual inset handling for the camera preview and verify preview overlay alignment when touching shared components.
- Acceptance evidence: emulator screenshots at 360dp with soft keyboard open on Login, Settings, Centre form, Material form, Completion, Quotation/PO form (light + dark), showing the focused field and primary/secondary actions reachable; also check landscape and font scale ≥1.3x.

### AT-04 — "My tickets" stuck loading: state contract and root cause, not just spinner styling (Major)

**Evidence:**
- `ServiceViewModel.loadTickets()` (`ServiceViewModel.kt:272-280`) sets `loading = true, error = null`, then `runCatching { repository.tickets() }`; success replaces state (`TicketsUiState(items = it)`), failure replaces state with `TicketsUiState(error = it.userMessage())`.
- `FieldRepository.tickets()` (`FieldRepository.kt:176`) calls the API directly — no Room cache/offline fallback for this list. `FieldApi.tickets()` sends only `limit = 50` (`FieldApi.kt:125-126`).
- `TicketsScreen` (`ServiceScreens.kt:658-727`):
  - `LaunchedEffect(Unit) { viewModel.loadTickets() }` at line 666 — reloads on every new entry to the `tickets` route.
  - `state.loading && state.items.isEmpty() -> CenteredSpinner(...)` at line 686; `CenteredSpinner` is a bare `CircularProgressIndicator` (`ServiceScreens.kt:1222-1229`) with no label, elapsed hint, timeout, or cancel.
  - Error branch only when `error != null && items.isEmpty()` (687–691); when items exist and refresh fails, a `WarningBanner` is shown above the stale list (714–716).
  - `Refresh` TextButton in the top bar (line 680); `EmptyState` with Refresh (699–704).
- `ApiClient` sets connect 10s / read 60s / write 30s timeouts (`ApiClient.kt:58-60`). On a stalled server/proxy, the spinner can legitimately last up to the 60s read timeout with zero feedback, and the screen does not distinguish "slow" from "failed".
- Screenshot `mobile-my-tickets-loading.png` and the root-level `screenshot/mytecket_infiniteloop problem.png` show the loading state concern.

**Required action:**
- In 9C, specify a full **state matrix** for `TicketsScreen` (and the same pattern for lists in 9B/9D where applicable):
  1. Initial loading (skeleton or spinner with a short "Loading tickets…" label).
  2. Slow-network feedback after a threshold the Android dev confirms (e.g., "Taking longer than expected…" plus Retry/Refresh affordance) — do **not** state a hard timeout value as a product rule unless Android dev agrees; changing OkHttp timeouts is a runtime behaviour change requiring Android tech lead approval.
  3. Error state: existing `ErrorBlock`/`error.userMessage()` message + Retry; preserve the current error mapper and repository contract (design phase must not change them).
  4. Empty state (`No tickets yet` + guidance + Refresh) — keep current copy unless PO terminology D2 changes it.
  5. Refreshing with existing data: keep list + inline `WarningBanner` on failure + Refresh.
  6. Offline/no-network: rely on existing error messaging; do not invent a new offline cache/feature for tickets without approval (Room exists for visits/proposals drafts, but `tickets()` is API-only).
- Explicitly warn the implementing dev/LLM that **previews alone do not fix a stuck call**. Add an implementation-phase check: reproduce with server unreachable and with a slow endpoint; confirm `loading` always resets on timeout/cancellation/error; confirm `LaunchedEffect(Unit)` re-entry reload is intentional existing behaviour and not changed to cached-only without approval.
- Preserve role-dependent titles/subtitles (`ServiceScreens.kt:672-677`) and `showVisitor`; 9C's "My tickets" label must not rename the approver's "Ticket queue" screen.
- "Ticket cards with sort" (plan line 802): Android `FieldApi.tickets()` has no sort/search params and backend `GET /v1/tickets` exposes no sort/search; sorting on Android would be client-side over the loaded page or require backend/API work (A2/A3/A14 approval gate). Either remove sort from 9C for now, or state explicitly that it is client-side only over the fetched page and add it to the approval register (see §6, A17). Do not silently change API calls.

### AT-05 — Design tokens/components vs current Material 3 theme (Major)

**Evidence:**
- `core/ui/.../theme/Theme.kt`: `LightColors` / `DarkColors` Material 3 schemes (Pine `#0B4F45`, Teal `#0F766E`, Amber `#B45309`, Green `#15803D`, Red `#B3261E`, Paper `#F6F8F4`, etc. from `Color.kt`), `AnitaExtraColors` via `LocalAnitaColors`, `AnitaTheme(darkTheme = isSystemInDarkTheme())` with `SideEffect` setting system bar icon appearance; `values-night/themes.xml` sets dark window background `#0B1211`.
- `AnitaShapes`: extraSmall 8dp, small 10dp, medium 14dp, large 20dp, extraLarge 28dp (`Theme.kt`). `AnitaCard` uses `shapes.large` (20dp), 1dp border, 18dp padding (`AnitaComponents.kt:182`); `AnitaTextField` uses `shapes.medium` (14dp, lines 429–464).
- `StatusPill` (`AnitaComponents.kt:143-180`): pill `Surface` with a 5dp coloured dot + `Text` (`maxLines = 1`), tone→container/foreground mapping through `LocalAnitaColors`; **no icon glyph**. `Tone` = Neutral/Success/Warning/Danger/Info.
- `PrimaryButton` height 52dp (`AnitaComponents.kt:209`), `SecondaryButton` (241), `MetricTile` (264), `WarningBanner` (299), `StepIndicator` (326), `EmptyState` (379), `InfoRow` (467), `VisitListItem` (484), `MultiValueField` (564), `AnitaDateField` (616), `BrandMark` 34dp "AM" (76), `AnitaTopBar` (97).
- `FieldHomeScreen.kt:160-171`: `HeroCard` uses `Brush.linearGradient(primary, secondary)` and `RoundedCornerShape(24.dp)`.
- `Type.kt`: Manrope; `displayLarge` 42sp, `headlineMedium` 26sp, etc.
- Plan says: avoid gradients and very rounded cards, Android radii 8–12dp (see plan design-system section), and status = icon + colour + text (plan lines 53–90, 935).
- App currently uses only `material-icons-core` (`build.gradle.kts:105`); icons already used in code: `Close`, `Settings`, `LocationOn`, `Add`, `Warning`, `Edit`, `Delete`, `AutoMirrored.Filled.*`. No `material-icons-extended`. The only drawables are `ic_launcher_foreground.xml` and `manrope.ttf`.

**Required action:**
- 9A must include an **explicit Android token map table** (light + dark): colour roles, typography roles/sizes actually used in field screens, radii, borders/elevation, spacing/grid, icon sizes, status tones. Pick one of two explicit positions and write it into the plan:
  - (a) plan's stricter style applies to Android too: restyle `HeroCard` to a flat/tinted surface with approved radius, reduce card radii via component-local parameters first, or
  - (b) Android keeps brand gradient hero and current radii as an approved exception, with the plan wording updated.
  The current plan contradicts the app and leaves a mid-level LLM to guess.
- Do **not** change `AnitaShapes` globally in one shot: `shapes.large`/`medium` are used by every card, text field, dialog and sheet. If global shape tokens change, schedule it as its own reviewed step with before/after screenshots of representative screens (Home, Tickets, Ticket detail, Material, Completion, Quotation/PO, Settings, Login) and check every screen for clipped corners/overlap.
- `StatusPill`: add an optional leading icon (or `tone`-mapped icon) using only icons available in `material-icons-core` (e.g., `Check`/`Info`/`Warning`/`Close`-class glyphs — verify they compile in core) or an existing vector drawable; keep text as the primary signal (not colour-only) and keep contrast in light and dark. Adding `material-icons-extended` or any new icon dependency requires explicit approval (register A19).
- Preserve `AnitaTheme` light/dark support and `LocalAnitaColors`; new UI must not hardcode colour literals in screens — add tokens to `core/ui/theme/*` only if dark/light pairs are defined and contrast-checked.
- Do not replace `BrandMark` ("AM") / brand identity without approval.
- Keep Manrope; avoid 42sp display type in dense field/forms; state which typography roles each screen pattern uses.

### AT-06 — Login and Settings: visual polish without changing auth/security behaviour (Medium)

**Evidence:**
- `LoginScreen.kt`: `fun LoginScreen` at 34; edge-to-edge scroll column 43–45; phone/password fields 68–80 with `PasswordVisualTransformation()` only (no visibility toggle); `WarningBanner(state.error)` at 85; OIDC button branch at 93 (gated by `USER_OIDC_ENABLED`); server URL field at 126.
- `SettingsScreen.kt`: signed-in card with name/phone/role list; sign out via `SecondaryButton`; `roleLabel` at 216–224 maps `field_visitor`→"Field visitor", `reporting_manager`→"Reporting manager", `master_data_admin`→"Master data", `inventory_user`→"Inventory", `website_admin`→"Website", `system_admin`→"System admin".
- Server section: connection states as `StatusPill("Testing"| "Connected"| "Check failed"| "Not tested")` at 120–123; `AnitaTextField` "Server URL" with supporting text "HTTPS only. No path, query, or trailing slash is needed."; `WarningBanner(hostWarning)`; "Test connection" / "Save server URL" / "Reset to build default" actions; success detail (service/model/prompt version).
- Security context: `AndroidManifest.xml:22` `usesCleartextTraffic="false"`; `networkSecurityConfig`; API host allow-list (`EndpointValidatorTest`); cert pinning in `ApiClient.kt:45-56`; `EndpointValidator` validates HTTPS-only/host allow-list.

**Required action:**
- Show/hide password in Login (and any password fields) must be **local UI visibility state only**: no change to credential handling, token storage, logging, or validation; accessible label ("Show password"/"Hide password") and ≥48dp target. The toggle icon may not exist in `material-icons-core`; if not, use a text trailing action or an existing drawable — do not add `material-icons-extended` without approval.
- Preserve `EndpointValidator` rules exactly (HTTPS only, allowed host, no path/query/trailing slash), the host warning, `Reset to build default`, and connection test behaviour (`Testing`/`Connected`/`Check failed`/`Not tested`). Design may improve the badge (icon + text + colour) and layout; it must not weaken or bypass validation or alter ViewModel logic.
- Preserve OIDC availability and the `anita://auth/callback` return path; do not hide/remove the OIDC button or change redirect handling as a visual tweak.
- Sign out: current behaviour signs out directly (`viewModel::signOut`). Adding a confirmation dialog is an interaction/behaviour change — either keep current behaviour in 9A or get explicit approval; do not let the LLM add it silently.
- Role labels: display strings should follow the PO's canonical terminology decision (PO review D2/terminology; e.g., consider "Master data admin", "Inventory user", "Website admin" for consistency). This is a display-mapping change only; do not change role codes or access logic, and do not hardcode role labels elsewhere.
- Do not display tokens/secrets in Settings; connection details stay informational as today.

### AT-07 — Preserve field-app runtime behaviour and map designs to existing states (Medium)

**Evidence:**
- App runtime stack (`build.gradle.kts:95-131`): Compose Material 3, Navigation Compose, Room (`AppDatabase`, `VisitDao`, `VisitEntity`), WorkManager (`SyncWorker`), DataStore preferences (settings/session), CameraX, ML Kit text recognition (Latin + Devanagari) and barcode scanning, Play Services Maps + `maps-compose`, Retrofit/OkHttp/kotlinx-serialization.
- Manifest (`AndroidManifest.xml`): INTERNET/CAMERA/location permissions, camera optional, `usesCleartextTraffic="false"`, network security config, `windowSoftInputMode="adjustResize"`, `MainActivity` singleTop, OIDC deep link `anita://auth/callback` (lines 42–44), FileProvider.
- Activity-scoped ViewModels hold drafts/session state across screens (`MainActivity.kt:55-64`); `FieldNavHost` passes them down. `CompletionScreen`/`CompletionViewModel` implement replacement-evidence requirement and attach flow (`replacementEvidenceRequired`, `missingFields` containing `"replacement_photo"`). `MaterialScreen` embeds `BarcodeScannerScreen` and evidence attach/clear; `MaterialForm` validates replacement photo for `replaced` movements.
- `CaptureScreen` manually applies `statusBarsPadding()` / `navigationBarsPadding()` around the camera preview (lines 174, 242).

**Required action:**
- Add an explicit **"Do not change" list** to the Phase 9 prompt (all sub-phases): ViewModels/repositories/API interfaces and models (`data/*`), Room DB/schema/queries, `SyncWorker`/WorkManager/offline sync, DataStore settings/token storage, OCR/ML Kit pipelines and stage logic, CameraX preview/permission flow, location capture, barcode scanning logic, PDF/WebView/signature rendering (`PdfPages`/`ServiceReportScreen`), OIDC/`EndpointValidator`/cert pinning, manifest permissions/network security config, Gradle files, existing route strings (unless A16 approved).
- 9B OCR stage/retry/error design: use only stage/status states that exist in `VisitDraftViewModel`/`CaptureScreen`; if a desired state (e.g., a named retryable error) has no backing state, flag it for Android dev rather than inventing it in preview copy.
- 9C replacement evidence: polish the existing `CompletionScreen` and `MaterialScreen` components (labels, spacing, status clarity, keyboard handling, photo preview/remove affordance as already supported by `clearEvidence`); do not change the requirement logic, `missingFields` handling, upload call, or API field names.
- Camera/insets: changes to shared components/scaffolds must be checked against `CaptureScreen` (preview alignment, overlays, cutouts, gesture nav) — add screenshot evidence for camera screen in light/dark.
- Offline/sync: if any "pending sync" indicator is designed, it must read existing `SyncWorker`/Room state; do not create new sync behaviour or badges not backed by existing state without Android lead approval.

### AT-08 — Exact screen/file mapping, dead code exclusion, and module boundaries (Medium)

**Evidence — plan names vs actual code:**
- 9A targets exist as named: `LoginScreen.kt:34`, `SettingsScreen.kt:45`, `FieldHomeScreen.kt:43` (Home route uses `FieldHomeScreen`, not `HomeScreen`).
- 9B: `CaptureScreen.kt:73`, `CentreReviewScreen.kt:65`, `CentreForm.kt` (composable/helper), `ProposalsScreen.kt:35`, `ProposalDetailScreen.kt:44`; resubmit support is `ProposalResubmit.kt` (helpers: `proposalCardStatusLabel`, `proposalCardTone`, `canEditAndResubmit`, etc.) and `ProposalUpdateResubmitScreen.kt:44` — "resubmit screens" is vague.
- 9C: `ServiceScreens.kt` contains six screens: `ServiceCentreSearchScreen` (64), `ServiceCentreScreen` (174), `EquipmentReviewScreen` (324), `NewTicketScreen` (501), `TicketsScreen` (658), `TicketDetailScreen` (773). `EquipmentForm.kt`; `ui/inventory/MaterialScreen.kt:68`, `MaterialForm.kt`, `BarcodeScannerScreen.kt:51` (embedded at `MaterialScreen.kt:104`); `ui/completion/CompletionScreen.kt:78`; `ui/report/ServiceReportScreen.kt:68`, `PdfPages.kt`.
- 9D: `ui/commercial/QuotationsScreens.kt` contains `TicketQuotationsScreen` (133) and `QuotationDetailScreen` (241); `QuotationFormScreen.kt:81`; `PurchaseOrderScreens.kt` contains `PurchaseOrderFormScreen` (52) and `PurchaseOrderDetailScreen` (236); plus `CommercialForms.kt`, `CommercialViewModel.kt`.
- **Legacy/unrouted composables:** `ui/home/HomeScreen.kt:56` (`HomeScreen`), `ui/review/ReviewScreen.kt:76`, `ui/detail/VisitDetailScreen.kt:70`, `ui/edit/EditVisitScreen.kt:60`. Grep shows no references from `MainActivity.kt` or the live UI (and none in tests); they appear to be leftovers from an earlier visit-centric flow.
- **Empty module scaffolds:** all `:feature:*` modules plus `:core:navigation` and `:core:notifications` contain only a 1-line `AndroidManifest.xml`; live screens are in `:app`, theme is in `:core:ui`, other `:core:*` modules hold real code.

**Required action:**
- Replace loose screen names in Phase 9 sub-phases with **file path + composable function + line entry** (as above), and warn that one file can hold several screens (`ServiceScreens.kt`, `QuotationsScreens.kt`, `PurchaseOrderScreens.kt`, `Materials…`) so the LLM scopes edits precisely and previews map to the right screen.
- Mark the four legacy unrouted screens as **out of scope**: do not redesign, rename or delete them in this version; removal/cleanup is a separate Android tech lead decision.
- Forbid moving screens into empty `feature:*` modules or changing `settings.gradle.kts`/Gradle config as part of a visual redesign. `core/ui` theme edits are allowed only via the token-map step; `AnitaComponents.kt` is in `:app`.

### AT-09 — Phase 9 sub-phase comments and missing acceptance criteria (Medium)

| Sub-phase | Review comment | Required additions before LLM handoff |
|---|---|---|
| **9A Foundation + entry** | Direction right, but scope is under-specified and conflicts with A16/theme reality. | Add: Android token map (light/dark); shared keyboard-safe pattern (AT-03); HeroCard/shape decision (AT-05); StatusPill icon (AT-05); Login show/hide password + error/validation display using existing state, preserving OIDC/EndpointValidator (AT-06); Settings status badge icon+text and keyboard-safe layout; role-label mapping per PO D2; Home primary action clarity, ≥48dp targets; bottom nav only as A16-gated concept; dark-theme screenshots. |
| **9B Centre capture** | OCR/form/proposal polish valid; "sort option" on proposals needs an approval gate (sorting is only allowed as an explicitly approved feature; Android `myRequests` API `FieldApi.kt:77-81` has only `limit`/`requester_phone`, no sort/search). | Add: map OCR stages/retry/error to existing state only; inline errors from existing validators (do not change validation); keyboard-aware forms + scroll-to-first-error using existing error state; sticky save/cancel must not cover fields with IME; focus first invalid field; proposals cards: keep existing status/tone helpers (`ProposalResubmit.kt:12-30`); sort option — remove or gate per A17; states loading/error/empty/retry; 360dp + keyboard + dark evidence. |
| **9C Service visit/tickets** | Right screens; loading fix needs root-cause/state contract; "sort" needs gate; approver vs field-user copy must be preserved; replacement evidence already exists. | Add: state matrix (AT-04); sort removal or A17 gate; title/subtitle split preserved (`Ticket queue` vs `My tickets`); New ticket "Service types only" must match actual picker/API (`FieldApi.kt:95` `v1/service-types`) and PO terminology; equipment/nameplate capture keyboard/insets; material form validation/pickers unchanged (qty/condition/serials/photo required for replaced); completion outcome cards map to existing outcome/model and missing-fields gate; service report actions/status preserved; evidence screenshots for keyboard, error, dark. |
| **9D Commercial (Android)** | Correct to call out role masking/server pricing; needs exact files and "no client-side math" rule. | Add: file mapping (AT-08); money fields display-only/masked/right-aligned using existing formatting (do not compute totals or tax client-side; server pricing remains authoritative); existing role checks preserved (`QuotationFormRoleTest`, `ServiceRolesTest`, etc.); confirmation/confirmation-dialog behaviour for issue/accept/approve/release must match current logic (do not add/remove confirmations in a visual pass); states for loading/empty/error; keyboard-safe PO/quotation forms; 360dp + dark evidence. |
| **9E Other mobile** | Contains a non-existent notifications/history flow; OIDC and Settings are already 9A; barcode is inside MaterialScreen. | Either remove 9E and fold its real items into 9A/9C, or redefine it strictly as: OIDC browser return/error presentation (preserving `onNewIntent` flow), barcode scanner UI shell inside MaterialScreen, permission-denied states for camera/location, PDF/share UI (`PdfPages`/`ServiceReportScreen` share sheet), and any remaining unrouted legacy screens marked out of scope. No notifications/history screens or routes. |

Also correct the Phase 9 Mermaid flow (plan lines 780–796) to match real navigation:

- `Login (server URL + phone/password or OIDC) --> Home`; Settings is reached from the Home top-bar gear (`FieldHomeScreen` settings icon), not directly from Login (Login has its own server URL field).
- `Home --> Capture --> Centre review --> Proposals (detail/resubmit)`.
- `Home --> Service centre search --> Service centre/Equipment review --> New ticket --> My tickets/Ticket detail`.
- `Ticket detail --> Add material / Quotations / Complete visit / Service report`.
- Remove `Notifications / history`; barcode shown as inside material flow.

### AT-10 — Verification, build and test constraints (Major for DoD accuracy)

**Evidence:**
- `android/app/build.gradle.kts:134` has only `testImplementation(libs.junit)`; there is **no** `app/src/androidTest` directory and no Compose UI test dependencies (`ui-test-junit4`, `ui-test-manifest`, espresso, etc.).
- 20 JVM unit test files exist under `android/app/src/test/...`: `ApiContractTest`, `CentreFormTest`, `CommercialFormsTest`, `CommercialLifecycleUiTest`, `CompletionOutcomeTest`, `EndpointValidatorTest`, `EquipmentFormTest`, `IndianIdentifiersTest`, `MaterialFormTest`, `MaterialImageCacheTest`, `OidcClientTest`, `ProposalDetailContentTest`, `ProposalResubmitTest`, `QuotationContextTest`, `QuotationFormRoleTest`, `QuotationMoneyDisplayTest`, `ServiceContractTest`, `ServiceReportContractTest`, `ServiceRolesTest`, `VisitEntityFactoryTest`.
- Plan verification line 126/827/834/976 says "Android `.\gradlew.bat :app:assembleDebug` + unit tests"; it does not give the unit-test task name or manual emulator criteria.

**Required action:**
- Specify exact Android gates in Phase 9 and DoD:
  - `cd android`
  - `.\gradlew.bat :app:assembleDebug` (Windows PowerShell/cmd; README/plan should show `android/` working dir)
  - `.\gradlew.bat :app:testDebugUnitTest` (or `:app:test` — Android dev to confirm the exact task in this project; write the confirmed command in the plan).
- Note that unit tests are **markup/contract/form logic tests**, not Compose rendering tests: visual changes must not modify validation rules/copy asserted by `*FormTest`/`*ContractTest` classes. If a design intentionally changes a tested string (e.g., required-field message), the implementing dev must update the test in the same change and flag it; a design-only LLM must not edit tests.
- Adding Compose UI/instrumentation/screenshot testing libraries is a **new dependency** → requires explicit approval; do not let the LLM add them silently. Manual emulator verification is the evidence mechanism for this redesign.
- Manual emulator checklist per sub-phase (record screenshots in the phase evidence folder): 360dp phone, light + dark theme, font scale ≥1.3x, soft keyboard open on each changed form, gesture + 3-button navigation, landscape (at least Login/Settings/form), network error/retry, process death/back stack on changed navigation, OIDC deep-link return if Login/OIDC touched, camera preview if capture/camera touched.
- Design-phase outputs remain static previews under `UIUX_Design_update/previews/phase-09-*/`; the LLM must not edit Gradle files or run builds during design phases.

### AT-11 — Android accessibility and touch-target specifics (Medium)

**Evidence:**
- `PrimaryButton` height is 52dp (`AnitaComponents.kt:209`); `SecondaryButton` (241) and `TextButton` usages ("Refresh", "Reset to build default", "Attach replacement photo", "Show/Hide" if added) rely on Material defaults; Material3 buttons have default min height 40dp for `Button`/`TextButton` unless overridden — plan requires ≥48dp targets on Android.
- `StatusPill` uses `maxLines = 1` (`AnitaComponents.kt:170-176`), which can clip long labels at large font scale (e.g., "Check failed", localized/role labels). It uses dot + text (text present → not colour-only), but has no icon.
- Icon-only controls exist (e.g., Home settings `IconButton`, `AnitaTopBar` back icon, scanner close icons) — TalkBack `contentDescription` must be verified/added during implementation.
- `AnitaTextField` (`AnitaComponents.kt:429-464`) supports `isError`/`supportingText`; error text colouring should use Material error colours and be announced.

**Required action:**
- Add Android acceptance rows: every interactive target ≥48dp (including `TextButton`s, tab items, trailing icons, retry/refresh, reset server URL, show/hide password); `StatusPill` must not truncate important status text at 1.3x/2.0x font scale (allow wrap or ensure width/ellipsis with accessible full text; test "Check failed", "Pending approval", etc.); TalkBack labels on icon-only controls and state changes; visible focus and keyboard/IME flow; contrast checks for muted/meta text and all `StatusPill` tone pairs in light + dark; status never colour-only (icon + text after AT-05); form errors linked to fields and announced, plus scroll/focus to first error; do not add accessibility libraries/dependencies.

### AT-12 — Phase 0 mobile sample and plan hygiene (Minor)

**Evidence:**
- Plan Phase 0 line 374–375: "(d) Mobile home/list/form mockups (home with bottom-nav concept using existing destinations only)." A16 is still "Decision".
- Plan line 337 maps Phase 9 to `previews/phase-09-android/`; Phase 0 sample location is `previews/phase-00-foundation/`.
- Plan's Android code reference line 124 lists `MainActivity.kt`, `ui/**`, `core/ui/.../theme/*`, `ui/components/AnitaComponents.kt` — useful, but omits the ViewModels/data files the LLM needs to read to map states (`ServiceViewModel`, `SettingsViewModel`, `LoginViewModel`, `CompletionViewModel`, `MaterialViewModel`, `CommercialViewModel`, `data/ApiClient.kt`, `data/FieldApi.kt`).

**Required action:**
- In Phase 0 mobile samples, show either both variants (without bottom nav, plus bottom-nav concept clearly labelled "Concept only — blocked on A16") or defer the bottom-nav variant until A16 is decided; never present it as approved.
- Add an **Android design-system sheet** sample: light + dark swatches with text/background pairs, Manrope typography scale in use, `StatusPill` variants with icons, button states (default/pressed/disabled/loading — `PrimaryButton` has `loading`), text field states (default/focused/error/disabled), card/border/radius samples, spacing scale, 360dp frame with keyboard-open and edge-to-edge insets.
- Add the ViewModel/data file paths to Phase 9 reading list (above).

---

## 5. Phase 9 recommended revised sequence (Android)

1. **Decision first:** PO + Android Tech Lead decide A16 (bottom navigation), A17 (Android list sorting), A18 (notifications/history = out of scope), A19 (icons/dependency policy). Record in the register.
2. **9A design preview:** token map (light/dark), shared components + keyboard-safe pattern, StatusPill with icon, Login (show/hide password, validation/errors, keyboard), Settings (keyboard-safe, connection badge, role labels, no auth change), Home (HeroCard/token decision, primary action clarity, ≥48dp). Bottom-nav concept only if A16 mechanism agreed; otherwise no bottom nav in previews.
3. **9A implementation task** (after preview approval and A16 decision if bottom nav in scope): theme/components, Login, Settings, Home, shared keyboard pattern; gates + manual evidence.
4. **9B Centre capture**, **9C Service visit/tickets**, **9D Commercial**, **9E (trimmed)** in order, each separately approved with previews before code.
5. No Android implementation before each sub-phase's preview approval; bottom-nav implementation, if approved, is its own reviewed change (not bundled into 9A visual work).

---

## 6. Register updates proposed for Android

| ID | Decision / need | Recommendation | Owner / status |
|---|---|---|---|
| **A16** (existing) | Android bottom navigation (existing destinations only) | Keep **Decision** until PO + Android lead approve. Candidate destinations: Home, Tickets (My tickets/Ticket queue), Proposals, Settings only. Require preview first; implementation as separate structural task with back-stack/OIDC/ViewModel criteria (AT-02). If deferred, 9A proceeds without it. | PO + Android Tech Lead |
| **A17** (new) | Sorting on Android lists (tickets, proposals, others) | Android `tickets()` sends only `limit`; `myRequests()` sends only `limit`/`requester_phone`; no sort/search params in API calls. Sorting would be client-side over the fetched page only. Recommend **defer** Android sorting in this version or explicitly approve client-side sort as a narrow new feature (per prompt rule, sorting is the only allowed new feature and API changes need approval). Do not alter API calls silently. | PO + Android Tech Lead |
| **A18** (new) | Android notifications/history screens | **Out of scope** — no routes/screens exist; `:feature:notifications` and `:feature:history` are empty scaffolds. Designing/implementing them is a new feature, not a visual redesign. Remove from plan. | PO |
| **A19** (new) | New icon/UI dependencies (e.g., `material-icons-extended`, Compose UI test libs) | **Not approved by default.** Use `material-icons-core` + existing drawables + text labels. Any addition requires explicit approval; `visibility`/status icons must compile against core or use text. | Android Tech Lead |
| A6/A13 etc. (other reviews) | Not Android-specific | No comment beyond cross-platform consistency of status labels/terminology per PO D1/D2. | — |

---

## 7. Required plan edits before LLM handoff (Android checklist)

| # | Plan location | Edit required | Finding |
|---|---|---|---|
| 1 | §2.5, Phase 9 diagram (lines 780–796), 9E (line 804) | Correct route count (23 composables; Login outside NavHost); remove notifications/history flow; barcode = in-screen component inside MaterialScreen; fix flow order (Login → Home; Settings via Home gear; Ticket detail branches) | AT-01, AT-09 |
| 2 | Phase 9 flow / 9A (line 800), Phase 0 (lines 374–375), A16 (line 873) | Bottom nav strictly gated on A16; candidate existing destinations only; preview labelled concept; implementation as separate task with back-stack/OIDC/ViewModel/inset criteria | AT-02, AT-12 |
| 3 | 9A line 800; 9B/9C/9D prompts | Replace "Settings keyboard-safe (`imePadding`)" with shared keyboard/IME + edge-to-edge pattern applied to Login, Settings and all form screens; acceptance evidence with keyboard open; preserve CaptureScreen insets | AT-03 |
| 4 | 9C line 802; DoD | My tickets: full state matrix (initial loading, slow-network hint, error+retry, empty, refresh-with-error banner), root-cause note (60s read timeout, `LaunchedEffect(Unit)` reload), preserve approver title split, no preview-only promise; sort removed or gated A17 | AT-04 |
| 5 | Design-system section; 9A line 800; Phase 0 samples | Explicit Android token map light/dark; resolve gradient HeroCard/24dp vs 8–12dp conflict; avoid global shape-token edits without full audit; StatusPill icon + text using core icons only; keep BrandMark/dark theme | AT-05, AT-12 |
| 6 | 9A line 800; 9E line 804 | Login/Settings constraints: show/hide password local-state only; preserve EndpointValidator/OIDC/HTTPS; role labels per PO D2; sign-out behaviour unchanged unless approved | AT-06 |
| 7 | Phase 9 prompt skeleton (lines 773–778) + sub-phases | Add "Do not change" list (ViewModels/repos/API, Room/SyncWorker/DataStore, OCR/CameraX/location/barcode, PDF, OIDC, manifest, Gradle, routes unless A16); OCR stages map to existing state; replacement evidence is existing code to polish | AT-07 |
| 8 | 9A–9E tables, §2.5 | Exact file paths + composable names/line entries; mark `HomeScreen`, `ReviewScreen`, `VisitDetailScreen`, `EditVisitScreen` as out-of-scope legacy; forbid migration into empty `feature:*` modules | AT-08 |
| 9 | 9B/9C/9D | Add acceptance criteria per sub-phase (see §4 AT-09 table); preserve validators/role masking/server pricing/confirmations; New ticket = service types only | AT-09 |
| 10 | DoD line 976, Phase 10 lines 826–827, line 126 | Exact Android commands (`cd android`, `.\gradlew.bat :app:assembleDebug`, `.\gradlew.bat :app:testDebugUnitTest` — confirm task), JVM-only tests note, no new test dependencies without approval, manual emulator evidence checklist | AT-10 |
| 11 | Accessibility row (line 935), DoD | Android-specific rows: ≥48dp including TextButtons/tabs, StatusPill maxLines/font scale, TalkBack labels, dark contrast, error focus/announcement | AT-11 |
| 12 | Phase 0 line 374–375; Android reference line 124 | Token sheet sample (light/dark/360dp/keyboard-open); add ViewModel/data file paths to reading list | AT-12 |

---

## 8. Conclusion

**CONDITIONALLY APPROVED — Android track.**

The Android portion of the plan is directionally sound and respects the app's architecture and runtime constraints. With the corrections above — chiefly removing the non-existent notifications/history flow, gating bottom navigation (A16) properly, broadening the keyboard/edge-to-edge fix to a shared pattern, adding a real state contract for "My tickets", reconciling the style guide with the current Compose theme/components, mapping screens to exact files, and fixing the verification gates — the plan will be safe to hand to the mid-level LLM for Phase 9 one sub-phase at a time.

No Android application code, dependencies, routes or business logic were changed during this review. Web Phases 0–8 remain governed by the PO and Product Architect reviews.
