---
title: "Dashboard Delta HLD"
subtitle: "Anita Field Service Platform — operations console delta architecture"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Delta high-level design for the Anita Medical dashboard"
keywords: "dashboard, delta HLD, approvals, master data, inventory, commercial"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-01-HLD |
| Document version | 1.0 |
| Status | For architecture and build review |
| Date | 26 November 2026 |
| Source BRD | `01_Dashboard_BRD_v1.0.md` |
| Code baseline | Next.js App Router; current pages for login, centre/ticket queues, inventory, centres, submissions |
| Related | `01_Dashboard_Delta_LLD_v1.0.md`, `02_Backend_Delta_HLD_v1.0.md`, `00_Delta_Index_v1.0.md` |

---

# 1. Current state

The dashboard is a Next.js App Router application with a server-side BFF.

```text
Browser ──► Next.js pages/server actions ──► BFF (workload identity/token exchange) ──► monolith APIs
   │              HTTP-only session cookie
   └── attachment proxy (authenticated session)
```

Current modules:

| Module | Current implementation |
|---|---|
| Auth | Phone/password login, HTTP-only session cookie, JWT verification, role claim, no-access page |
| Shell/nav | Static four links: Approvals, Tickets, Inventory, Centres; not role-filtered |
| Centre approvals | Queue and detail with diff, evidence, OCR, duplicates, approve/reject/return |
| Submissions | Read-only review reachable from a proposal |
| Centres | Approved-centre search and read-only detail |
| Tickets | List/detail, approve/reject/return, materials/evidence/feedback/history read-only |
| Inventory | Proposed movement queue, approve/reject, balances |
| Commercial | None |
| Reports/audit/admin/catalogue | None |

The current console covers the R1 centre and ticket approval paths, but not the R1.1 process parity, R1.2 commercial/inventory or R2 assurance scope.

---

# 2. Target delta architecture

```text
Browser
  │
  ├─ Auth shell (role-aware nav, session, no-access)
  ├─ Approval workbench (centre, ticket, material, quotation, PO)
  ├─ Master data console (centre, model, equipment, part)
  ├─ Inventory console (availability, movement, variance, prices)
  ├─ Commercial console (quotation, PO, release, register)
  ├─ Completion console (service report, verification, feedback)
  ├─ Assurance console (reports, exports, audit)
  ├─ Administration (users, roles, teams, config, import)
  └─ Catalogue monitor (publication, sync)
        │
        ▼
   Dashboard BFF ──► API gateway ──► domain services
        │
        └── attachment proxy (role-aware)
```

The BFF and HTTP-only session model are retained. The delta adds modules and a shared data layer; it does not replace the authentication design. In production the BFF uses workload identity/token exchange and an opaque actor ID; a static service key is a development/pilot fallback only. See the Production Readiness Control Book §3 and §8.

## 2.1 Component delta

| Component | Current | Delta | Status |
|---|---|---|---|
| Auth shell | Login, role gates, static nav | Role-filtered nav; password reset/revocation; session expiry UX; no data flash | Partial |
| Shared data layer | Per-page fetches, `limit=100`, no cursor | Server-side pagination, search/filter contract, retry/empty/error states, freshness | Wrong |
| Centre approval | Implemented | Add correction/merge, pagination, assignment of reviewer? (not required) | Partial |
| Submission review | Implemented read-only | Link from ticket/centre; evidence preview; no new flow | Implemented |
| Centre master | Read-only | Correction form, change request, address verification, model/equipment links | Partial |
| Model/equipment master | None/read via API | Model create/edit; equipment list/detail with contract/SW/CRM ID; history | Partial |
| Ticket queue | List/detail; decisions | Search/filters/pagination; assignment/reassignment; job status; service report | Partial/Wrong |
| Materials | Movement approval; balances | Part master with price/GST/image/barcode; availability/variance | Partial |
| Commercial | None | Quotation review/approval, PDF, delivery, PO capture, release, register | Missing |
| Completion | Materials/evidence/feedback view | Service report view/download; verification oversight; replacement photos | Partial |
| Reports/exports | None | Report catalogue, filters, export jobs | Missing |
| Audit viewer | Audit data only | Searchable viewer, before/after, export | Partial |
| Users/roles/teams | CLI only | Dashboard administration, reset/revoke, audit | Partial |
| Configuration | Env/seed only | Ticket types, rules, templates, categories, identifiers, retention | Partial |
| Import | None | Dry run, error rows, commit, log | Missing |
| Catalogue monitor | None | Publication flags, preview, sync status, retry | Missing |
| Notification monitor | Queues only | Outbox/delivery errors, retry, ageing | Partial |

---

