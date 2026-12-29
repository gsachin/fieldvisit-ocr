---
title: "Commercial Quotation Workflow — Capture, Server-Pricing and Context Pack — Index"
subtitle: "Field capture → server-priced draft → preparer adjustment → readymade quotation"
author: "TPO / Product Owner"
date: "Version 1.0 · 29 December 2026"
subject: "Delta HLD/LLD for the quotation capture, pricing-authority and quotation-context workflow"
keywords: "quotation, server pricing, field visitor, attachments, description, GST, delta HLD, delta LLD"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | CQW-00 |
| Document title | Commercial Quotation Workflow Pack — Index |
| Document version | 1.0 |
| Status | For build review — decisions D-CQW-01…07 recorded, Phase 0 sign-off pending |
| Date | 29 December 2026 |
| Source baseline | Approved `01_Dashboard_BRD_v1.0.md` (immutable), Delta HLD/LLD 01–04, T14 design/status handoff docs, live audit `docs/audit/dashboard-functional-audit.md` |
| Code baseline | Working tree at analysis time; migration head `0053`; contract `contracts/openapi/com.yaml` frozen |
| Scope | BUG-Q01, BUG-Q02, BUG-Q03, BUG-Q04, BUG-Q05, BUG-Q09 + new Step-5 capability (quotation description + attachments) + release verification (BUG-Q11, BUG-Q13) |
| Surfaces | Backend (DB/API/contract), Android field app, Dashboard (web) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 29 Dec 2026 | TPO / Product Owner | Initial pack: analysis-backed HLD/LLD for quotation pricing authority, price-free field capture, quotation description/attachments, master prefill and lifecycle-aware masking |

---

# 1. Purpose and method

This pack converts the corrected quotation workflow agreed during design review into a buildable delta:

> **The field engineer submits only what is needed and how much of it (materials/services + quantities), optionally with a free-text quotation description and supporting files. The server prices every line from master data. The web preparer opens the pending item, sees auto-populated master rates, makes deliberate adjustments, and approves/declines. After approval the field engineer can view, download and share the readymade quotation.**

## 1.1 Method

1. Each system (DB, Backend API, Dashboard, Android) was analysed independently against live code with file:line evidence before any design was written.
2. Findings were mapped to the existing bug list (BUG-Q01…Q13), BRD/FR/decision IDs (D1, T13, T14 §4, FR-MOB-046/053/073, AND-03) instead of creating a parallel taxonomy.
3. Open product questions were closed as recorded decisions (§4) with recommendation and rationale; nothing was silently invented.
4. Work is sequenced by dependency: decisions → contract/DB → backend service → tests → Android/dashboard (parallel) → release verification.

## 1.2 Evidence rules

- **Live code wins** over LLD status labels and README claims. Where a doc disagrees with code, the fact is marked `STALE` and the code is cited.
- Enforcement level is stated explicitly for every rule: `backend-enforced`, `server-action-only`, `UI-only` or `absent`.
- Existing tests are treated as point-in-time evidence for the path they cover; tests that assert the buggy behaviour are named so they can be inverted rather than deleted.

---

# 2. Scope

## 2.1 In scope

| ID | Concern | Summary |
|---|---|---|
| **BUG-Q01** | Server-pricing / payload lock | `field_visitor` may send only `material_id`/`service_id` + `quantity` (+ optional description); server prices material and free-text handling from master; `customer_gstin`/`terms` become preparer-only; `valid_until` stays field-allowed |
| **BUG-Q02** | Android price-free material line | No rate/discount/GST/HSN inputs for field users; no invented rate; no `"18"` GST default |
| **BUG-Q03** | Android free-text priced lines | Field users add services only from the Service Master; free-text priced lines become web-preparer-only |
| **BUG-Q04** | Lifecycle-aware price display | Server-side masking of quotation money for `field_visitor` until the quotation is readymade (issued/accepted/rejected/expired) |
| **BUG-Q05** | Material master prefill (web) | Selecting a material prefills description/HSN/SAC/unit/rate/GST; searchable picker replaces the 200-row dropdown |
| **BUG-Q09** | Service Master picker (web) | Searchable service picker replaces the raw UUID text box; server-priced values shown after selection |
| **Step 5** | Quotation description + attachments (NEW) | Optional free-text description + up to 5 files (≤10 MB each; images/PDF/.docx) captured by the field engineer, internal context for web roles only |
| **BUG-Q11** | E2E lifecycle rewrite | `qa-company-tax-profile.spec.ts` updated from the pre-T14 "Issue quotation" flow to submit → Accounts → inventory verify → send |
| **BUG-Q13** | Release verification | PostgreSQL runtime run of migration `0054`, full Playwright suite, root contract/boundary checks |

## 2.2 Out of scope (adjacent backlog — recorded, not designed here)

