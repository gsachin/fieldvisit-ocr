---
title: "Dashboard Layer Boundaries"
subtitle: "Anita Field Service Platform — domain, infrastructure, UI and feature scaffolds with CI ratchet"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Dashboard clean-architecture layers and boundary enforcement"
keywords: "dashboard, clean architecture, Next.js, layers, boundaries, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-24-DLB |
| Document version | 1.0 |
| Status | **Layer scaffold and ratchet implemented — application/feature migration continues** |
| Date | 26 November 2026 |
| Owner | Frontend lead / Architect |
| Scope | Dashboard domain, infrastructure, UI, application and feature layers |
| Artifacts | `dashboard/domain`, `dashboard/infrastructure`, `dashboard/components/ui`, `dashboard/features`, `architecture/boundaries.json` |
| Related | [CI Boundary Checks](18_CI_Boundary_Checks_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Layer move, scaffold, CI rules and 35 baseline exceptions |

---

# 1. Outcome

P0-11 is implemented as a **working layer scaffold and ratchet**:

- `dashboard/domain/types.ts` owns the API/domain types.
- `dashboard/infrastructure/api.ts` and `auth.ts` own the API client, session and BFF adapters.
- `dashboard/components/ui/` owns the pure design-system components (`Brand`, `PageHeader`, `Panel`, `EmptyState`).
- `dashboard/application/` and `dashboard/features/` are scaffolded with ownership rules.
- Dashboard imports were updated from `@/lib/*` to `@/domain/*` and `@/infrastructure/*`.
- CI now enforces layer rules and an exact baseline of the remaining violations.

| Evidence | Result |
|---|---|
| Next.js production build | **PASS** |
| Dashboard files scanned | 39 |
| New layer violations | **0** |
| Baseline exceptions | **35** (31 app→infrastructure, 4 component→app) |
| Harness tests | **16 passed** |

---

# 2. Layer graph

```text
app/ routes ──► features/ ──► application/ ──► domain/
     │               │               ▲
     │               └──► components/ui
     │                               │
     └──► components/domain          │
                                     │
                         infrastructure/ (API, auth, BFF)
                                     │
                                  domain/
```

| Layer | May depend on | May not depend on |
|---|---|---|
| `app/` routes | features, application, components, domain | infrastructure (except `app/api/`) |
| `features/*` | application, domain, components/ui, lib | app, infrastructure, another feature |
| `application/` | domain | app, features, components, infrastructure concrete |
| `domain/` | nothing framework-specific | React, Next, app, features, application, infrastructure, components, lib |
| `infrastructure/` | domain, lib | app, features, application, components |
| `components/ui/` | lib | app, features, application, infrastructure, domain |
| `lib/` | domain | app, features, application, infrastructure, components |

---

# 3. What moved

| Item | From | To |
|---|---|---|
| Domain types | `lib/types.ts` | `domain/types.ts` |
| API client | `lib/api.ts` | `infrastructure/api.ts` |
| Session/auth/BFF | `lib/auth.ts` | `infrastructure/auth.ts` |
| `Brand` | `components/Brand.tsx` | `components/ui/Brand.tsx` |
| `PageHeader` | `components/PageHeader.tsx` | `components/ui/PageHeader.tsx` |
| `Panel` | `components/Panel.tsx` | `components/ui/Panel.tsx` |
| `EmptyState` | `components/EmptyState.tsx` | `components/ui/EmptyState.tsx` |

All imports were updated. `lib/format.ts` remains a shared utility and imports `domain/types`.

---

# 4. Feature ownership scaffold

`dashboard/features/` contains one README per feature:

| Feature | Owns |
|---|---|
| approvals | Centre/ticket/quote/material approval queue shell and decisions |
| centres | Centre master, correction and duplicates |
| tickets | Ticket queue/detail, assignment, job status and report view |
| inventory | Part master, movements, availability and variance |
| commercial | Quotes, POs, release and register |
| reports | Report catalogue, filters and exports |
| audit | Audit query and export |
| admin | Users, roles, configuration and imports |
| catalogue | Publication flags, preview and sync (R3) |

Features may depend on `application`, `domain`, `components/ui` and `lib`; they must not import another feature or `infrastructure` directly.

---

# 5. CI ratchet

`architecture/boundaries.json` now has dashboard `layer_rules` and an exact baseline of 35 known edges:

- **31** app routes/actions still import `infrastructure/api`, `infrastructure/auth` or `infrastructure/session-policy`.
- **4** shared components still import an app action.

New violations fail. The baseline is a burndown list, not a waiver:

| Burndown | Target |
|---|---|
| Move page data fetching into `application/` use cases | R1.1 |
| Move feature-specific components into `features/*` | R1.1 |
| Replace component→app action imports with application use cases | R1.1 |
| Remove the 31 app→infrastructure exceptions | R1.1 |

`components/ui` has no business logic and no domain/API imports.

---

# 6. Verification

```bash
cd dashboard
npm run build
```

```text
✓ Compiled successfully
✓ Generating static pages (7/7)
```

```bash
python3 scripts/check_architecture_boundaries.py --scope dashboard
```

```text
Dashboard: 40 TypeScript files, 0 new violations, 35 baseline exceptions
PASSED
```

The build confirms the moved imports, domain types and UI components resolve correctly.

---

# 7. What remains

- Page-level data fetching still lives in app routes; move it into application use cases.
- Server actions still call `infrastructure/api` directly; they are thin today but not yet use-case adapters.
- Feature pages/components still live in `app/`; the `features/*` folders are ownership scaffolds.
- The 35 baseline exceptions must shrink to zero before the dashboard is considered cleanly layered. P0-12 added the `session-policy` edge.
- Zod validation, Vitest/Playwright and accessibility gates remain P0-13/R1.1 work.

---

# 8. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-11 Dashboard layer boundaries | **Done** | Layer move, scaffold, build and CI ratchet |

P0-11 is complete as a scaffold. The application-use-case and feature migration is a named follow-up, not hidden work.
