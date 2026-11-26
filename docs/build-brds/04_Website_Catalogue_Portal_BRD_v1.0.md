---
title: "Website / Catalogue Portal Build BRD"
subtitle: "Anita Field Service Platform — public product catalogue"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Build requirements for the Anita Medical public website catalogue portal"
keywords: "website, catalogue, public portal, publication, CMS, SEO, accessibility"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | BUILD-04-WEB |
| Document title | Website / Catalogue Portal Build BRD |
| Document version | 1.0 |
| Status | For build planning — R3 optional, subject to D-06 |
| Date | 26 November 2026 |
| Source baseline | `Anita_Medical_Field_Service_BRD_v2.2.docx` (consolidated BRD) |
| Build owner | Website / catalogue owner |
| Related | `00_Program_Index_v1.0.md`, `02_Backend_Microservices_BRD_v1.0.md`, `01_Dashboard_BRD_v1.0.md` |
| Release | R3 — optional, subject to decision D-06 and OQ-13 |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Initial website/catalogue build BRD derived from consolidated v2.2 |

---

# 1. Purpose and scope

The website/catalogue portal is the **public marketing surface** for approved Anita products and models. It is not an operations portal and not a customer service portal. It receives only an allow-listed catalogue projection from the platform and must never expose visits, customer contacts, quotations, POs, inventory, verification codes or service reports.

This portal is **R3 and optional**. It is not funded until D-06 is approved. If D-06 is deferred, the current public website remains unchanged and no portal build starts.

## 1.1 In scope

- Public catalogue landing and product categories.
- Search and filter by approved fields.
- Product/model detail pages with approved text and images.
- Enquiry call-to-action (email/phone/contact form) without exposing internal data.
- Consumption of the approved catalogue projection from the Reporting & Catalogue service.
- Publication freshness/last-updated display.
- SEO metadata, sitemap and structured data for approved pages.
- Responsive, accessible pages and performance budgets.
- Analytics and consent, if approved.
- Error, empty and not-found states.
- CMS integration decision and content workflow.

## 1.2 Out of scope

- Customer login, service history, report download, ticket status or verification.
- Dealer/partner pricing, stock, ordering or e-commerce.
- Quotations, POs, invoices or payments.
- Inventory availability, serial numbers, Equipment CRM ID or service records.
- Customer contact data, photographs from visits, employee data or internal documents.
- Amending the approved catalogue in the public portal; publication is done in the dashboard.

---

# 2. Actors and context

```text
Public visitor ──► Website / Catalogue Portal ──► Catalogue projection API (read-only)
                                                        ▲
Dashboard (website admin) ──► publish flags ──► RPT Catalogue Service
                                                        │
                                                   CMS / CDN / search index
```

| Actor | Interaction |
|---|---|
| Public visitor | Browse, search, view product detail, submit an enquiry |
| Website / content administrator | Approves publishable fields and monitors sync in the dashboard; does not edit the public page directly |
| Marketing / business owner | Approves content, brand and enquiry routing |
| RPT Catalogue Service | Owns the projection and sync status |
| CMS / hosting provider | Serves the public pages and assets |

**Access rule:** the public portal has no login and no access to operational APIs. It reads only the catalogue projection or the CMS that contains it.

---

# 3. Published content model

The portal may display only the fields below. The allow-list is part of the acceptance criteria; adding a field requires a business approval and a v2.2 change.

| Field | Public | Notes |
|---|---|---|
| Product code | Yes | Model master product code |
| Product/model name | Yes | Approved public name |
| Brand / make | Yes | Approved |
| Product family / category | Yes | Approved taxonomy |
| Public description | Yes | Approved marketing text only |
| Product image(s) | Yes | Approved assets with alt text |
| Datasheet / brochure link | Yes, if approved | Public document only |
| Website publication flag | Internal control | Not displayed; gates the projection |
| Internal notes, cost, price, supplier | No | Never exported unless a separate price decision is approved |
| Serial numbers, Equipment CRM ID | No | Internal |
| Customer/centre data | No | Internal |
| Service visits, reports, quotes, POs, inventory | No | Internal |

**Rule:** if a field is not on this list, it is not public. The projection is built from approved flags, not from operational tables.

---

# 4. Functional requirements

