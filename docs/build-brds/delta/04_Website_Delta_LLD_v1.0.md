---
title: "Website / Catalogue Portal Delta LLD"
subtitle: "Anita Field Service Platform — line-item delta design for the public catalogue"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Delta low-level design for the Anita Medical public catalogue portal"
keywords: "website, catalogue, delta LLD, CMS, projection, SEO"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-04-LLD |
| Document version | 1.0 |
| Status | For R3 planning; subject to D-06 |
| Date | 26 November 2026 |
| Source BRD | `04_Website_Catalogue_Portal_BRD_v1.0.md` |
| Code baseline | No portal in this repository; external website; backend model flags only (`backend/app/db/models/master.py:146-156`) |
| Related | `04_Website_Delta_HLD_v1.0.md`, `02_Backend_Delta_LLD_v1.0.md` |

---

# 1. Scope and status summary

This LLD reviews all 14 website build line items (WEB-01–WEB-14). There is no current portal code, so the delta is greenfield.

**Status summary:** 0 Implemented, 0 Partial, 0 Wrong, 13 Missing, 1 Decision.

---

# 2. Current evidence

| Area | Current state |
|---|---|
| Portal | None in this repository; external marketing site |
| Catalogue data | `models.website_published`, `public_description`, `active`, `family` only |
| Projection/sync | None |
| Search | None in this project |
| SEO/analytics | External/unknown |
| Enquiry | External/unknown |

The backend flags are a prerequisite, not a portal.

---

# 3. Line-item review

| ID | Current evidence | Status | Delta design | Verification |
|---|---|---|---|---|
| WEB-01 | No portal | Missing | Catalogue landing: categories, featured published models, brand/enquiry CTA | Visual/route test |
| WEB-02 | No portal | Missing | Search/filter by name, code, brand, family/category, approved attributes; result count/empty | Search test |
| WEB-03 | No portal | Missing | Product detail from allow-listed projection; images/alt; datasheet; enquiry | Product test |
| WEB-04 | No portal | Missing | Enquiry CTA (email/phone/form) with consent and spam protection; confirmation | Enquiry test |
| WEB-05 | Model flags only; no projection | Missing | Read only approved projection; hide/reject unflagged records | Privacy test |
| WEB-06 | No sync | Missing | Publish/webhook/scheduled refresh; last-updated display | Sync test |
| WEB-07 | No sync status | Missing | Operator-facing last sync/error in dashboard; visitor sees last-updated only | Failure test |
| WEB-08 | No portal | Missing | SEO title/description/canonical/sitemap/structured data | SEO audit |
| WEB-09 | No portal | Missing | WCAG 2.1 AA: keyboard, contrast, alt, labels, focus | Accessibility audit |
| WEB-10 | No portal | Missing | Responsive 360–1920, LCP/CLS budgets, image optimisation/CDN | Performance test |
| WEB-11 | No portal | Missing | Branded 404, empty, unavailable and error states | UX test |
| WEB-12 | No portal | Missing | Consent-aware, privacy-minimal analytics; no form contents | Privacy review |
| WEB-13 | No CMS decision | Decision | Choose CMS/headless/static rendering; projection remains source of truth | D-06/OQ-13 |
| WEB-14 | No portal | Missing | No operational/customer data in page/API/index/sitemap; security headers | Privacy scan |

---

# 4. Target structure

Suggested repository / theme structure (final choice depends on WEB-13):

```text
website/
  app/
    page.tsx                 # landing
    products/page.tsx        # catalogue index + filters
    products/[slug]/page.tsx # product detail
    search/page.tsx          # search results
    enquiry/thanks/page.tsx  # confirmation
    not-found.tsx
    sitemap.ts
  components/
    ProductCard.tsx
    CategoryNav.tsx
    SearchBar.tsx
    EnquiryForm.tsx
    SeoHead.tsx
  lib/
    catalogue.ts             # projection client/cache
    search.ts                # index query
    consent.ts
```

If an existing CMS is retained, the same page/field model applies as a theme/template; the projection remains the source of truth.

---

# 5. Catalogue projection contract

The portal consumes only a projection with this shape:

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

Fields not in the contract are not public. The projection must not include cost, price (unless separately approved), serials, Equipment CRM ID, customer data, tickets, quotes, POs, inventory, service reports or internal notes.