| ID | Concern | Why deferred |
|---|---|---|
| BUG-Q06 | `inventory_user` verification surface (D3/D7) | Separate UX decision; related finding — `POST /v1/quotations/{id}/verify-stock` has **no record scope** (`api/v1/commercial.py:338-366`) — is recorded as a finding in 02 §7 |
| BUG-Q07 | Amend shown on accepted/rejected (Android) | Lifecycle UI alignment; one-line visibility fix, tracked separately |
| BUG-Q08 | Merge `fix/t2` (blank initial line) | Branch merge, not design; note: the test `newQuotationWithNoLinesRequiresAtLeastOne` **does not exist** in the repo (only referenced in a handoff doc) |
| BUG-Q10 | Mobile PO capture product decision | Needs its own product call (read-only vs web-only) |
| BUG-Q12 | Stale Android copy ("Issue it from the quotation screen") | Copy fix; bundled with Q07 in the adjacent backlog |

---

# 3. Traceability map

## 3.1 Bug → requirement → phase → test

| Bug | Requirement anchors | This pack | Primary test evidence |
|---|---|---|---|
| Q01 | D1 ("items + quantity only; server prices"), T13 done-when, T14 design §4 payload row, `ServiceCatalogue` model docstring (`service.py:62-68` "the client never supplies them (D1: the server prices)") | 01 §4, 02 §3–4 | `test_t13_service_catalogue.py` **invert `:443`**, new hostile tests (02 §8) |
| Q02 | D1, FR-MOB-046/073, T14 PR3 | 01 §5, 03 §2 | `CommercialFormsTest` rewrite (`:58-86, 172-220`) |
| Q03 | AND-03/G2, D1, T13 scope C (now superseded for field users) | 01 §4.3, 03 §2 | 02 §8 free-text rejection tests; `CommercialFormsTest` |
| Q04 | FR-MOB-046/053/073, BR-10/11, D1 + user model "share readymade after approval" | 01 §6, 02 §5 | Backend masking tests (detail + register), Android display tests |
| Q05 | T14 §12 web preparation, D1 (master snapshot) | 01 §4.4, 04 §2 | `QuotationForm.test.ts` prefill assertions |
| Q09 | T13 service picker parity on web | 01 §4.4, 04 §2 | `QuotationForm.test.ts` service picker |
| Step 5 | New capability (this pack), internal-context decision D-CQW-04 | 01 §7, 02 §6, 03 §3, 04 §3 | 02 §8 attachment tests; 03 §5; 04 §5 |
| Q11 | T14 status follow-up #1 | 05 §3 | Playwright `qa-company-tax-profile.spec.ts` |
| Q13 | T14 status follow-up (release evidence) | 05 §4 | PG migration run, full suite, root checks |

## 3.2 Status vocabulary (per `tpo-product-delivery`)

**Implemented / Partial / Wrong / Missing / Decision / Stale** — applied to live-code findings in 01 §3. Severity uses **Critical** (money/stock integrity, auth), **High** (core workflow / role control), **Medium** (workaround exists), **Low** (cosmetic).

## 3.3 Live-code corrections to existing docs (recorded so they are not re-litigated)

| Claim | Where | Live fact |
|---|---|---|
| "AUD-02: attachment proxies omit actor forwarding" | `CLAUDE.md` §6/§8 | **STALE** — all seven BFF proxies now pass `session.phone` (`infrastructure/api.ts:323-352`) |
| Finance-export gate is `APPROVER_ROLES` | `CLAUDE.md` §6 | **STALE** — live gate is `COMMERCIAL_ROLES` (`app/api/commercial/finance-export/route.ts:27`) |
| Migration head `0052` / `0053` | T14/T15 status handoff docs | Head is **`0053`**; next migration is `0054_<slug>.py`, `down_revision="0053"` |
| `field_visitor` absent from dashboard | analysis assumption | **PRESENT** in `domain/access.ts:67,97,370` but gates no commercial route |
| T2 test `newQuotationWithNoLinesRequiresAtLeastOne` exists | bug Q08 text | **Does not exist** in `android/app/src/test/` (grep: 0 matches) |

---

# 4. Decisions log

| ID | Decision | Options considered | Recorded choice | Rationale |
|---|---|---|---|---|
| **D-CQW-01** | Field-visitor header fields on create/update | allow all three / allow `valid_until` only / reject all three | **Allow `valid_until` only**; `customer_gstin` and `terms` become preparer-only (server-rejected for `field_visitor`, same pattern as `_guard_contingency`) | Validity is not money and the Android form already collects it (`QuotationFormScreen.kt:293`); GSTIN and terms are commercial statements owned by the preparer |
| **D-CQW-02** | Material master gaps (`hsn_sac`/`gst_rate_bp` nullable) | snapshot as-is / reject line | **Snapshot as-is**: rate = `unit_price_minor` (0 allowed for non-chargeable parts), NULL HSN → `None`, NULL GST → 0. Issue-time gate already rejects GST>0 without HSN (`services/commercial.py:1548-1564`) | Never blocks the field flow; gaps surface at submit to the preparer, and master-data completeness becomes an admin data-quality item |
| **D-CQW-03** | Q04 masking approach | server-side lifecycle-aware / client-side only / always mask | **Server-side, lifecycle-aware**: mask money for `field_visitor` while `status ∈ {draft, pending_approval, commercial_approved, inventory_verified}`; reveal on `issued/accepted/rejected/expired` | Contract must unfreeze anyway for description/attachments; UI-only hiding is not an enforcement (`security-rbac` rule); matches "share the readymade quotation after approval" |
| **D-CQW-04** | Attachment audience | customer-facing / internal | **Internal context for web roles only** (`COMMERCIAL_ROLES`: reporting_manager, system_admin, accounts); never embedded in the issued PDF or shown to the customer; not rendered on Android after submit | Design-review decision; the description text is preparation context, not quotation content |
| **D-CQW-05** | Attachment set | 1 file / many | **Up to 5 files, each ≤10 MB** (reuse `settings.ocr_max_bytes = 10_485_760`, no per-route override) | Design-review decision; existing cap already matches |
| **D-CQW-06** | Word format | .docx only / .docx + .doc | **`.docx` only** | OOXML is a ZIP of XML — container validation (zip-slip, macro parts, bounded entries) is tractable; legacy `.doc` is an OLE2 binary blob that is not safely validatable |
| **D-CQW-07** | Contract freeze | keep frozen / unfreeze | **Unfreeze `contracts/openapi/com.yaml`** for this change set (registry freeze-blockers at `architecture/api_contract_registry.json:491-495` reference D-03/ADR-010/ADR-014) | `QuotationCreate/Update/Out` and `QuotationLineIn/Out` all change; the unfreeze is a recorded release action, not silent drift |

