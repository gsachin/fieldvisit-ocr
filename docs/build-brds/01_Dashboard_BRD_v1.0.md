---
title: "Dashboard Build BRD"
subtitle: "Anita Field Service Platform — internal operations console"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Build requirements for the Anita Medical operations dashboard"
keywords: "dashboard, approvals, inventory, quotations, reports, administration"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | BUILD-01-DASH |
| Document title | Dashboard Build BRD — Operations Console |
| Document version | 1.0 |
| Status | For build planning and estimation |
| Date | 26 November 2026 |
| Source baseline | `Anita_Medical_Field_Service_BRD_v2.2.docx` (consolidated BRD) |
| Build owner | Dashboard product owner |
| Related | `00_Program_Index_v1.0.md`, `02_Backend_Microservices_BRD_v1.0.md`, `03_Android_App_BRD_v1.0.md` |
| Scope | Internal web operations console used by managers, master data, stores, finance, website and system administrators |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Initial build BRD derived from consolidated v2.2 |

---

# 1. Purpose and scope

The dashboard is the **internal operations console** for Anita's service business. It is not a field-capture app and not a customer portal. It lets authorised staff approve proposals and tickets, maintain master data, control inventory, review and approve quotations and POs, monitor service reports, run reports, inspect audit, administer users and configuration, and publish approved catalogue content.

## 1.1 In scope

- Authentication, role gates and role-scoped navigation.
- Centre proposal review and approval, including evidence, OCR fields, duplicate candidates and before/after values.
- Submission and evidence review.
- Centre/address master search, detail and correction through change requests.
- Model and equipment master administration and service history.
- Ticket/CRM ID queue, search, filters, detail, approval, assignment and reassignment.
- Job status, parts-request visibility and parts-release oversight.
- Material movement approval, inventory balances, part master administration, availability and variance.
- Quotation review/approval, delivery status, PO capture and parts release.
- Service report view/download, completion and verification oversight, feedback view.
- Reports, exports, audit viewer, user/role/team administration, configuration and bulk import.
- Catalogue publication flags and sync monitoring.
- Billing module if FR-061 is approved.

## 1.2 Out of scope

- Field capture, camera, OCR on device, offline field queue and customer code entry — Android app.
- Customer or public-facing service history — Website/Catalogue Portal or customer channel.
- Backend domain logic and data ownership — Backend Microservices BRD.
- Public catalogue browsing — Website/Catalogue Portal BRD.
- Billing if D-06 is not approved.

## 1.3 Current baseline

The current Next.js console has login, a centre approval queue and detail, a ticket queue and detail, inventory movement approval and balances, centre search/detail, and submission review. It does **not** yet have role-filtered navigation, ticket search/pagination, assignment, job status, quotation/PO, service report, reports, audit viewer, user administration, configuration, bulk import or catalogue screens. This BRD defines the full build; the current state is noted per requirement.

---

# 2. Surface context and users

## 2.1 Architecture context

```text
Browser ──► Next.js App Router (server components/actions)
                 │  HTTP-only session cookie
                 ▼
            Dashboard BFF ──► API Gateway ──► domain services
                 │  server-side service key + actor phone
                 ▼
            Attachment proxy (authorised)
```

- The browser never holds the service key or a long-lived access token.
- The BFF adds the service key and the signed-in actor's phone; the API enforces roles and data scope.
- Every page verifies the session and required role **server-side** before loading data.
- All timestamps display in IST; API timestamps are UTC.

## 2.2 Roles

| Role | Dashboard use |
|---|---|
| Reporting manager / supervisor | Approvals, ticket queue, assignment, team performance, reports |
| Master-data administrator | Centre/address/model proposals, duplicates, master records |
| Inventory / stores user | Part master, movement approval, balances, variance, availability |
| Finance / commercial approver (to confirm) | Quotation/PO approval, GST totals, conversion reporting |
| Website / content administrator | Catalogue publication fields and sync status |
| System administrator | Users, roles, teams, configuration, audit, retention, integrations |
| Field visitor / engineer | **No dashboard access**; Android app only |

