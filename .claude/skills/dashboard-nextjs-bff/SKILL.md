---
name: dashboard-nextjs-bff
description: Use when changing, auditing or reasoning about the Next.js 15 dashboard (App Router pages, server actions, role guards, BFF API proxies, session cookies, nav) in the Anita Field Service repo.
---

# Dashboard Next.js + BFF

Use this skill for anything under `dashboard/`. The dashboard is a thin server-rendered console: server components fetch with `apiGet`, mutations are Next server actions that call `apiPost/apiPatch/apiPutForm`, and browser downloads pass through route handlers under `app/api/`.

## 1. File map

| Area | Files |
|---|---|
| Layout/shell | `app/(app)/layout.tsx` (`requireSession` only), `components/Sidebar.tsx`, `components/NavLinks.tsx` |
| Login/session | `app/login/{page,actions}.ts`, `app/auth/callback/route.ts`, `infrastructure/auth.ts`, `infrastructure/oidc.ts`, `infrastructure/session-policy.ts` |
| API client | `infrastructure/api.ts` (identity modes, fetch, errors, upload helpers) |
| Domain | `domain/types.ts`, `domain/schemas.ts` (zod), tests `domain/schemas.test.ts` |
| Helpers | `lib/format.ts`, `lib/inventory-ledger.ts`, `lib/finance-export.ts` (+ tests) |
| Pages | `app/(app)/{queue,tickets,inventory,commercial,reports,centres,submissions,equipment,admin}/**/page.tsx` |
| Actions | page-local `actions.ts`; client forms in `components/{DecisionForm,TicketDecisionForm,MaterialDecisionForm,ModelReviewForm}.tsx` |
| Proxies | `app/api/attachments/[id]`, `app/api/materials/[id]/image`, `app/api/service-reports/[ticketId]/{pdf,signed-copy}`, `app/api/exports/[kind]`, `app/api/commercial/finance-export` |
| Stubs | `application/README.md`, `features/*/README.md`, `domain/README.md`, `infrastructure/README.md` are skeletons only — no feature-based implementation exists |

No `middleware.ts`/`proxy.ts`; guards are per page/action. `features/*` READMEs do not represent implemented modules.

## 2. Page/action review checklist

For every route or change:

1. **Guard**: page calls `requireRole(<set>)`; every server action repeats `requireRole` (never rely on page only); layout calls only `requireSession`.
2. **Role constant**: use the set in `infrastructure/auth.ts` and compare with backend `api/deps.py`; mismatches are bugs (e.g. `/admin/materials` uses `MASTER_DATA_ROLES`, but backend material mutations allow `INVENTORY_ROLES`).
3. **Fetch contract**: check exact query string/params forwarded by `apiGet`. A parsed zod schema is not forwarded if the page only passes selected fields (e.g. `/tickets` parses `listQuerySchema` but only forwards `status` + `limit`, dropping `q`/`cursor`).
4. **Pagination**: prefer backend cursor/`next_cursor` and explicit Next link. Beware hard-coded `limit=100/200`, unpaginated arrays (`balances`, `locations`, `teams`, `users`), and "all rows" pages.
5. **Action validation vs backend**: client-side/action checks (e.g. reject/return comment required only in action) are not invariants. Trace the backend schema/service to confirm server enforcement and error codes.
6. **Idempotency**: mutation actions pass `crypto.randomUUID()` where backend requires `Idempotency-Key` (post/decisions/uploads/creates). Check `apiPost/apiPatch/apiUploadForm` call arguments; a missing key becomes a backend 400.
7. **Error mapping**: `ApiError.code` is mapped to user messages only for listed codes; otherwise raw backend message shows. Check success banner is only rendered after `redirect(...)` from a completed call, and partial failure (e.g. material saved but image failed) is surfaced honestly.
8. **Revalidation/redirect**: actions call `revalidatePath` for page/list and redirect with `?created/updated/decided` or `?error=`; check no stale/false success after failure.
9. **Post/redirect URL state**: preserve filters/tabs/cursors in links; avoid losing state when applying filters.
10. **Types**: update `domain/types.ts` when reading fields; don't render fields not in the API schema (e.g. service report signatures/photos are absent from `ServiceReportOut`).

