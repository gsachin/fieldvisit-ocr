---
title: "Commercial Quotation Workflow — UAT and Release Verification"
subtitle: "Cross-role acceptance statements, e2e rewrite (Q11), release evidence (Q13)"
author: "TPO / Product Owner"
date: "Version 1.0 · 29 December 2026"
subject: "UAT statements and release verification plan for the quotation capture workflow"
keywords: "UAT, quotation, release verification, Playwright, PostgreSQL, acceptance"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | CQW-05 |
| Document title | Commercial Quotation Workflow — UAT & Release Verification |
| Version | 1.0 |
| Status | For build review |
| Date | 29 December 2026 |
| Depends on | CQW-01…04 implemented (Phases 1–5) |
| Related bugs | BUG-Q11 (e2e rewrite), BUG-Q13 (release verification) |

---

# 1. Actors and roles used in UAT

| Actor | Role | Surface |
|---|---|---|
| **Ravi** | `field_visitor` | Android field app |
| **Priya** | `reporting_manager` | Dashboard (preparer) |
| **Suresh** | `system_admin` | Dashboard (preparer + admin) |
| **Meera** | `accounts` | Dashboard (approval inbox, finance) |
| **Kiran** | `inventory_user` | Dashboard (stock verification) |

Lifecycle under test (backend-enforced, `services/commercial.py:1661-1686`):

```
draft → pending_approval → commercial_approved → inventory_verified → issued → accepted | rejected | expired
```

---

# 2. UAT statements

Format: **[ID] As a <role>, I <intent>, so that <value>** — with Given/When/Then and the bug/decision it closes.

## 2.1 Capture and pricing authority

| ID | Statement | Given / When / Then | Closes |
|---|---|---|---|
| **UAT-01** | As **Ravi**, I enter only *what* and *how many* on a quotation line, so that I never invent a price | Given a draft quotation form on Android, When I add a material line and a service line, Then I see **only** picker + quantity (+ optional description) — **no** rate/discount/GST/HSN inputs and no "Add free-text line" button; the submit succeeds with zero money fields sent | Q02, Q03 |
| **UAT-02** | As **Ravi**, I can set only validity — not commercial terms — so that GSTIN and terms stay a preparer's statement | Given my draft, When I submit with a valid-until date, Then **201**; When I attempt the same with `terms` or `customer_gstin` set (raw API), Then **403 FORBIDDEN** naming the preparer-only field; `contingency_paise` likewise **403** (existing) | Q01, D-CQW-01 |
| **UAT-03** | As **Priya**, I trust that every field-submitted line is priced from master data | Given Ravi submits a part line, When the draft is stored, Then `rate_paise = Material.unit_price_minor`, `hsn_sac`/`unit`/`description` from the material row, `gst_rate_bp = material.gst_rate_bp or 0`, `discount_paise = 0` — **regardless of any values Ravi's client sent** (hostile values → 422) | Q01, D-CQW-02 |
| **UAT-04** | As **Ravi**, an incomplete material master never blocks my submission, but the gap is visible to the preparer | Given a material with `hsn_sac = NULL` and/or `gst_rate_bp = NULL`, When I submit, Then **201** with `hsn_sac = None`, `gst_rate_bp = 0`; When the preparer submits for approval with GST > 0 and no HSN, Then the **existing issue-time gate rejects** it (surfaces at submit, not in the field) | D-CQW-02 |
| **UAT-05** | As **Ravi**, I cannot submit a free-text priced service line | Given the Android form (no free-text button), When I call `POST /v1/quotations` with a `kind=service` line without `service_id`, Then **422** `lines[i].service_id` — "Choose a service from the Service Master." | Q03 |
| **UAT-06** | As **Priya**, free-text service lines and deliberate price adjustments remain mine | Given a `reporting_manager` session, When I create/update a draft with a free-text service line and an adjusted rate/discount on a material line, Then **201/200** and **my values are stored** (server does not overwrite a preparer) | Q01 (companion rule), R6 |