## 2.3 Role and module matrix

| Module | Manager | Master data | Inventory | Finance | Website | System admin |
|---|---|---|---|---|---|---|
| Centre approvals | Yes | Yes | No | No | No | Yes |
| Centre master | Read | Yes | Read | No | No | Yes |
| Model/equipment master | Read | Yes | Read | No | No | Yes |
| Ticket approvals/assignment | Yes | No | No | No | No | Yes |
| Inventory movements/balances | Read | Read | Yes | Read | No | Yes |
| Part master and prices | Read | Read | Yes | Read | No | Yes |
| Quotations/POs | Approve | No | Stock release | Approve | No | Yes |
| Service reports/completion | Read | No | No | No | No | Yes |
| Reports/exports | Yes | Yes | Yes | Yes | Catalogue only | Yes |
| Audit viewer | Read | Read | Read | Read | No | Yes |
| User/role/team admin | No | No | No | No | No | Yes |
| Configuration | No | Model/centre only | Material only | Quote rules | Catalogue only | Yes |
| Catalogue publication | No | No | No | No | Yes | Yes |
| Billing (if approved) | Read | No | No | Yes | No | Yes |

A user with multiple roles receives the union, but a module must still enforce its own role gate and data scope. Hiding a menu item is not a control.

---

# 3. Functional requirements

Priority uses MoSCoW. The **Release · current** column gives the target release and the current implementation state (Implemented, Partial or Planned).

