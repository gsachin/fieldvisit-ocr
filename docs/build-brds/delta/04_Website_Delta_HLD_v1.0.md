---
title: "Website / Catalogue Portal Delta HLD"
subtitle: "Anita Field Service Platform — public catalogue delta architecture"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Delta high-level design for the Anita Medical public catalogue portal"
keywords: "website, catalogue, delta HLD, CMS, publication, SEO"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-04-HLD |
| Document version | 1.0 |
| Status | For R3 planning; subject to D-06 |
| Date | 26 November 2026 |
| Source BRD | `04_Website_Catalogue_Portal_BRD_v1.0.md` |
| Code baseline | No portal in this repository; external website; backend has model publication flags only |
| Related | `04_Website_Delta_LLD_v1.0.md`, `02_Backend_Delta_HLD_v1.0.md`, `00_Delta_Index_v1.0.md` |

---

# 1. Current state

There is **no public catalogue portal in this project**. The public website is an external marketing site. The backend has only:

- `models.public_description`
- `models.website_published`
- `models.active`
- `models.family`

There is no catalogue projection, no publication API, no sync job and no CMS integration. No operational data is exposed today because no portal is connected.

---

# 2. Target delta architecture

```text
Dashboard (website admin)
      │ publish flags / preview
      ▼
RPT Catalogue Service ──► projection (allow-listed) ──► CMS / portal / search index
                                                              │
                                                              ▼
                                                         Public visitor
```

| Component | Delta |
|---|---|
| **Catalogue projection** | New allow-listed read model in RPT: product code, name, brand, family/category, public description, images, datasheet, published_at, version |
| **Publication control** | Dashboard flags and preview; no public edit |
| **Portal / CMS** | New public site or existing CMS theme; decision WEB-13 |
| **Search index** | Built only from published records; unpublish removes |
| **Enquiry** | Approved email/phone/contact form with consent/spam protection |
| **CDN/cache** | Cache published pages; invalidate on publish; last-good on failure |
| **SEO** | Sitemap, canonical, structured data, no unpublished pages |
| **Privacy** | No operational/customer data in page, API or index |

## 2.1 Current versus target

| Capability | Current | Target delta | Status |
|---|---|---|---|
| Public catalogue | External site, unknown content source | Projection-driven pages | Missing |
| Publication flag | Backend flag only | Flag → projection → portal | Missing |
| Search | External/unknown | Approved-attribute search | Missing |
| Product detail | External/unknown | Allow-listed fields | Missing |
| Sync | None | Publish/retry/last-sync | Missing |
| Enquiry | External/unknown | Approved CTA/form | Missing |
| SEO/accessibility | External/unknown | Explicit requirements | Missing |
| Privacy controls | No portal | Allow-list and tests | Missing |
| CMS decision | None | D-06/OQ-13 | Decision |

---

# 3. Key flow

1. Website admin marks approved models publishable in the dashboard.
2. RPT builds the projection from allow-listed fields only.
3. The portal/CMS receives the projection via API or controlled import; a failed sync keeps the last good version.
4. Public pages/search show only published records; unpublishing removes the page and sitemap entry.
5. An enquiry goes to the approved business route; no operational API is called from the browser.

---

# 4. NFR delta

| Area | Delta |
|---|---|
| Privacy | No customer, ticket, quote, PO, inventory, serial or internal data |
| Performance | LCP ≤ 2.5 s mobile, CDN, image optimisation |
| Accessibility | WCAG 2.1 AA |
| SEO | Titles/descriptions, canonical, sitemap, structured data, no unpublished indexing |
| Availability | 99.5% business hours; cached/last-good content |
| Security | TLS, CSP, no public storage URLs, dependency scanning |
| Consent | Privacy-minimal analytics; consent before non-essential cookies |

---

# 5. Sequence and no-delta

**Sequence (R3 only):**

1. D-06/OQ-13 decision and CMS selection.
2. Projection schema and RPT sync.
3. Portal pages/search.
4. SEO/accessibility/performance.
5. Privacy and publish/unpublish tests.
6. Launch with the existing site as fallback.

**No-delta:** the existing public website remains unchanged until R3 is approved. The backend model flags are retained but are not sufficient for a portal until the projection/sync exists.

---

# 6. Risks and decisions

| Risk/decision | Control |
|---|---|
| D-06 not funded | Do not build; keep current site |
| CMS becomes a second source of truth | Projection/controlled import; dashboard publication owner |
| Internal data leaks | Allow-list; privacy test; no direct DB |
| Stale content after sync failure | Last-good cache; retry; dashboard status |
| SEO indexing unpublished pages | Sitemap/index from published set; unpublish cleanup |
| Enquiry spam/privacy | Consent, spam protection, approved routing |

# Appendix — Modular architecture

Production standard: [Production Architecture Addendum](05_Production_Architecture_Addendum_v1.0.md) §5.

| Module / layer | Responsibility | Rule |
|---|---|---|
| `app/` pages | Routes, SSR/ISR | Read-only projection through `lib/` |
| `components/` | Product, search, enquiry UI | No operational API |
| `lib/` | Projection client, search, consent | Read-only; no database |
| CMS | Rendering/publishing | Not a source of truth |