| ID | Build requirement | Consolidated | Priority | Release |
|---|---|---|---|---|
| WEB-01 | Provide a catalogue landing page with approved categories, featured products and navigation. | FR-031 | Must | R3 |
| WEB-02 | Provide search and filter by product name, code, brand, family/category and approved attributes; show result count and empty state. | FR-031 | Must | R3 |
| WEB-03 | Provide a product/model detail page with only the approved fields, images, alt text and an enquiry call-to-action. | FR-031 | Must | R3 |
| WEB-04 | Provide an enquiry action (email link, phone link or contact form) with spam protection and a confirmation; do not expose internal recipients. | FR-031 | Should | R3 |
| WEB-05 | Consume only the approved catalogue projection; reject or hide any record without a publication flag. | FR-031, BR-08 | Must | R3 |
| WEB-06 | Refresh the catalogue from the projection on publish, on a schedule or by webhook; show last-updated time. | FR-032 | Must | R3 |
| WEB-07 | Provide a sync/error state for the website operator without exposing internal errors to visitors. | FR-032 | Should | R3 |
| WEB-08 | Generate SEO title, description, canonical URL, sitemap and structured data for approved pages. | FR-031 | Should | R3 |
| WEB-09 | Meet WCAG 2.1 AA: keyboard navigation, contrast, alt text, labels, focus and readable text. | NFR-12 | Must | R3 |
| WEB-10 | Be responsive from 360 px to desktop; meet performance budgets (LCP, CLS, image optimisation, CDN). | NFR-04 | Must | R3 |
| WEB-11 | Provide branded 404, empty-search, unavailable-content and error states with a route back. | FR-031 | Should | R3 |
| WEB-12 | If analytics is enabled, use consent-aware, privacy-minimal measurement and do not collect form contents. | NFR-02 | Should | R3 |
| WEB-13 | Integrate with the agreed CMS or headless content source; the CMS is a rendering/publishing layer, not a second source of truth. | FR-032 | Decision | R3 |
| WEB-14 | Never expose or index operational data, customer data, internal documents or unpublished models. | FR-031, BR-08 | Must | R3 |

**Priority note:** all WEB requirements are R3. If D-06 defers the portal, none are built; the existing website remains as-is.

---

# 5. Page inventory

| Page | Purpose | Key content | Data source |
|---|---|---|---|
| `/` | Brand/catalogue landing | Hero, categories, featured approved products, enquiry CTA | Projection |
| `/products` | Catalogue index | Category filters, search, approved cards | Projection/search index |
| `/products/[slug]` | Product detail | Approved fields, images, description, datasheet, enquiry | Projection |
| `/search?q=` | Search results | Query, filters, count, empty state | Search index |
| `/enquiry/thanks` | Enquiry confirmation | Confirmation and expected response | Static |
| `/404` | Not found | Branded message and links | Static |
| `/sitemap.xml` | SEO sitemap | Approved pages only | Build/projection |

The portal must not have a service-history, customer-login, ticket, quote, invoice or inventory route.

---

# 6. Data and integration

## 6.1 Catalogue projection contract

The website consumes a read-only projection with a stable schema:

```json
{
  "product_code": "APO-200",
  "name": "Apollo RT CT dual-head pressure injector APO 200",
  "brand": "Apollo RT",
  "family": "Pressure injectors",
  "category": "CT",
  "description": "Approved public description",
  "images": [{"url": "...", "alt": "..."}],
  "datasheet_url": "...",
  "published_at": "2026-11-26T10:00:00Z",
  "version": 3
}
```

No internal identifiers, costs, serials, customer data or operational fields are included. `published_at` and `version` support cache invalidation and display freshness.

## 6.2 Sync rules

- The RPT Catalogue Service owns publication flags, projection and sync events.
- The website cache is invalidated on publish or refreshed on a schedule; a failed sync keeps the last good version and records an error.
- The website must never query the operational database directly.
- The CMS, if used, must not become a second source of truth; its content is generated from the projection or receives a controlled import.
- Search indexing includes only published records; unpublishing removes or hides the record and updates the sitemap.

## 6.3 Privacy and security

- No customer data is collected beyond an enquiry's necessary contact fields.
- Enquiry forms must state purpose and consent, protect against spam, and route to an approved business inbox.
- No analytics cookies before consent if consent is required.
- Public pages must not expose storage URLs, internal API endpoints, source maps or admin links.
- Security headers, TLS, CSP and dependency scanning apply.

---

# 7. Non-functional requirements