| ID | Build requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| DB-01 | Sign in with phone and password, set an HTTP-only session cookie, verify role claims, sign out, and refuse a field-only user with a no-access page. | FR-002, FR-037 | Must | R1.1 · Partial |
| DB-02 | Render navigation from the user's roles, hide modules the user cannot access, and enforce the same scope on every server page and action. | FR-037, FR-038 | Must | R1.1 · Partial |
| DB-03 | Show the centre proposal queue with kind, centre/district, requester, age and status; filter by status; open a proposal detail. | FR-020, FR-010 | Must | R1 · Implemented |
| DB-04 | Show submission evidence, OCR text, extracted fields, quality warnings, auto-fixes, location and missing fields read-only. | FR-001, FR-003, FR-007, FR-008 | Must | R1 · Implemented |
| DB-05 | Show duplicate candidates with score and reasons; allow the reviewer to link a proposal to the existing centre or reject it as a duplicate. | FR-009, FR-010 | Must | R1 · Implemented |
| DB-06 | Search and open approved centres; show address, contacts, services, hours, coordinates, version and audit metadata. | FR-011, FR-012 | Must | R1 · Implemented |
| DB-07 | Correct centre/address fields through a change request; show current versus proposed values and preserve version history. | FR-040, FR-010 | Must | R1.1 · Partial |
| DB-08 | Create, edit, activate and deactivate models; maintain product code, brand, family, public description and publication flag. | FR-016 | Must | R1.1 · Partial |
| DB-09 | View equipment records and service history by centre, serial, Equipment CRM ID and model; show contract status and software version. | FR-013, FR-026 | Must | R1.1 · Partial |
| DB-10 | Search and filter the ticket queue by Ticket ID, CRM ID, Service Report No., hospital, city, machine, engineer, type, status, job status and date; paginate beyond 100 rows. | FR-022, FR-030, FR-049 | Must | R1.1 · Partial |
| DB-11 | Show ticket detail with centre/equipment, identifier set, reason, location, materials, evidence, history and approval actions. | FR-020, FR-021 | Must | R1 · Implemented |
| DB-12 | Assign a Ticket ID to an engineer and reassign it with a mandatory reason; notify both engineers and retain assignment history. | FR-039 | Must | R1.1 · Planned |
| DB-13 | Show job status (Parts Awaited, Incomplete, Under Observation, Complete), incompletion reason, follow-up date and ageing. | FR-047 | Must | R1.1 · Planned |
| DB-14 | Show proposed material movements with part, quantity, status, reason, stock location and evidence; approve or reject with a comment. | FR-023, FR-024, FR-025 | Must | R1 · Implemented |
| DB-15 | Maintain the part master: part number, description, category, unit, sale price, GST rate, HSN/SAC, image, barcode, locations and minimum level. | FR-051, FR-052 | Must | R1.2 · Planned |
| DB-16 | Show inventory availability by location, proposed and approved movements, consumption, returns, damage, adjustments, minimum-level alerts and stock value. | FR-050, FR-054 | Must | R1.2 · Partial |
| DB-17 | Review a quotation, see line-level GST and totals, approve or return it, and download the PDF. | FR-055, FR-058, FR-060 | Must | R1.2 · Planned |
| DB-18 | Show quotation delivery status; capture a PO number, date, value, GSTIN/PAN, document image and terms; approve parts release. | FR-056, FR-057 | Must | R1.2 · Planned |
| DB-19 | Provide a quotation and PO register with filters by customer, centre, Ticket ID/CRM ID, engineer, date, value and status; show conversion. | FR-059 | Must | R1.2 · Planned |
| DB-20 | View and download the generated Service Report; show report number, signatures, replacement photos and missing-evidence state. | FR-062, FR-063 | Must | R1.1 · Partial |
| DB-21 | Show completion readiness: job status, report, photos, material approvals, manager approval and customer verification. | FR-027, FR-028, FR-064 | Must | R1.1 · Partial |
| DB-22 | Show feedback rating and comment on a completed ticket. | FR-029 | Should | R1 · Implemented |
| DB-23 | Run visit, ticket, material, quotation/PO, service-report and engineer reports; filter and export PDF/Excel/CSV. | FR-030, FR-035 | Must | R2 · Planned |
| DB-24 | Search and inspect audit rows with actor, time, action, entity, before/after, reason and request ID; export the result. | FR-033, FR-065 | Should | R2 · Partial |
| DB-25 | Create, edit, deactivate users; assign roles, teams and managers; reset passwords; view last sign-in and audit changes. | FR-038 | Must | R2 · Partial |
| DB-26 | Maintain ticket types, mandatory fields, checklists, approval rules, templates, material categories, identifiers, contract statuses and retention. | FR-036 | Should | R2 · Partial |
| DB-27 | Import centres, addresses, CRM IDs, equipment, models, materials, prices, opening stock and open tickets with a dry run, error rows and audit. | FR-068 | Must | R1.2 · Planned |
| DB-28 | Mark catalogue fields publishable, preview the projection and monitor last sync, errors and retry. | FR-031, FR-032 | Could | R3 · Planned |
| DB-29 | Monitor notification failures, outbox backlog, approval ageing and integration errors; retry where safe. | FR-021, FR-034, FR-067 | Should | R2 · Partial |
| DB-30 | If approved, provide tax invoices, payment status, credit notes, outstanding balances and accounting reconciliation. | FR-061 | Could | R3 · Decision |

## 3.1 Decision and approval behaviour

- Centre proposals: approve, reject or return for correction; a return requires a comment and makes the proposal editable by the requester.
- Ticket approvals: only a ticket in `pending_approval` can be approved, rejected or returned; the decision writes an event and an audit row.
- Quotation approvals: use the configured threshold; above-threshold decisions require the finance role; approval of a quotation is separate from inventory release.
- PO release: a PO can be recorded only against an issued quotation; parts release requires the PO and stock approval.
- Material decisions: only proposed movements can be approved or rejected; a rejection requires a reason.
- Assignment: a reassignment requires a reason and is visible in ticket history.

---

# 4. Screen and route inventory