**Delta from current:** RPT must build and expose this projection; the current `models.website_published` flag is only an input.

---

# 6. Detailed deltas

## 6.1 Landing and search (WEB-01, WEB-02)

- Landing shows approved categories, featured models (curated flag or latest published) and an enquiry CTA.
- Search/filter uses the published index only; filters: name/code, brand, family, category; result count; empty state suggests categories.
- No unpublished record is returned even if the query matches.

## 6.2 Product detail and enquiry (WEB-03, WEB-04)

- Product detail renders only projection fields; image alt text is required; datasheet link only if approved.
- Enquiry uses an approved business route; form fields minimal (name, email/phone, message, consent); spam protection; no internal recipient in the page source.
- Confirmation page does not echo personal data.

## 6.3 Publication sync and freshness (WEB-05–WEB-07)

- The portal fetches the projection at build/revalidate or via webhook; cache invalidation on publish/unpublish.
- On sync failure, keep the last good version and show the operator error in the dashboard (not to visitors).
- Display “Last updated” from `published_at`; do not show internal version IDs.
- Unpublish removes the page, search entry and sitemap entry.

## 6.4 SEO, accessibility, performance (WEB-08–WEB-11)

- Unique title/description; canonical; sitemap from published records; structured data (`Product`/`Organization`) only for approved fields.
- WCAG 2.1 AA; keyboard search/filter; focus states; alt text; contrast.
- Responsive 360 px+; optimise images (AVIF/WebP), lazy-load below fold; CDN; LCP/CLS budgets.
- Branded 404/empty/error with a route back; no stack traces.

## 6.5 Privacy and analytics (WEB-12, WEB-14)

- Analytics only after consent if required; no form contents; no customer identifiers.
- No operational API called from the browser; no storage URLs; CSP/security headers; source maps not public.
- Enquiry data is stored only in the approved business system, not in the portal.

## 6.6 CMS decision (WEB-13)

Options:

| Option | Fit | Trade-off |
|---|---|---|
| Extend existing website/CMS theme | Lowest change if the CMS supports structured product pages | CMS may become a second source of truth; needs controlled import |
| Headless CMS + static/SSR front end | Clean separation; projection-driven | New build/hosting; content workflow |
| Static generated catalogue | Fast, simple, low cost | Rebuild on publish; limited search |
| Headless commerce/CMS platform | Rich search/content | Cost/complexity; overkill for a catalogue |

D-06 and OQ-13 choose the option; the projection contract stays the same.

---

# 7. Test delta

| Test | Covers |
|---|---|
| Published/unpublished visibility | WEB-01, WEB-05, WEB-06 |
| Search/filter correctness | WEB-02 |
| Product field allow-list | WEB-03, WEB-14 |
| Enquiry consent/routing | WEB-04, WEB-12 |
| Sync failure/last-good | WEB-06, WEB-07 |
| SEO/sitemap/canonical | WEB-08 |
| Accessibility | WEB-09 |
| Mobile performance | WEB-10 |
| 404/empty/error | WEB-11 |
| Privacy scan of page/API/index | WEB-14 |

---

# 8. No-delta register

None. The portal is greenfield. The existing external website is retained as-is until R3; the backend publication flags are reused as projection inputs, not as a portal.

# 9. Risks

- Building the portal before D-06/OQ-13 wastes effort; gate the build.
- A CMS can create a second content source; enforce projection/controlled import.
- Unpublishing must remove search/sitemap entries, not only the page.
- Enquiry forms can become a PII collection point; minimise fields and route to an approved inbox.
- Product images/datasheets may lack rights; confirm before publication.

# Appendix — Modular architecture

Production standard: [Production Architecture Addendum](05_Production_Architecture_Addendum_v1.0.md) §5.

| Module / layer | Responsibility | Rule |
|---|---|---|
| `app/` pages | Routes, SSR/ISR | Read-only projection through `lib/` |
| `components/` | Product, search, enquiry UI | No operational API |
| `lib/` | Projection client, search, consent | Read-only; no database |
| CMS | Rendering/publishing | Not a source of truth |

Each WEB item in §3 maps to a page/component/lib module; no page calls an operational API directly.
