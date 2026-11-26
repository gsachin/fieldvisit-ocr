---
title: "Dashboard Delta LLD"
subtitle: "Anita Field Service Platform — line-item delta design for the operations console"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Delta low-level design for the Anita Medical dashboard"
keywords: "dashboard, delta LLD, pages, server actions, approvals, inventory"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-01-LLD |
| Document version | 1.0 |
| Status | For build review |
| Date | 26 November 2026 |
| Source BRD | `01_Dashboard_BRD_v1.0.md` |
| Code baseline | `dashboard/app/`, `dashboard/components/`, `dashboard/lib/` |
| Related | `01_Dashboard_Delta_HLD_v1.0.md`, `02_Backend_Delta_LLD_v1.0.md` |

---

# 1. Scope

This LLD reviews all 30 Dashboard build line items (DB-01–DB-30) against the current code. It designs only the delta. Implemented items are marked **No delta** and retain their existing behaviour; Partial/Wrong/Missing items receive a concrete change.

**Status summary:** 8 Implemented, 10 Partial, 2 Wrong, 9 Missing, 1 Decision.

---

# 2. Current file map

| Layer | Files |
|---|---|
| App routes | `dashboard/app/(app)/queue`, `tickets`, `inventory`, `centres`, `submissions`, `no-access`; `app/login` |
| Components | `Sidebar.tsx`, `NavLinks.tsx`, `PageHeader.tsx`, `Panel.tsx`, `StatusPill.tsx`, `DiffTable.tsx`, `AttachmentGrid.tsx`, `MatchList.tsx`, decision forms |
| Data/auth | `lib/api.ts` (dev/pilot service key/actor; production target workload identity), `lib/auth.ts` (session/roles), `lib/types.ts`, `lib/format.ts` |
| Attachment proxy | `app/api/attachments/[id]/route.ts` |
| Server actions | Page-local `actions.ts` for login, queue, ticket and inventory decisions |

The page set is intentionally small; most new modules have no files yet.

---

# 3. Line-item review