| Route | Screen | Roles | Key actions | Status |
|---|---|---|---|---|
| `/login` | Sign-in | Public | Phone/password, session, error states | Implemented |
| `/no-access` | No access | Authenticated | Explain missing role, sign out | Implemented |
| `/queue` | Centre approval queue | Manager, master data, system admin | Filter by status, open detail | Implemented |
| `/queue/[id]` | Proposal detail | Manager, master data, system admin | Review diff/evidence/duplicates, approve/reject/return | Implemented |
| `/submissions/[id]` | Submission review | Internal roles | Read OCR, extraction, evidence, warnings | Implemented |
| `/centres` | Centre master | Internal roles | Search, open centre | Implemented |
| `/centres/[id]` | Centre detail | Internal roles | View address, contacts, audit; propose correction | Partial |
| `/tickets` | Ticket queue | Manager, system admin | Search/filter, paginate, open | Partial |
| `/tickets/[id]` | Ticket detail | Manager, inventory read, system admin | Approve/reject/return, assign, view materials/evidence/report | Partial |
| `/inventory` | Inventory queue and balances | Inventory, master data, system admin | Approve/reject movements, view balances, alerts | Partial |
| `/inventory/[id]` | Movement detail | Inventory roles | Review evidence, approve/reject | Implemented |
| `/inventory/materials` | Part master | Inventory, master data, system admin | Create/edit parts, prices, images, barcodes | Planned |
| `/inventory/availability` | Availability and variance | Inventory, managers | Filter by location/category, export | Planned |
| `/quotes` | Quotation register | Finance, managers, system admin | Filter, open, approve, download PDF | Planned |
| `/quotes/[id]` | Quotation detail | Finance, managers, system admin | Review lines/GST, approve/return, send | Planned |
| `/purchase-orders` | PO register | Finance, inventory, managers | Capture, view, release | Planned |
| `/reports` | Reports | Managers, master data, inventory, finance | Run, filter, export | Planned |
| `/audit` | Audit viewer | Administrators | Search, inspect before/after, export | Planned |
| `/admin/users` | Users and roles | System admin | Create/edit/deactivate, roles, teams | Planned |
| `/admin/config` | Configuration | System admin and delegated owners | Ticket types, rules, templates, retention | Planned |
| `/admin/import` | Bulk import | Master data, system admin | Upload, dry run, resolve errors, commit | Planned |
| `/catalogue` | Catalogue publication | Website admin, system admin | Publish flags, preview, sync status | Planned |
| `/billing` | Billing | Finance (if approved) | Invoices, payments, credit notes | Decision |

All list screens must support loading, empty, error and retry states; all write actions must show server validation errors and preserve the user's input. Lists must use cursor pagination, not a hard-coded 100-row cap.

---

# 5. Data and API contracts

## 5.1 BFF rules

- The dashboard session is an HTTP-only, SameSite cookie with an expiry aligned to the API JWT.
- The BFF adds `X-Service-Key` and `X-Actor-Phone`; the browser never sees either.
- The API, not the BFF, enforces role and data scope. The BFF may hide a route for usability but must not be the only gate.
- Attachment content is proxied through an authenticated route; no public or guessable URL.
- All mutating server actions send an idempotency key.

## 5.2 Screen-to-API map (principal)

| Screen | Principal APIs |
|---|---|
| Centre queue/detail | `GET /v1/change-requests`, `GET /v1/change-requests/{id}`, `POST /v1/change-requests/{id}/decision`, `POST /v1/centres/match` |
| Submissions | `GET /v1/submissions/{id}`, `GET /v1/submissions/{id}/attachments` |
| Centres | `GET /v1/centres`, `GET /v1/centres/{id}`, `POST /v1/centres/{id}/change-requests` |
| Tickets | `GET /v1/tickets`, `GET /v1/tickets/{id}`, `POST /v1/tickets/{id}/decision`, assignment API (new) |
| Materials/inventory | `GET/POST /v1/tickets/{id}/materials`, `GET /v1/inventory/transactions`, `POST /v1/inventory/transactions/{id}/decision`, `GET /v1/inventory/balances` |
| Quotations/POs | New Commercial APIs (see Backend BRD) |
| Service reports | `GET /v1/service-reports/{id}` or ticket report endpoint (new) |
| Reports/exports | New Reporting APIs |
| Audit | New Audit query API |
| Admin/import | New IAM/Import APIs |