| ID | Requirement | Acceptance |
|---|---|---|
| WEB-NFR-01 | Public availability 99.5% during business hours; graceful degradation to cached pages. | Monitoring and failover test. |
| WEB-NFR-02 | LCP ≤ 2.5 s on 4G mobile; CLS < 0.1; images optimised and responsive. | Lighthouse/Core Web Vitals. |
| WEB-NFR-03 | WCAG 2.1 AA and keyboard/screen-reader testing. | Accessibility audit. |
| WEB-NFR-04 | SEO: unique titles/descriptions, canonical URLs, sitemap, structured data, no unpublished pages indexed. | SEO audit and crawl. |
| WEB-NFR-05 | No operational or customer data in page source, API responses, sitemap or search index. | Privacy test and source scan. |
| WEB-NFR-06 | Responsive 360–1920 px; no horizontal scroll at phone width. | Device/browser matrix. |
| WEB-NFR-07 | Consent-aware analytics; no form data in analytics. | Privacy review. |
| WEB-NFR-08 | Content freshness: publish-to-live ≤ 15 minutes or as agreed; last-updated visible. | Publish test. |

---

# 8. Acceptance and UAT

| ID | Scenario | Expected result | Consolidated |
|---|---|---|---|
| WEB-UAT-01 | Browse catalogue | Only approved products and categories appear; unpublished models are absent. | UAT-11 |
| WEB-UAT-02 | Search/filter | Results match approved fields; empty state is clear. | UAT-11 |
| WEB-UAT-03 | Product detail | Only allow-listed fields appear; no internal data. | UAT-11 |
| WEB-UAT-04 | Publish a model | It appears within the agreed freshness; unpublish hides it. | UAT-11 |
| WEB-UAT-05 | Sync failure | Last good content remains; operator sees an error in the dashboard. | UAT-11 |
| WEB-UAT-06 | Privacy scan | No customer, ticket, quote, PO, inventory or serial data in page/API/index. | UAT-11 |
| WEB-UAT-07 | Accessibility | Keyboard, screen reader and contrast pass. | — |
| WEB-UAT-08 | Mobile performance | LCP/CLS budgets pass on the target device profile. | — |
| WEB-UAT-09 | Enquiry | Confirmation shown; spam protection; approved routing; no internal recipient exposed. | — |
| WEB-UAT-10 | 404/empty/error | Branded states with a route back; no stack traces. | — |

---

# 9. Dependencies, decisions and risks

## 9.1 Dependencies

- D-06 funding and OQ-13 public fields/CMS.
- RPT Catalogue Service projection, publication flags and sync status.
- Approved product images, descriptions and datasheet rights.
- Website hosting/CDN, CMS provider, analytics/consent tooling.
- Legal/privacy review for enquiry forms and analytics.

## 9.2 Risks and controls

| Risk | Control |
|---|---|
| Internal data leaks to the public site | Allow-list projection; privacy test; no direct DB access |
| CMS becomes a second source of truth | Controlled import/projection; publication owner in dashboard |
| Stale or broken catalogue after sync failure | Last-good cache; retry; dashboard sync status |
| Unapproved product/content published | Publication flag and marketing approval; preview |
| SEO indexing of unpublished pages | Sitemap/index generated from published set; unpublish cleanup |
| Poor mobile performance | Image optimisation, CDN, performance budget |
| Enquiry spam or privacy breach | Spam protection, consent, minimal fields, approved routing |

## 9.3 Open decisions

- **D-06:** fund the website/catalogue portal?
- **OQ-13:** which fields are public, and which CMS receives them?
- Content owner and approval workflow.
- Enquiry routing and response ownership.
- Analytics/consent approach.

---

# 10. Release plan

| Release | Website scope | Exit criteria |
|---|---|---|
| R3 (optional) | WEB-01–WEB-14 | Privacy test, accessibility, performance, publish/unpublish and sync failure pass; D-06 approved |

If D-06 is not approved, the portal is not built. The existing public website continues unchanged, and the platform still owns publication flags for a future sync.

---

# Appendix A — Content and API map

| Page/feature | Data/API |
|---|---|
| Landing/categories | Catalogue projection or CMS generated from projection |
| Search | Search index built from published projection |
| Product detail | Projection record by product code/slug |
| Publication status | RPT Catalogue Service sync events |
| Enquiry | Approved email/phone/contact-form endpoint; no operational API |
| Sitemap | Generated from published records |

# Appendix B — Glossary

| Term | Meaning |
|---|---|
| **Catalogue projection** | An allow-listed, read-only view of approved product fields. |
| **Publication flag** | The dashboard-controlled marker that makes a model eligible for the projection. |
| **CMS** | Content management/rendering layer; not a second source of truth. |
| **Allow-list** | The explicit set of fields permitted on the public site. |