## 2.2 Step-5 quotation context

| ID | Statement | Given / When / Then | Closes |
|---|---|---|---|
| **UAT-07** | As **Ravi**, I can attach optional context so the preparer understands the job | Given a draft in progress, When I type an optional description (≤2000 chars) and attach up to **5** files (images/PDF/.docx, each ≤10 MiB), Then upload succeeds per file (`kind=quotation_note`) and submit carries `description` + `attachment_ids`; When I try a **6th** file or an 11 MiB file, Then UI blocks it (client check) and the server agrees (**422** / **413**) | Step 5, D-CQW-05 |
| **UAT-08** | As **Ravi**, description and files are optional — an empty Step 5 never blocks me | Given no description and no files, When I submit, Then **201** (no context required) | Step 5 |
| **UAT-09** | As **Ravi**, my context files are mine to review before submit, and gone from my view after | Given uploaded (unlinked) files, When I re-open the draft, Then local preview shows them (cache); When the quotation is submitted/linked, Then Android **never renders** the context again and `GET /v1/attachments/{id}/content` returns **403** for me | D-CQW-04 |
| **UAT-10** | As **Priya**, I see Ravi's context when I review, and only internal roles do | Given a quotation with linked files, When Priya (or Suresh/Meera) opens the detail page and the approvals review, Then description + attachment chips render and open via `/api/attachments/[id]`; When `inventory_user`/`master_data_admin`/`field_visitor` request the file content, Then **403** | D-CQW-04, CQW-02 §5 |
| **UAT-11** | As **Meera (accounts)**, the context I see never leaks to the customer | Given a linked description + files, When the quotation PDF is generated and sent, Then the PDF contains **no** description text and **no** attachment (template untouched); the issued document is unchanged from today's format | D-CQW-04 |
| **UAT-12** | As a security reviewer, hostile documents cannot enter the evidence store | Given upload attempts: `.doc` legacy file, a `.docx` containing `vbaProject.bin`, a zip with `../` entry names, a zip-bomb ratio, an empty file, an 11 MiB file → Then **415/422/413** respectively, none stored; a valid `.docx`/`.pdf`/image passes and is malware-scanned | D-CQW-06, CQW-02 §6 |

## 2.3 Lifecycle-aware money display

| ID | Statement | Given / When / Then | Closes |
|---|---|---|---|
| **UAT-13** | As **Ravi**, I never see quotation money before it is a finished document | Given my quotation in `draft`/`pending_approval`/`commercial_approved`/`inventory_verified`, When I view list and detail via API, Then every money field (`rate/discount/gst/line_total/tax/subtotal/…/total/contingency`, register `total/tax/mismatch`) is **`null`** and the Android UI renders **no** currency text (not even ₹0); direct API calls agree — server-enforced | Q04, D-CQW-03 |
| **UAT-14** | As **Ravi**, after approval I can view, download and share the readymade quotation with its value | Given the quotation reaches `issued` (also `accepted`/`rejected`/`expired`), When I open it on Android, Then money fields are returned and rendered, and the PDF download works | Q04, product model |
| **UAT-15** | As **Priya/Meera/Kiran**, money is always visible to me in every status | Given any web role in `COMMERCIAL_ROLES` (and `inventory_user`/`master_data_admin` on their surfaces), When they view detail/register/approvals in any status, Then money is present and null-safe rendering never hides it | Q04 (negative case) |

## 2.4 Web preparation (prefill) and decisions