## 5.3 Display rules

- Show the **Ticket ID** as the primary job identifier; show Customer/Centre CRM ID and Equipment CRM ID alongside it.
- Show the **Service Report No.** on the report and in the ticket completion panel.
- Never label a Ticket ID as CRM ID or vice versa.
- Display money in INR with two decimals; show GST split and totals from the server.
- Display timestamps in IST with the UTC value available on hover/detail.

---

# 6. Non-functional requirements

| ID | Requirement | Acceptance |
|---|---|---|
| DB-NFR-01 | Every page and action enforces authentication, role and data scope server-side. | Role matrix test: no unauthorised page or action succeeds. |
| DB-NFR-02 | No service key, refresh token or PII in browser storage, URLs or logs. | Security review and log scan. |
| DB-NFR-03 | P95 page data load ≤ 2 s at 100 concurrent users; list pagination beyond 100 rows. | Load test at target volume. |
| DB-NFR-04 | WCAG 2.1 AA: keyboard navigation, labels, focus states, contrast, error announcements. | Accessibility audit. |
| DB-NFR-05 | Responsive at 1280 px and above; no horizontal page scroll; tables may scroll within their panel. | Browser matrix at 1280/1440/1920. |
| DB-NFR-06 | Every decision is audited with actor, time, reason and before/after. | Sample audit reconstruction. |
| DB-NFR-07 | Graceful error, empty, loading and retry states on every screen; no data flash before role redirect. | UX review. |
| DB-NFR-08 | Attachments require an authenticated session; MIME and size validated; no direct storage URL. | Security test. |

---

# 7. Acceptance and UAT

| ID | Scenario | Expected result | Consolidated |
|---|---|---|---|
| DB-UAT-01 | Field-only user signs in | Redirected to no-access; no operational data shown | UAT-28 |
| DB-UAT-02 | Manager approves a centre proposal | Master updated, proposal closed, audit and notification written | UAT-04, UAT-07 |
| DB-UAT-03 | Manager returns a ticket for correction | Ticket editable by engineer, comment required, event/audit written | UAT-07 |
| DB-UAT-04 | Manager reassigns a ticket | Reason required; both engineers notified; queue/history update | UAT-20 |
| DB-UAT-05 | Inventory user approves a material movement | Stock balance changes once; evidence visible; reject path leaves stock unchanged | UAT-08 |
| DB-UAT-06 | Part master update | Price, GST, HSN, image and barcode saved; engineer selection reflects them | UAT-21 |
| DB-UAT-07 | Quotation review | GST lines and totals correct; approve/return audited; PDF matches | UAT-23 |
| DB-UAT-08 | PO capture and release | PO number mandatory; release blocked without approved quotation/PO | UAT-24 |
| DB-UAT-09 | Service report view | Report number, signatures/sections and replacement photos available | UAT-25 |
| DB-UAT-10 | Ticket search | Ticket ID, CRM ID, Service Report No., hospital, city, machine, engineer and date filters combine correctly | UAT-13, UAT-15 |
| DB-UAT-11 | Report/export | On-screen totals equal export totals; filters respected | UAT-30 |
| DB-UAT-12 | Audit viewer | A sampled action is reconstructed with before/after and actor | UAT-30 |
| DB-UAT-13 | User administration | Role/team change takes effect on next request and is audited | UAT-28 |
| DB-UAT-14 | Bulk import | Dry run reports errors; valid rows commit; invalid rows do not; log retained | UAT-13 |
| DB-UAT-15 | Catalogue publication | Only approved fields enter the projection; internal fields never appear | UAT-11 |