# 3. Key delta flows

## 3.1 Approval workbench

1. The user sees only the queues permitted by role and data scope.
2. Queue rows show the correct identifier set (Ticket ID, CRM ID, Service Report No.), age, status and owner.
3. Detail shows evidence, before/after values, duplicate candidates, materials, history and allowed actions.
4. Decision (approve/reject/return) sends a comment where required, an idempotency key and the actor; the API returns the new state.
5. The UI refreshes from the API, not from an optimistic local status; a conflict is shown explicitly.

## 3.2 Master data correction

1. Search the approved centre; open detail.
2. Edit address/contact/services/hours; submit a change request with a reason.
3. The change request appears in the approval queue with current versus proposed values.
4. Approval applies the change and increments the version; rejection/return preserves the proposal history.

## 3.3 Part master, availability and variance

1. Inventory user searches/creates a part with part number, description, category, unit, sale price, GST, HSN/SAC, image and barcode.
2. Availability view shows on-hand/proposed by location and New for replacement / Used-Collected views.
3. Movement queue shows proposed transactions; approval changes stock once.
4. Variance view reconciles opening, movement, returns, damage and adjustments; negative stock is blocked or requires override.

## 3.4 Quotation and PO

1. A quotation appears for review with lines, HSN/SAC, GST, totals and PDF.
2. Approver approves/returns with comments; above-threshold approvals require the finance role.
3. Delivery status is visible; resend is allowed.
4. PO capture requires the PO number, date, value, addresses, PAN/GSTIN, contacts and document.
5. Parts release is a separate action gated by the approved quotation/PO and inventory approval.

## 3.5 Completion and service report

1. The completion panel shows job status, service report number, report PDF, replacement photos, material approvals, manager approval and verification.
2. Missing items link to the responsible screen/role.
3. The report is downloadable only to authorised roles; no public URL.

## 3.6 Administration, import and catalogue

1. Admin manages users, roles, teams, ticket types, rules, templates, identifiers, contract statuses, categories and retention.
2. Import uses a dry run, error report, commit and audit log.
3. Catalogue monitor previews the public projection, publishes flags and shows last sync/errors.

---

# 4. NFR delta

| Area | Delta |
|---|---|
| RBAC | Role-filtered navigation and server-side gates; no data flash; field-only user redirected |
| Scale | Cursor pagination and server-side search on every list; no hard 100-row cap |
| Audit | Every decision and admin change writes actor, reason, before/after |
| Privacy | No PII in URLs/logs; export allow-list; attachment access role-checked |
| Usability | Consistent table/search/filter/empty/error/retry patterns; 1280 px+ |
| Accessibility | WCAG 2.1 AA for forms, tables, status and errors |
| Freshness | Server timestamps/freshness visible; refresh after decisions |
| Observability | Page errors and failed actions surface request IDs for support |

---

# 5. Build sequence

1. **Shell and contract layer** — role-aware nav, pagination/search, error states.
2. **Approval workbench** — centre correction, ticket assignment/job status, service report view.
3. **Master data** — models, equipment, centres.
4. **Inventory** — part master, prices, availability, variance.
5. **Commercial** — quotations, POs, release, register.
6. **Assurance** — reports, exports, audit viewer.
7. **Administration** — users, configuration, import.
8. **Catalogue monitor** — R3.

Backend contracts for identifiers, job status and service reports must be available before steps 2–3; commercial APIs before step 5.

---

# 6. No-delta areas

Retain without redesign:

- Login, HTTP-only session, role-claim verification and no-access page.
- Centre queue/detail, diff, evidence, duplicate display and decisions.
- Submission review and attachment proxy (add role check, otherwise retain).
- Ticket queue/detail decisions, materials/evidence/feedback/history read.
- Inventory movement approval and balances.

They need regression tests and role/pagination checks, not new architecture.

---

# 7. Risks and decisions

| Risk/decision | Impact | Control |
|---|---|---|
| D-02 identifier hierarchy | Queue labels, search, detail, reports, exports | Agree data dictionary before UI build |
| D-03 GST/templates | Quote/PO screens and PDFs | Finance sign-off; server totals |
| D-07 job status | Ticket queue/detail/completion | Configurable labels; UAT |
| Role leakage | Unauthorised data | Server-side gates; nav + route tests |
| Capped lists | Missed work | Cursor pagination on all lists |
| PII in exports | Privacy breach | Allow-list export and role gate |
| Backend API delay | UI blocked | Contract-first mock; feature flags |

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

Enforced by `eslint-plugin-boundaries`/`dependency-cruiser`; no `fetch`/`lib/api` import outside `application`/`infrastructure`. Production controls: 06 Control Book §8.