| ID | Current implementation and evidence | Status | Delta design | Verification |
|---|---|---|---|---|
| DB-01 | Login form, `POST /v1/auth/login`, HTTP-only cookie, `requireSession`, no-access page (`app/login`, `lib/auth.ts`) | Implemented | No delta. Keep; add session-expiry message and sign-out regression | Login/role tests |
| DB-02 | Static `NavLinks` with Approvals, Tickets, Inventory, Centres; layout does not filter by role | **Wrong** | Role→module map; render only permitted links; route guard remains server-side; add admin/report/quote/catalogue links for permitted roles | Role matrix; direct-URL test |
| DB-03 | Centre queue and detail with status filter, diff, evidence, duplicates, decisions | Implemented | No delta. Add pagination and freshness only as part of shared list layer | Queue UAT |
| DB-04 | Submission review read-only with OCR/extraction/evidence/quality | Implemented | No delta. Add link from ticket detail where relevant | Submission UAT |
| DB-05 | Duplicate candidates with scores/reasons on proposal detail | Implemented | No delta; add explicit “link to existing” or “abandon” action if API supports | Duplicate UAT |
| DB-06 | Centre search and detail | Implemented | No delta; add correction entry point (DB-07) | Centre UAT |
| DB-07 | Centre detail is read-only | Partial | Add “Propose correction” form; submit `POST /v1/centres/{id}/change-requests`; show current/proposed; role gate master data | Correction UAT |
| DB-08 | Model master has API only; no dashboard page | Partial | Add `/inventory/models` or `/admin/models` list/form; fields product code, name, brand, family, public description, publication flag | Model CRUD test |
| DB-09 | Equipment list/history available via API; no dashboard view | Partial | Add equipment tab on centre detail and equipment detail/history page; show serial, Equipment CRM ID, contract/SW | Equipment UAT |
| DB-10 | Ticket list requests `limit=100`, filters status only, ignores cursor, no search | **Wrong** | Shared list contract: server-side `q`, filters, cursor, stable sort; remove hard cap; show total/next | Search/pagination UAT |
| DB-11 | Ticket detail, history, approve/reject/return, materials/evidence/feedback read | Implemented | No delta; add service report/assignment panels as separate delta | Ticket UAT |
| DB-12 | No assignment field/API/UI | Missing | Add assignee selector and reason dialog; API `PATCH /v1/tickets/{id}/assignment`; audit and notification | Assignment UAT |
| DB-13 | No job status fields/UI | Missing | Add job status panel (Parts Awaited/Incomplete/Under Observation/Complete), reason and dates; API fields | Job-status UAT |
| DB-14 | Inventory proposed queue, decision, balances | Implemented | No delta; add part/price columns when API available | Inventory UAT |
| DB-15 | No part master page | Missing | Add `/inventory/materials` list/form with price, GST, HSN, image, barcode, locations | Part master UAT |
| DB-16 | Balances only; no availability/variance/price view | Partial | Add `/inventory/availability` filters, on-hand/proposed, min-level alerts, variance, stock value | Availability UAT |
| DB-17 | No quotation screens | Missing | Add `/quotes` and `/quotes/[id]`; lines, GST, totals, PDF, approve/return | Quote UAT |
| DB-18 | No PO/release screens | Missing | Add `/purchase-orders` capture and release; mandatory PO number/PAN/GSTIN/document | PO UAT |
| DB-19 | No quotation/PO register | Missing | Add register with filters, conversion, export | Register UAT |
| DB-20 | No service report view | Partial | Add service report panel/route; PDF proxy; report number/signatures/photos/missing items | Report UAT |
| DB-21 | Ticket detail shows materials/evidence but no completion readiness | Partial | Add completion readiness panel and links to missing items | Completion UAT |
| DB-22 | Feedback rating/comment displayed read-only | Implemented | No delta | Feedback regression |
| DB-23 | No reports/exports | Missing | Add `/reports` catalogue, filters, export job and download | Report UAT |
| DB-24 | Audit rows exist; no viewer | Partial | Add `/audit` searchable viewer with before/after, request ID, export | Audit UAT |
| DB-25 | User provisioning CLI only | Partial | Add `/admin/users` create/edit/deactivate, roles/teams, reset/revoke, last sign-in | User admin UAT |
| DB-26 | Configuration is env/seed only | Partial | Add `/admin/config` sections for ticket types, rules, templates, identifiers, categories, retention | Config UAT |
| DB-27 | No import UI | Missing | Add `/admin/import`: upload, dry run, error rows, commit, log | Import UAT |
| DB-28 | No catalogue monitor | Missing | Add `/catalogue` preview, publish flags, sync status/retry | Catalogue UAT |
| DB-29 | Notification queues only; no delivery monitor | Partial | Add outbox/delivery errors, retry, ageing; link to ticket | Notification UAT |
| DB-30 | No billing | Decision | Design only after D-06; finance role gates, invoice/payment/credit note views | Decision |

---

# 4. Detailed deltas

## 4.1 D-LLD-01 — Role-aware shell (DB-02)

**Current:** `components/NavLinks.tsx` exports a fixed array; `app/(app)/layout.tsx` renders it for every authenticated user.

**Delta:**
- Add `lib/navigation.ts` with a module descriptor:
  `{ href, label, roles: RoleCode[], group }`.
- `NavLinks` receives the session roles and filters; group by Approvals, Operations, Commercial, Assurance, Administration.
- Keep `requireRole` on every page; the nav is a convenience, not a control.
- Add a “no access” state for a signed-in user with no internal role.
- Tests: each role sees only permitted links; direct URL still redirects/403s.

## 4.2 D-LLD-02 — Shared list/search contract (DB-10, DB-03, DB-16, DB-19, DB-23, DB-24)

**Current:** pages call `GET ...?limit=100` and ignore `next_cursor`; only centres has a search box.