**Still open (recorded, non-blocking for this pack):** docx content-disarm (CDR) depth — recommendation in 02 §6.4 is container-validation + malware scan now, full CDR follow-up under `29_AV_CDR_Pipeline`; and the BUG-Q06 inventory verification surface (out of scope).

---

# 5. Sequence

| Phase | System | Entry gate | Exit gate |
|---|---|---|---|
| 0 | Decisions | — | D-CQW-01…07 signed; contract unfreeze approved |
| 1 | DB migration `0054` + API schemas + contract regeneration | Phase 0 | `check_openapi_contract --strict`, `check_api_contract_registry` green |
| 2 | Backend service (pricing lock, context link, masking, docx, access) | Phase 1 | code complete |
| 3 | Backend tests (incl. inverting `test_t13:443`) | Phase 2 | `pytest -q` green (410 existing + new) |
| 4 | Android (price-free form, Step-5 capture, display) ∥ | Phase 3 | Android unit tests green |
| 5 | Dashboard (pickers/prefill, context display, proxy fix) ∥ | Phase 3 | `typecheck && lint && test && build` green |
| 6 | Release verification (Q11 e2e, Q13 PG run, root checks) | Phases 4–5 | Evidence pack in 05 §5 |

Phases 4 and 5 run in parallel; both consume the Phase 1 contract.

---

# 6. Document map

| Document | File | Purpose |
|---|---|---|
| CQW-00 Index | `00_Index_v1.0.md` | this file — scope, traceability, decisions, sequence |
| CQW-01 HLD | [`01_HLD_v1.0.md`](01_HLD_v1.0.md) | role model, pricing authority, context lifecycle, masking rules, security, risks |
| CQW-02 LLD Backend | [`02_LLD_Backend_v1.0.md`](02_LLD_Backend_v1.0.md) | migration `0054`, schemas, services, routes, access matrix, contract updates, tests |
| CQW-03 LLD Android | [`03_LLD_Android_v1.0.md`](03_LLD_Android_v1.0.md) | price-free form, description/attachment step, display rules, tests |
| CQW-04 LLD Dashboard | [`04_LLD_Dashboard_v1.0.md`](04_LLD_Dashboard_v1.0.md) | searchable pickers + prefill, context display, PDF proxy fix, tests |
| CQW-05 UAT & Release | [`05_UAT_and_Release_v1.0.md`](05_UAT_and_Release_v1.0.md) | cross-role UAT statements, e2e rewrite, release verification, exit criteria |

---

# 7. Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | Frozen contract (`com.yaml`) drift breaks `generate_service_openapi.py --check` | Phase 1 regenerates both `docs/openapi.json` and `com.yaml` in the same change; unfreeze recorded as D-CQW-07 |
| R2 | SQLite batch mode recreates tables on constraint changes (enum CHECK swap for `AttachmentKind`) | Follow `0053` pattern (drop/create named CHECK inside `batch_alter_table`); verify up/down on SQLite **and** PostgreSQL (Q13) |
| R3 | Server-pricing lock breaks existing clients that send prices (web preparer path unchanged, but strict field validation may surface old Android builds) | Field lock keys off resolved `actor_roles` at request time; web preparer payload shape unchanged; Android and backend ship in the same release train |
| R4 | docx introduces a content-threat path into evidence storage | Container validation + macro rejection + malware scan (02 §6.4); CDR depth recorded as follow-up |
| R5 | Masking changes `QuotationOut` field nullability → typed clients may break | Masked fields become `int | None`; Android/dashboard updated in phases 4–5; contract parity check does not cover `Quotation*` today (verified) — regression covered by explicit tests |
| R6 | Inverting `test_t13:443` silently drops a regression guard for the preparer path | The inverted test asserts **field rejection** and a **companion preparer-pass test** keeps the free-text allowance covered for `reporting_manager`/`system_admin` |
