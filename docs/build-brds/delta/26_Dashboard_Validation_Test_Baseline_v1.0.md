---
title: "Dashboard Validation and Test Baseline"
subtitle: "Anita Field Service Platform — ESLint, Zod, Vitest, Playwright and axe"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Dashboard validation schemas and CI test baseline"
keywords: "dashboard, Zod, Vitest, Playwright, axe, ESLint, CI, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-26-DVT |
| Document version | 1.0 |
| Status | **Baseline implemented — deeper component/role tests continue** |
| Date | 26 November 2026 |
| Owner | Frontend lead / QA |
| Scope | Dashboard validation schemas, lint, typecheck, unit, build and axe smoke |
| Artifacts | `domain/schemas.ts`, `vitest.config.ts`, `playwright.config.ts`, `tests/e2e/login-a11y.spec.ts`, `.eslintrc.json` |
| Related | [Dashboard Layer Boundaries](24_Dashboard_Layer_Boundaries_v1.0.md), [Session/BFF Spec](25_Dashboard_Session_BFF_Spec_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Zod schemas, Vitest, Playwright axe, ESLint and CI gates |

---

# 1. Outcome

P0-13 is implemented as a **working validation and test baseline**:

- Zod schemas for list queries, login, decisions and attachment IDs;
- Zod wired into login, ticket list filtering and both decision actions;
- ESLint with `next/core-web-vitals`, zero warnings tolerated;
- TypeScript `tsc --noEmit`;
- Vitest with 6 schema tests;
- Playwright axe smoke on the login page;
- production dependency audit: **0 vulnerabilities**;
- Next.js production build passes;
- CI jobs for lint, typecheck, unit tests, build and axe.

| Check | Result |
|---|---|
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | 6 passed |
| `npm run test:e2e` | 1 passed |
| `npm run build` | PASS |
| `npm audit --omit=dev` | 0 vulnerabilities |
| Architecture check | 0 new violations, 35 baseline exceptions |

---

# 2. Validation schemas

| Schema | Use | Rules |
|---|---|---|
| `listQuerySchema` | Ticket/queue list params | Status enum; limit 1–100 default 100; optional `q`, cursor; sort whitelist |
| `loginSchema` | Login form | Phone format; password required, max 200 |
| `decisionSchema` | Queue/ticket decisions | `approve`, `reject`, `return`; comment max 2000 |
| `attachmentIdSchema` | Attachment route | UUID only |

Wired into:

- `app/login/actions.ts`;
- `app/(app)/tickets/page.tsx`;
- `app/(app)/queue/[id]/actions.ts`;
- `app/(app)/tickets/[id]/actions.ts`.

Invalid input fails before the API call; field/error messages remain user-facing and no PII is put in URLs.

## 2.1 Why these schemas

- The list schema removes the hard-coded 100 cap assumption and rejects unknown status/sort values.
- The login schema normalises whitespace and rejects an empty or oversized password before the backend.
- Decision validation prevents arbitrary action strings from reaching the API.
- Attachment IDs cannot contain path fragments.

---

# 3. Test layers

| Layer | Tool | Current coverage | Next |
|---|---|---|---|
| Lint | ESLint `next/core-web-vitals` | All dashboard files | Add boundary-aware rules/import checks |
| Types | `tsc --noEmit` | All dashboard files | Keep zero-error gate |
| Unit | Vitest | Schema validation (6 tests) | Domain policies, money/GST, mappers |
| Component | Not yet | — | React Testing Library + MSW |
| E2E | Playwright | Login axe smoke | Approval, quote/PO, completion, admin |
| Accessibility | axe | Login page serious/critical = 0 | All routes, keyboard/focus |
| Contract | Python harness | OpenAPI + dashboard manifest | Expand write operations |

The axe smoke asserts **zero serious or critical** violations on the login page. It is a gate, not a one-off audit.

---

# 4. CI

`.github/workflows/architecture.yml` now has:

1. **dashboard** job — `npm ci`, lint, typecheck, Vitest, build.
2. **dashboard-a11y** job — installs Chromium and runs the Playwright axe smoke.

Existing jobs still run architecture boundaries, backend tests, contract parity and consumer manifests.

**Environment:** CI supplies a test-only `JWT_SECRET`/issuer; no production secret is required for the dashboard build.

---

# 5. Dependency audit

- Production dependencies: **0 vulnerabilities** after upgrading Next to 15.5.29, Zod to 4.6.7 and overriding PostCSS to 8.5.33.
- Dev tooling still reports advisories from the ESLint 8 dependency tree. ESLint 8 is deprecated; migration to ESLint 9 flat config is a follow-up.
- The override is recorded in `package.json`; it must be rechecked when Next changes its PostCSS range.

---

# 6. What remains

- Component tests with React Testing Library and MSW.
- Playwright role projects and seeded flows for approval, quote/PO, completion and admin.
- Axe on every route and interactive state; keyboard/focus tests.
- Visual regression and route JS budgets.
- Migration from ESLint 8 to ESLint 9.
- Coverage thresholds (domain/application 90%).
- Contract tests for dashboard write operations.

These are R1.1 quality work; P0-13 establishes the harness and the first gates.

---

# 7. Verification

```bash
cd dashboard
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm audit --omit=dev
```

```text
lint: PASS
typecheck: PASS
Vitest: 6 passed
Playwright: 1 passed
build: PASS
production audit: 0 vulnerabilities
```

---

# 8. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-13 Dashboard validation and test baseline | **Done** | Zod schemas, Vitest, Playwright axe, ESLint and CI |

P0-13 is complete as a baseline. Deeper component/role coverage and ESLint 9 are named follow-ups.