**Delta:**
- Add `lib/list.ts` with a `ListQuery` type (`q`, filters, cursor, limit, sort) and a `fetchPage` helper.
- Each list page renders a filter bar, a paginated table, result count, next/previous, empty/error/retry and freshness.
- Use URL search params for shareable filters; debounce search.
- Do not load all rows into the browser; server-side filtering only.
- Acceptance: 500-row dataset paginates; filters combine; browser back restores state.

## 4.3 D-LLD-03 — Centre correction (DB-07)

- Add `CentreEditForm` using the existing `CentreValues`/`AddressValues` types.
- Submit a change request with a mandatory reason; display a diff preview before submit.
- On success, show pending status and link to the approval queue.
- Fields: name, owner/contact, phones, address lines, locality, district, state, PIN, post office, services, working hours, coordinates.
- Validation mirrors API: phone E.164, PIN six digits, required fields.

## 4.4 D-LLD-04 — Model, equipment and part master (DB-08, DB-09, DB-15)

- Add a reusable `MasterForm` pattern with sectioned fields and server validation.
- Model form: product code (unique), name, brand, family, active, public description, publication flag.
- Equipment detail: centre, make, model link, serial, Equipment CRM ID, contract status/reference, software version, install/warranty dates, nameplate evidence, history.
- Part form: part number (unique), description, category, unit, sale price (INR), GST rate, HSN/SAC, image upload, barcode, stock locations, minimum level, active.
- Image upload uses the attachment API and shows a preview; price/GST validated server-side.

## 4.5 D-LLD-05 — Quotation, PO and release (DB-17–DB-19)

- `/quotes`: list with customer, Ticket ID/CRM ID, value, status, age, delivery.
- `/quotes/[id]`: line table (description, HSN/SAC, qty, rate, discount, GST, amount), totals, PDF download, approve/return, send/resend.
- `/purchase-orders`: capture form with PO number (mandatory), date, value, billing/delivery address, PAN, GSTIN, contacts, document upload, terms.
- Release panel: quotation + PO + stock approval; show blocked reasons.
- `/commercial/register`: combined quote/PO register, conversion and ageing.
- All money displayed from server-calculated values; no client-side totals as source of truth.

## 4.6 D-LLD-06 — Service report and completion (DB-20, DB-21)

- Add a “Completion” panel on ticket detail:
  - Job status, Service Report No., report PDF download, replacement photos, material approvals, manager approval, verification state.
  - Missing items as links to the responsible screen/role.
- Add `/service-reports/[id]` or a ticket tab; PDF streamed through the authenticated proxy.
- Do not expose a public report URL.

## 4.7 D-LLD-07 — Reports, exports and audit (DB-23, DB-24)

- `/reports`: report catalogue cards (RS-01…RS-15), parameter form, run, result summary and export.
- Export creates a job and returns a download; show status/failure.
- `/audit`: filter by actor, entity, action, date, request ID; detail shows before/after and related record; export.
- All report/export queries are role-gated; PII fields follow the export allow-list.

## 4.8 D-LLD-08 — Administration, import, catalogue, notifications (DB-25–DB-29)

- `/admin/users`: user table, create/edit panel, role/team assignment, deactivate/reactivate, reset password/revoke.
- `/admin/config`: tabs for ticket types, approval rules, templates, identifier formats, contract statuses, material categories, retention.
- `/admin/import`: file upload, dry-run result, row errors, commit, history.
- `/catalogue`: approved model projection preview, publish toggles, last sync/error and retry.
- `/notifications`: outbox/delivery list, status, attempts, retry, link to ticket.

## 4.9 Backend contracts required