## 3. BFF/identity rules

- Default `BFF_IDENTITY_MODE=service_key`: sends `X-Service-Key` + `X-Actor-Phone`. Production requires `workload_identity`: short-lived workload JWT (`Authorization`) + `X-Actor-Id` + optional user token (`X-User-Token` from `IDP_TOKEN_COOKIE`).
- Backend treats workload token as `ClientAuth(kind="service")`; only services that call `resolve_actor()` derive the end-user actor. **Read routes that branch on `auth.kind == "service"` lose user scope when called from the dashboard BFF** (tickets, commercial register, change requests, reports/exports, ticket/material reads). Treat this as a known cross-cutting issue, not as proof that the page-level role gate gives record scope.
- Proxies:
  - `/api/attachments/[id]`, `/api/service-reports/[ticketId]/{pdf,signed-copy}` check only `getSession()` and call fetch helpers **without forwarding actor**; backend then sees service context and skips record-level ownership checks. Track against DISC-032 / threat T-03 / audit `AUD-02`.
  - `/api/materials/[id]/image` checks session and forwards `session.phone`; it sets private/no-store, ETag, nosniff.
  - `/api/exports/[kind]` checks `REPORT_VIEW_ROLES`, allow-lists 11 filters, forces format csv/json, sets private/no-store/nosniff; invalid kind 404; upstream errors preserve status.
  - `/api/commercial/finance-export` checks `APPROVER_ROLES`, allow-lists from/to/format via `buildFinanceExportQuery`, sets private/no-store/nosniff.
- Session policy defines 8h absolute / 30m idle but idle is not enforced; there is no middleware/idle timer/CSRF token in code. Do not claim these controls exist.

## 4. Navigation/role pitfalls

- `NavLinks.tsx`: base links `/queue`, `/tickets`, `/commercial`, `/inventory`, `/centres` render for all authenticated roles (no role filter); `/reports` only for `REPORT_VIEW_ROLES`; master links for `master_data_admin|system_admin`; system links for `system_admin`.
- Result: `field_visitor` / `website_admin` / `inventory_user` see dead base links and hit `/no-access`; hiding links is not a security control. Fixing nav alone does not fix backend scope.
- Commercial register rows link `/tickets/{ticket_id}`; `master_data_admin` can open `/commercial` (APPROVER_ROLES) but `/tickets/[id]` gate is `TICKET_APPROVER_ROLES`, so those links dead-end at `/no-access`.
- `/admin/materials` excludes `inventory_user` despite backend `require_inventory_or_service` and DB-15 expectation; `/admin/models` shows list/edit only; no create route UI though `POST /v1/models` exists.

## 5. Adding/assessing a page

- Mirror an existing pattern: `export const dynamic = "force-dynamic"`, `await requireRole(...)`, `await searchParams`, typed `apiGet`, explicit error banner, empty state, `Panel` sections, `StatusPill`.
- Server actions are in `"use server"` files; parse `FormData` explicitly (`formData.getAll("roles")`, checkboxes `"on"`), validate bounds/required fields, pass idempotency key for creates/decisions, redirect on error/success.
- Use `Link`/`<a>` through proxy routes for binaries; never expose storage URLs or service keys.
- Keep accessibility: labels, `aria-label`, `role="alert"`/`role="status"`, field hints, disabled pending buttons.

## 6. Verification

From `dashboard/`:

- `npm run typecheck`
- `npm run lint`
- `npm run test` (vitest; finance-export, inventory-ledger, schema, oidc, session-policy tests)
- `npm run build`
- `npm run test:e2e` (Playwright; current e2e scope is login/a11y, not full role flows)
- `npm run smoke` / `npm run smoke:local` where a stack is available.

Static audit is not a substitute for these checks; report what was and wasn't run.
