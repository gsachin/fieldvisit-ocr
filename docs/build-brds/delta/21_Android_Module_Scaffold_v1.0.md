---
title: "Android Module Scaffold"
subtitle: "Anita Field Service Platform — 21 Gradle modules, theme migration and strict boundary checks"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Android clean-architecture module scaffold and first shared-layer migration"
keywords: "Android, Gradle, modules, clean architecture, Compose, boundary checks"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-21-AMS |
| Document version | 1.0 |
| Status | **Scaffold implemented — feature migration continues** |
| Date | 26 November 2026 |
| Owner | Android lead |
| Scope | 21 Gradle modules, `:core:ui` theme migration, module dependency rules |
| Artifacts | `android/settings.gradle.kts`, `android/core/**`, `android/feature/**`, `architecture/boundaries.json` |
| Related | [CI Boundary Checks](18_CI_Boundary_Checks_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Module scaffold, theme migration, strict module rules and build evidence |

---

# 1. Outcome

P0-08 is implemented as a **working scaffold**, not a claim that the full app has been modularised.

- **21 Gradle modules:** `:app` + 10 `:core:*` + 10 `:feature:*`.
- **`:core:ui` is real:** the theme (`Color.kt`, `Theme.kt`, `Type.kt`) and Manrope font moved out of `:app`; `MainActivity` and `AnitaComponents` now import `com.anitamedical.fieldvisit.core.ui.theme`.
- **Module rules are enforced:** `architecture/boundaries.json` records allowed project dependencies; the checker fails new edges.
- **`--strict-modules` is enabled in CI:** missing expected modules now fail.
- **Build and tests pass:** `:app:assembleDebug` succeeds; 30 Android unit tests pass.

| Evidence | Result |
|---|---|
| Gradle modules | 21 (app + 10 core + 10 feature) |
| Module boundary violations | 0 |
| Package boundary violations | 0 |
| `:app:assembleDebug` | BUILD SUCCESSFUL |
| Android unit tests | 30 passed |
| Kotlin files still in `:app` | 57 (theme moved out) |

---

# 2. Module graph

| Module | Type | Allowed project dependencies | Purpose |
|---|---|---|---|
| `:app` | application | all `:core:*` and `:feature:*` | Composition root, navigation host, DI |
| `:core:domain` | Kotlin JVM | none | Pure entities, use cases, repository interfaces |
| `:core:data` | Android library | domain, network, database, security | Repository implementations, mappers |
| `:core:network` | Android library | domain | Retrofit/OkHttp/serialization adapters |
| `:core:database` | Android library | domain | Room entities, DAOs, migrations |
| `:core:security` | Android library | domain | Keystore/encrypted storage |
| `:core:capture` | Android library | domain, ui | CameraX, ML Kit, media |
| `:core:session` | Android library | domain, security | Session state and 401 policy |
| `:core:navigation` | Android library | domain, ui | Route contracts and nav helpers |
| `:core:notifications` | Android library | domain | FCM/in-app notification contracts |
| `:core:ui` | Android library | domain | Theme, design system, shared components |
| `:feature:*` (10) | Android libraries | domain, ui, navigation, session, notifications, capture | Home, centre, equipment, ticket, observation, material, quote, completion, notifications, history |

**Rules:**

- `:app` may depend on core and feature modules.
- A feature may depend on core modules, never on another feature.
- `:core:domain` has no project dependency; it remains pure Kotlin.
- `:core:data` is the only core module that depends on network/database/security.
- `:core:ui` may depend on domain models but not data/database.

The expected feature modules are `home`, `centre`, `equipment`, `ticket`, `observation`, `material`, `quote`, `completion`, `notifications` and `history`.

---

# 3. What moved

| Item | From | To |
|---|---|---|
| Theme colours | `app/.../ui/theme/Color.kt` | `core/ui/.../core/ui/theme/Color.kt` |
| Material theme | `app/.../ui/theme/Theme.kt` | `core/ui/.../core/ui/theme/Theme.kt` |
| Typography | `app/.../ui/theme/Type.kt` | `core/ui/.../core/ui/theme/Type.kt` |
| Manrope font | `app/src/main/res/font/manrope.ttf` | `core/ui/src/main/res/font/manrope.ttf` |
| `AnitaTheme` import | `com.anitamedical.fieldvisit.ui.theme` | `com.anitamedical.fieldvisit.core.ui.theme` |
| `LocalAnitaColors` import | `com.anitamedical.fieldvisit.ui.theme` | `com.anitamedical.fieldvisit.core.ui.theme` |

`:app` now depends on `:core:ui`. The theme is compiled in the library and consumed by the app; it is not duplicated.

---

# 4. Module enforcement

`architecture/boundaries.json` now contains `module_rules`. The checker reads every `build.gradle.kts` and fails:

- a module dependency not in its allowed list;
- a feature-to-feature dependency;
- a missing expected module when `--strict-modules` is used;
- an app dependency outside core/feature.

The package checks from P0-05 remain active: lower layers cannot import `ui`; feature packages cannot import another feature package; the legacy cross-feature pairs stay explicit.

**CI:** the architecture job now runs `python3 scripts/check_architecture_boundaries.py --strict-modules`.

---

# 5. Verification

```bash
cd android
./gradlew :app:assembleDebug
./gradlew :app:testDebugUnitTest
```

```text
BUILD SUCCESSFUL
30 tests, 0 failures
```

```bash
python3 scripts/check_architecture_boundaries.py --strict-modules
```

```text
Android: 57 Kotlin files, 21 Gradle modules, 0 new violations
PASSED
```

The Android unit tests are the existing app tests; they continue to pass after the theme move.

---

# 6. What is deliberately not done

- Feature screens still live in `:app`; the `:feature:*` modules are scaffolds with build files and manifests.
- `:core:data`, `:core:network`, `:core:database`, `:core:security`, `:core:capture`, `:core:session`, `:core:navigation` and `:core:notifications` are scaffolds; their code moves in subsequent tasks.
- `:app` does not yet depend on feature modules; navigation remains in `MainActivity`.
- `:core:domain` has no production entity yet; it is a pure JVM module ready for the first use case.
- The legacy edit/review/capture and service/equipment cross-feature pairs remain until the legacy cleanup.

**This is the scaffold, not the migration.** The next step is to move one vertical slice (session/auth) into `:core:session`/`:core:security` and one feature (home or tickets) into its feature module, then repeat.

---

# 7. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-08 Android module scaffold | **Done** | 21 modules, theme migration, strict rules, build + 30 tests |

P0-08 is complete as a scaffold. Feature migration is a follow-up, not a hidden part of this task.