---

# 8. Dependencies, decisions and risks

## 8.1 Dependencies

- Identity, centre/master, ticket, inventory, commercial, completion, notification, audit and reporting APIs from the Backend services.
- Identifier model and job-status labels (D-02, D-07).
- GST/template approval (D-03), part master data (D-05), catalogue/CMS (D-06).
- Email/WhatsApp provider decisions (D-08, OQ-27).
- DPDP retention policy before production.

## 8.2 Risks and controls

| Risk | Control |
|---|---|
| Role leakage through navigation or direct URL | Server-side role gates; no data flash; role matrix test |
| Approval of own work or separation-of-duties breach | Configurable approval matrix; finance role for quotation; audit |
| Stale or capped lists | Cursor pagination; search; data freshness indicator |
| Quote/PO mismatch or GST error | Server totals; finance UAT; audit of issued quotes |
| PII exposure in exports or URLs | Allow-list exports; no PII in query strings or logs |
| Catalogue over-publication | Publication flag allow-list; preview; privacy test |

## 8.3 Open questions for the dashboard

- OQ-10 quotation/discount thresholds and finance approver.
- OQ-13 public catalogue fields and CMS.
- OQ-18 performance/availability targets.
- OQ-24 role-based vs all-user access.
- OQ-29 decision-support definition.

---

# 9. Release plan

| Release | Dashboard scope | Exit criteria |
|---|---|---|
| R1.1 | DB-01, DB-02, DB-07–DB-13, DB-20, DB-21 | Role matrix, centre correction, assignment, job status, service-report view and completion oversight pass UAT |
| R1.2 | DB-15–DB-19, DB-27 | Part master, availability, quotation/PO, release and import pass finance/stores UAT |
| R2 | DB-23–DB-26, DB-29 | Reports, audit viewer, users, configuration and notification monitor pass |
| R3 | DB-28, DB-30 | Catalogue privacy and billing decision |

---

# 10. Traceability

| Primary consolidated FRs | Build requirements |
|---|---|
| FR-016 | DB-08 |
| FR-020, FR-010 | DB-03, DB-11 |
| FR-026 | DB-09, DB-20 |
| FR-030, FR-035 | DB-10, DB-23 |
| FR-036 | DB-26 |
| FR-038 | DB-25 |
| FR-039 | DB-12 |
| FR-049 | DB-10 |
| FR-051 | DB-15 |
| FR-054 | DB-16 |
| FR-057 | DB-18 |
| FR-059 | DB-19 |
| FR-061 | DB-30 |
| FR-065 | DB-24 |

Supporting slices from FR-001, 003, 007–009, 011–013, 021, 023–025, 027–029, 031–034, 037, 042–043, 045–048, 050, 052–053, 055–056, 058, 060, 062–064, 067–068 are covered by the screens and requirements above.

# Appendix A — Current implementation notes

| Area | Current state | Gap to this BRD |
|---|---|---|
| Auth | Login, HTTP-only cookie, role claim verification | Role-filtered nav; password reset; revocation |
| Centre queue | Approval, diff, evidence, duplicates | Correction/merge; pagination |
| Tickets | List/detail, approve/reject/return, materials, feedback | Search, assignment, job status, service report |
| Inventory | Movement approval, balances | Part master, availability, variance, prices |
| Admin | CLI user creation only | Users, roles, teams, config, import |
| Reports/audit/catalogue | Not built | Full R2/R3 scope |

# Appendix B — Glossary

| Term | Meaning |
|---|---|
| **BFF** | Backend-for-frontend; holds the service key for the dashboard. |
| **Ticket ID** | Primary operational identifier of a service visit. |
| **CRM ID** | Customer/Centre identifier; displayed alongside the Ticket ID. |
| **Service Report No.** | Document number of the completed report. |
| **Return for correction** | Approval outcome that lets the engineer amend and resubmit. |
