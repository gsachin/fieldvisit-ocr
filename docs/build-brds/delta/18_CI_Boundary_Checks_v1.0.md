---
title: "CI Boundary Checks"
subtitle: "Anita Field Service Platform — enforceable module and layer rules for backend, Android and dashboard"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Architecture boundary ratchet, baseline exceptions and CI gate"
keywords: "CI, architecture tests, module boundaries, clean architecture, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-18-CI |
| Document version | 1.0 |
| Status | **Implemented — CI gate active; baseline ratchet** |
| Date | 26 November 2026 |
| Owner | Architect / DevOps |
| Scope | Backend, Android and dashboard dependency rules from Doc 17 |
| Artifacts | `scripts/check_architecture_boundaries.py`, `architecture/boundaries.json`, `.github/workflows/architecture.yml` |
| Related | [Contract Baseline](17_Phase0_Contract_and_Boundary_Baseline_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Boundary checker, baseline, tests and CI workflow |

---

# 1. Outcome

P0-05 is implemented as a **ratchet**, not a big-bang refactor:

- New forbidden edges fail the build.
- Known monolith/legacy edges are recorded as exact baseline exceptions.
- The baseline can only shrink; adding a new exception requires an architecture decision.
- The same checker runs locally and in GitHub Actions.

**Current result:**

```text
Backend: 84 modules, 0 new violations, 18 baseline exceptions
Android: 60 Kotlin files, 0 new violations
  WARN Android module extraction pending; package checks enforced
Dashboard: 39 TypeScript files, 0 new violations, 4 baseline exceptions
PASSED
```

The Android warning is deliberate: the app is still a single `:app` module. Package rules are enforced now; `--strict-modules` turns the warning into a failure after P0-08 creates the target modules.

---

# 2. Rules enforced

## 2.1 Backend

| Rule | Why |
|---|---|
| `app.api_schemas` must not import `app.services`, `app.api`, `app.db.session` or `app.main` | DTOs must not depend on business logic, routes, sessions or the composition root |
| `app.db` must not import `app.services`, `app.api`, `app.api_schemas` or `app.main` | Persistence must not depend on services or HTTP |
| `app.extraction` must not import `app.api`, `app.db` or `app.main` | Extraction is a domain capability, not an HTTP/DB layer |
| `app.integrations` must not import `app.api`, `app.services`, `app.db` or `app.main` | Provider adapters implement ports; they do not call services |
| `app.services` must not import `app.api`, `app.api_schemas` or `app.main` | Services must not depend on routes/DTOs or the composition root |
| Service-to-service edges must be in the allowed graph | Prevents new coupling before extraction |
| Service graph must be acyclic | Prevents circular domain dependencies |

**Allowed service edges:** auth→identity; centres→audit/identity/notifications; extraction→audit; history→inventory/masters/submissions/tickets; identity→audit; inventory→audit/notifications/pagination; masters→audit/pagination; matching→identity; submissions→audit/identity; tickets→audit/notifications/pagination; verification→audit/notifications.

## 2.2 Android

| Rule | Why |
|---|---|
| `data`, `db`, `sync`, `ocr`, `location`, `util` must not import `ui` | Lower layers must not depend on screens |
| A `ui.<feature>` package must not import another `ui.<feature>` package | Features are independent; shared UI goes to `ui.components`/`ui.theme` |
| Cross-feature exceptions are explicit pairs | Current legacy pairs are edit→review, review→capture, service→equipment |
| Target modules are checked when present | `--strict-modules` fails until `:core:*`/`:feature:*` exist |

## 2.3 Dashboard

| Rule | Why |
|---|---|
| `components` must not import `app` | Shared components must not depend on a feature action/page |
| `lib` must not import `app` or `components` | Shared library stays below the UI |
| Client components must not import `lib/api` or `lib/auth` | These modules use server-only credentials/session |
| Shared components must not import `lib/api` or `lib/auth` | Prevents service-key leakage into shared UI |
| Dashboard features must not import another feature | Features stay independent |

---

# 3. Baseline exceptions

The baseline is exact, not prefix-wide. A new import path does not inherit an old exception.

## 3.1 Backend — 18

| Category | Count | Examples |
|---|---:|---|
| Services importing `app.api.errors` | 9 | tickets, centres, inventory, masters, submissions, verification, extraction, identity, pagination |
| Services importing `app.api_schemas` | 7 | addresses, centres, inventory, masters, matching, submissions, tickets |
| Extraction importing `services.identity` | 1 | `extraction.centre_validation` |
| Geocoding adapters importing `app.api.errors` | 2 | nominatim, null |

These are known modular-monolith edges. The target is to move shared errors to a neutral kernel, move DTOs to service contracts, and remove the extraction→service edge. The baseline is expected to shrink during service extraction.

## 3.2 Dashboard — 4

| Component | Imports | Disposition |
|---|---|---|
| `DecisionForm.tsx` | queue action | Move into the queue feature |
| `MaterialDecisionForm.tsx` | inventory action | Move into the inventory feature |
| `TicketDecisionForm.tsx` | ticket action | Move into the tickets feature |
| `Sidebar.tsx` | login action | Move sign-out to a shell/session action |

## 3.3 Android — 3 allowed pairs, no violations

| Pair | Disposition |
|---|---|
| edit→review | Legacy screens; remove with the legacy flow |
| review→capture | Legacy screens; remove with the legacy flow |
| service→equipment | Move shared equipment form to `ui.components` or a feature API |

---

# 4. How to run

```bash
python3 scripts/check_architecture_boundaries.py
python3 scripts/check_architecture_boundaries.py --scope backend
python3 scripts/check_architecture_boundaries.py --print-baseline
python3 scripts/check_architecture_boundaries.py --strict-modules
```

The checker also has unit tests:

```bash
backend/.venv/bin/pytest scripts/tests -q
```

Expected: all harness tests pass (`16 passed` at this baseline).

## 4.1 CI

`.github/workflows/architecture.yml` runs on every pull request and on `main`:

1. **Module and layer boundaries** — runs the checker.
2. **API and Android contract parity** — installs backend dependencies and runs the existing parity script.

A failed job blocks merge.

---

# 5. Baseline policy

1. Do not add a baseline entry to hide a new violation.
2. Fix the edge, or move the shared type/port to a neutral module.
3. A baseline change requires an architecture decision and a dated comment in the PR.
4. Remove a baseline entry when the edge is gone; the checker will report it as an unused baseline? (current version does not fail on unused, but review does).
5. `--strict-modules` becomes mandatory after P0-08 creates the Android modules.

---

# 6. Migration path

| Step | Action | Gate |
|---|---|---|
| Now | Package-level ratchet for Android; service graph for backend; dashboard zone rules | P0-05 |
| P0-08 | Create `:core:*` and `:feature:*` modules; move code; enable `--strict-modules` | Phase 0 |
| Service extraction | Replace baseline service→API/DTO edges with ports/contracts; shrink baseline to zero | R1.1/R1.2 |
| Dashboard features | Move decision forms into feature folders; remove four component→app exceptions | R1.1 |
| Legacy Android cleanup | Remove edit/review/capture and service/equipment cross-feature pairs | R1.1 |

---

# 7. Limitations

- Backend is still a modular monolith; the checker enforces the current service graph, not separate deployables.
- Android is still one Gradle module; the checker enforces packages, not Gradle project dependencies. The warning is a migration task, not a hidden pass.
- Dashboard has no ESLint configuration; the boundary checker is a CI script, not an editor-time rule.
- The checker does not inspect dynamic imports or reflection. Those remain code-review items.
- `lib/api`/`lib/auth` are not yet marked with the `server-only` package; the checker prevents client/shared imports. Adding the package is a later hardening step.

---

# 8. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-05 CI module-boundary checks | **Done** | Checker, config, tests and workflow |

**Result:** new boundary violations fail CI; 18 backend and 4 dashboard baseline exceptions are explicit; Android package rules pass with a module-extraction warning. The baseline is a ratchet, not a waiver.