| ID | Statement | Given / When / Then | Closes |
|---|---|---|---|
| **UAT-16** | As **Priya**, picking a material fills the line with master data so I adjust instead of transcribe | Given the new/edit quotation form, When I search and select a material (debounced `q`), Then description/HSN/unit/rate/GST populate from the master response; changing the selection re-prefills; I can then edit rate/discount/GST deliberately and my edits persist | Q05 |
| **UAT-17** | As **Priya**, services come from a searchable Service Master, not a UUID box | Given the service field, When I type a query, Then `/v1/service-catalogue?q=` results appear (≤20); selecting fills description/SAC/charge/GST; an explicit "Free-text line" option remains for off-master work | Q09 |
| **UAT-18** | As **Priya**, a master-data fetch failure is loud, not a UUID text box | Given the materials/services request fails, Then an error banner with retry renders and the raw "Material UUID" input **never** appears | Q05 (§1.1 #2) |
| **UAT-19** | As **Priya**, I approve/decline a pending item with full information | Given Ravi's submission (priced lines + context), When I open the approval inbox review, Then lines show master-derived prices, context shows description/attachments, and approve/return/reject behave as today (return requires comment) | workflow model |
| **UAT-20** | As **Meera**, I can download the PDF I can open the page for | Given an `issued` quotation, When the accounts user clicks Download PDF on the detail page, Then **200** (proxy gate now `COMMERCIAL_ROLES`), not 403 | extra finding, CQW-04 §5 |

---

# 3. E2E rewrite — BUG-Q11 (`qa-company-tax-profile.spec.ts`)

## 3.1 Why it must change (live facts)

| Line(s) in spec | Problem |
|---|---|
| `:196`, `:261`, `:288` | clicks `button name "Issue quotation"` — **no such button exists**; the draft action is **"Submit for approval"** (`QuotationLifecycleActions.tsx:204`) and issue-to-customer happens at `inventory_verified` (**"Issue to customer"**, `:288`) |
| `:265-266`, `:292-293` | expects banner `"Quotation issued and number assigned."`; live `DONE_MESSAGES["issued"]` = `"Quotation issued to the customer — number assigned and PDF generated."` (`page.tsx:155`) |
| `:165-186` | seeds drafts via `POST /v1/quotations` with client money values — after Phase 2 this must be a **field payload** (ids+qty) or a preparer session, or the seed gets 422 |
| `:88-91`, `:101-102`, `:206` | requires a clean dev DB + `skipIfRoleUnavailable` — keep these mechanics |

## 3.2 Target flow (post-change spec)

```
seed (system_admin session, preparer path):
  POST /v1/quotations {ticket_id, lines[service master ids], valid_until}  → draft
  (money values allowed — preparer; assert totals computed by server)

Act 1 — submit for approval:
  login reporting_manager → /commercial/quotations/{id}
  expect .commercial-totals labels (CGST/SGST/IGST/Total (INR)) — keep :81-86 assertions
  click "Submit for approval" → expect banner DONE_MESSAGES["submitted"?] / status pill pending_approval
  (assert ?done= redirect per detailHref — update expected key)

Act 2 — accounts decision:
  login accounts → /commercial/approvals → review shows lines + totals (+ context panel)
  approve → quotation reaches commercial_approved

Act 3 — inventory verification:
  login inventory_user → detail → "Approve stock verification" → inventory_verified

Act 4 — issue to customer:
  login reporting_manager → click "Issue to customer" →
  expect NEW banner text "Quotation issued to the customer — number assigned and PDF generated."
  expect redirect ?done=issued, status pill Issued, number assigned, PDF pill

Act 5 — money visibility (new, Q04):
  field_visitor session → API GET /v1/quotations/{id} → all money null pre-approval (seeded second draft)
  after Act 4 → money present
```

Totals assertions (`.commercial-totals > div` + `dt` labels, `:81-86`, `:256-259`, `:284-287`) and `?done=issued` redirect assertions (`:262-264`, `:289-291`) are **kept** where the UI still matches; banner strings and button names are corrected to live values.

---

# 4. Release verification — BUG-Q13

## 4.1 Migration `0054` on PostgreSQL (mandatory, not optional)

SQLite runs with FK enforcement **off** (no `PRAGMA foreign_keys=ON` anywhere in `backend/app`) and `render_as_batch=True` recreates tables on constraint changes — so `SET NULL` on `attachments.quotation_id` and the `AttachmentKind` CHECK swap are only truly exercised on PostgreSQL.

| Step | Command / action | Evidence |
|---|---|---|
| 1 | `alembic upgrade head` on a PG instance → single head `0054` | output log |
| 2 | `alembic downgrade -1` → back to `0053`, then upgrade again | output log (round-trip) |
| 3 | Opt-in PG test run: `TEST_POSTGRES_DATABASE_URL=… pytest -q` (pattern: `tests/test_centres_postgres.py:44-49`) | test log |
| 4 | Verify: `quotations.description` present; `attachments.quotation_id` FK + index present; `quotation_note` accepted by the kind CHECK; all 5 legacy kinds still accepted | SQL inspection + upload test |

## 4.2 Full verification matrix

| # | Check | Command / action | Pass criteria |
|---|---|---|---|
| 1 | Backend unit suite | `cd backend && pytest -q` | green (incl. inverted `test_t13:443`, new `test_cq01/cq04/cq05*` suites) |
| 2 | Dashboard typecheck/lint/test/build | `cd dashboard && npm run typecheck && npm run lint && npm run test && npm run build` | green |
| 3 | Android unit tests | `cd android && gradlew test` (or project equivalent) | green (incl. new role/context/money suites) |
| 4 | OpenAPI contract | `python3 scripts/check_openapi_contract.py --strict` | green after Phase-1 `--update` |
| 5 | Contract registry | `python3 scripts/check_api_contract_registry.py` | green |
| 6 | Service contract freshness | `python3 scripts/generate_service_openapi.py --check` | green (com.yaml unfrozen + regenerated) |
| 7 | Route authorization matrix | `python3 scripts/check_route_authorization_matrix.py` | green (quotation scope notes updated) |
| 8 | Architecture boundaries | `python3 scripts/check_architecture_boundaries.py --strict-modules` | green |
| 9 | Contract parity | `python3 scripts/check_contract_parity.py` | green (`Quotation*` not in parity pairs — verified — but run anyway) |
| 10 | PII + doc counts | `python3 scripts/check_pii.py --all`; `python3 scripts/update_doc_counts.py --check` | green / updated |
| 11 | Playwright full suite | `cd dashboard && npm run test:e2e` | green incl. rewritten `qa-company-tax-profile.spec.ts` (§3) |
| 12 | Smoke | `npm run smoke` / `npm run smoke:local` | green |
| 13 | PG migration run | §4.1 | green |

## 4.3 Exit criteria (release may ship when all hold)

- [ ] All decisions D-CQW-01…07 implemented exactly as recorded (no silent drift).
- [ ] Backend, dashboard, Android suites green (rows 1–3).
- [ ] All repo checks green (rows 4–10) — evidence outputs attached to the release note.
- [ ] Full Playwright green including the rewritten Q11 spec (row 11).
- [ ] Migration `0054` round-trip proven on PostgreSQL (§4.1).
- [ ] UAT-01…UAT-20 executed against a shared test environment with per-case pass/fail evidence (sign-off by TPO).
- [ ] Contract unfreeze (D-CQW-07) recorded in `architecture/api_contract_registry.json` history + release note.
- [ ] Open items (CDR for docx, BUG-Q06/Q07/Q08/Q10/Q12 backlog, web-side attachment upload) logged with owners — none blocking this release.

---

# 5. Evidence pack contents (what to attach to the release note)

1. This UAT sheet filled in (UAT-01…20, pass/fail, tester, date).
2. Terminal logs for rows 1–13 of §4.2.
3. PG migration up/down log (§4.1).
4. Screenshots: Android price-free form; Android post-approval detail with money; dashboard context panel; approvals review with context; masked-vs-unmasked API response pair.
5. Diff summary: migration `0054`, schema deltas, contract regeneration SHAs.