| UI delta | API contract |
|---|---|
| Role nav | Session roles (existing) |
| Search/pagination | `q`, filters, `cursor`, `limit`, `next_cursor` on every list |
| Assignment/job status | `PATCH /v1/tickets/{id}/assignment`, job-status fields/endpoint |
| Service report | `GET /v1/service-reports/{id}` or ticket report endpoint, PDF proxy |
| Part master/prices | Material CRUD, image upload, barcode lookup |
| Quotes/POs | Commercial APIs (Backend LLD) |
| Reports/exports | Report catalogue/run/export APIs |
| Audit | Audit query/export API |
| Users/config/import | IAM/config/import APIs |
| Catalogue | Publication projection/sync APIs |

---

# 5. Test delta

| Test | Type | Covers |
|---|---|---|
| Role matrix | E2E | DB-02, DB-25, DB-28 |
| Paginated 500-row lists | E2E | DB-10, DB-16, DB-19, DB-23, DB-24 |
| Centre correction | E2E | DB-07 |
| Model/equipment/part CRUD | E2E | DB-08, DB-09, DB-15 |
| Quote GST/PDF/approval | E2E | DB-17 |
| PO capture/release | E2E | DB-18, DB-19 |
| Report/export reconciliation | E2E | DB-23 |
| Audit reconstruction | E2E | DB-24 |
| User/role/team change | E2E | DB-25 |
| Import dry run/commit | E2E | DB-27 |
| Catalogue privacy | E2E | DB-28 |
| Notification retry | E2E | DB-29 |
| Regression: existing queue/detail | E2E | DB-03–DB-06, DB-11, DB-14, DB-22 |

---

# 6. No-delta register

DB-01, DB-03, DB-04, DB-05, DB-06, DB-11, DB-14 and DB-22 are implemented. Keep their current code, add only the shared pagination/role hooks where they touch the shell, and retain their existing tests. A regression failure in any of them blocks the delta release.

# 7. Risks

- Role-filtered nav can expose a route through a stale link; every page still needs `requireRole`.
- Removing the 100-row cap may expose API performance limits; coordinate with Backend pagination.
- Quote/PO totals must come from the server; client-side recalc is display-only.
- Service report PDFs contain customer signatures; proxy and role checks are mandatory.
- Export allow-lists must be reviewed before Q&A.

# Appendix — Modular architecture

Production standard: [Production Architecture Addendum](05_Production_Architecture_Addendum_v1.0.md) §4 and §5.

| Layer / module | Responsibility | Dependency rule |
|---|---|---|
| `app/` routes | Route entry, layouts, server components | May call feature/application; no business logic |
| `features/*` | Feature UI, thin action adapters, schemas | Depends on application/domain/ui; no direct infrastructure or feature-to-feature import |
| `domain/` | Types, policies, validation rules | No React/Next dependency |
| `application/` | Use cases and server actions | Orchestrates domain and ports |
| `infrastructure/` | API client, auth/session, repositories, BFF adapters | Implements interfaces; no UI |
| `components/ui/` | Design system | No business logic |
| `lib/` | Shared utilities and errors | No feature-specific logic |

Each DB item in §3 maps to a feature route/component in this structure; the delta design does not place API calls in components.

## Production controls

The normative controls are in the [Production Readiness Control Book](06_Production_Readiness_Control_Book_v1.0.md) §8: layer/ownership matrix, CI boundary checks, session/BFF, error/validation, URL/pagination, caching, accessibility, performance, testing, headers/uploads, concurrency and commercial rules.
- Session: Secure/HttpOnly/SameSite cookie, 8 h absolute/30 min idle, revocation ≤60 s, admin MFA, CSRF/origin check, record-scope action checks.
- Error: `AppError`/`ActionResult<T>`, problem+JSON mapping, `error.tsx`, request ID, no PII in URLs/logs.
- Validation: Zod per feature, `ListQuerySchema` with sort whitelist/limit 100/cursor, OpenAPI drift check.
- Tests: Vitest 90% domain/application, RTL, MSW, Playwright role projects, axe/Lighthouse, contract.
- Headers/uploads: nonce CSP/HSTS/nosniff, proxy `private,no-store`, upload MIME/size/AV/EXIF, export allow-list/download audit.
