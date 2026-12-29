---
title: "Commercial Quotation Workflow — Implementation Tracking"
subtitle: "Task/subtask register in dependency order with live status"
author: "TPO / Product Owner"
date: "Version 1.0 · 29 December 2026"
subject: "Implementation plan and task tracking for the quotation capture workflow"
keywords: "implementation tracking, tasks, quotation, status, blockers"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | CQW-06 |
| Document title | Commercial Quotation Workflow — Implementation Tracking |
| Version | 1.0 |
| Status | **ACTIVE** — updated on every task completion |
| Date | 29 December 2026 |
| Design basis | CQW-00…05 (this folder) |
| Order | Chronological, **least dependent → most dependent** (a task's blockers are always earlier in the list) |

## Status legend

| Symbol | Meaning |
|---|---|
| ⬜ | Not started |
| 🔄 | In progress |
| ✅ | Done (evidence in Comment) |
| ⛔ | Blocked (blocker ID in Comment) |
| ⏸️ | Deferred / out of scope (reason in Comment) |

---

# 0. Working process (adopted from the payroll handoff template, 29 Dec 2026)

The following rules govern every task in §1. Adapted from a proven
task-completion process used on another project; handoff/session machinery
dropped (docs live in-repo, single session), verification discipline kept.

| # | Rule | Applied as |
|---|---|---|
| **P1** | **Evidence per task** | Every task completion appends `evidence/<TASK-ID>.md` in this folder: commands run, real output, `exit code: N`, files changed. A task is not ✅ without evidence. |
| **P2** | **Tests first** | For implementation tasks with a test plan (Phase 2 → T3.x, Phase 4/5 test suites): write the test first, run it and record the **real failure**, then implement, then record green. Failure output is part of the evidence. |
| **P3** | **Verify with repo tooling** | The "verify step" per task = the existing checks, named explicitly in the task's Comment (e.g. `pytest -q tests/test_cq01…`, `npm run typecheck`, `check_openapi_contract.py --strict`). No custom verifier. |
| **P4** | **Independent second pass** | At each phase gate (T1.6, T3.6, T5.9, T6.4) a **subagent reviewer** re-runs the checks and reviews the diff against the task entry. It is instructed not to trust this register's claims. Review verdict (PASS/FAIL + file:line) is recorded in the evidence file. Merge/continue only on PASS. |
| **P5** | **Anti-gaming review criteria** | The reviewer specifically checks: empty/no-op handlers, tests without real assertions, weakened or deleted assertions, skipped steps, claims of completion without evidence. |
| **P6** | **Report style** | After each phase: `DONE` or `BLOCKED` per task, plus an explicit "incomplete" list. Blockers/open questions go to §0.1/0.2 immediately — never buried. |
| **P7** | **Read first** | Each task's "Read first" = the `CQW-0x §y` references in its Comment row; the reviewer reads the same sections before judging. |
| **P8** | **Scope lock** | One task at a time in dependency order; no application code outside the task's listed files; no test weakening to make a task pass. |
| **P9** | **UX expert pass (user mandate, 29 Dec 2026)** | No dashboard (Phase 5) or Android (Phase 4) UI/UX change is judged on implementation judgement alone. **Before** the task: a UX-expert subagent reviews the CQW-03/04 screen spec against the live markup/components and returns concrete recommendations (layout, states, copy, empty/error/loading, accessibility, design-system consistency). I implement against them, then a **second** UX pass reviews the diff. Both verdicts (with the delta actually applied) are recorded in the task's evidence file. Scope per user decision: **Dashboard + Android** (PDF/e2e presentation excluded for now). UX issues found that are outside the task's scope go to §0.2, never silently dropped. |

---

# 0. Blockers and open questions

## 0.1 Blockers (must clear before the marked task)

| ID | Blocker | Affects | Status | Resolution / notes |
|---|---|---|---|---|
| **BLK-1** | PostgreSQL instance not yet confirmed for the migration round-trip run (`alembic upgrade/downgrade` + `TEST_POSTGRES_DATABASE_URL` pytest). SQLite runs with FK enforcement off, so `SET NULL` + CHECK swap are only truly proven on PG. | T6.2, exit criteria CQW-05 §4.3 | ⬜ OPEN — needs a PG connection string / deploy environment from the user | Non-blocking until Phase 6; design and all other phases proceed on SQLite |
| **BLK-2** | `contracts/openapi/com.yaml` is `x-anita-contract-state: frozen` (freeze-blockers reference D-03/ADR-010/ADR-014). Unfreezing is a recorded governance act. | T1.5 | ✅ CLEARED — treated as approved by decision **D-CQW-07** (user sign-off, 29 Dec 2026); unfreeze recorded in registry history during T1.5 | |
| **BLK-3** | None identified for Phases 1–5 (all decisions D-CQW-01…07 locked; all APIs/patterns verified to exist in live code). | — | ✅ N/A | |

## 0.2 Open questions (non-blocking; defaults applied — object if wrong)

| ID | Question | Default applied | Status |
|---|---|---|---|
| **OQ-1** | Web-side attachment *upload* for quotations (preparer adds a file during draft edit) | **Out of scope this release** — web is read-only for context; field captures files (CQW-04 §3.1). Backend link API would accept preparer uploads if later needed. | ⏸️ recorded |
| **OQ-2** | `/api/attachments/[id]` BFF gate excludes `accounts` (`INTERNAL_ROLES`) while backend context-read includes accounts | **Fix included** in this release (T5.7) — widen the proxy gate for quotation context so UAT-10/20 pass | ✅ decided |
| **OQ-3** | Android re-view of *uploaded* files before submit (server round-trip) | **Local-only preview first**; `GET /v1/attachments/{id}/content` client call recorded as follow-up (CQW-03 §3.3 option B) | ⏸️ recorded |
| **OQ-4** | Full CDR/content-disarm for `.docx` | **Container validation + macro rejection + malware scan now**; full disarm → `29_AV_CDR_Pipeline` follow-up (CQW-01 §12) | ⏸️ recorded |
| **OQ-5** | Exact `?done=` banner keys for the Q11 e2e rewrite | Read live `DONE_MESSAGES` at T6.1 implementation time and assert against live strings | ⬜ open until T6.1 |
| **OQ-6** | BUG-Q06 (`verify-stock` missing record scope), Q07, Q08, Q10, Q12 | Out of scope; findings recorded in CQW-00 §2.2 / CQW-02 §7 | ⏸️ recorded |
| **OQ-7** | Ticket picker on the quotation form has the same 200-row `<select>` + raw-UUID-fallback disease the change set fixes for materials/services (`QuotationForm.tsx:194-222`) | **Out of scope** — fix ships only for material/service pickers; ticket picker keeps its own fallback + banner | ⏸️ recorded (UX pre-review E1) |
| **OQ-8** | Register hides "Grand total" when contingency is legitimately **₹0** — truthiness checks (`commercial/page.tsx:479-488`) treat 0 as absent | **Out of scope** — zero-value semantics bug, not masking; record for backlog | ⏸️ recorded (UX pre-review E2) |
| **OQ-9** | Approvals inbox N+1 render (2 requests × up to 50 items before first byte) and every review renders `<details open>` → very long page (`approvals/page.tsx:435-437,106`) | **Out of scope** — latency/scanability backlog item | ⏸️ recorded (UX pre-review E3) |
| **OQ-10** | Local `formatQuantity`/`formatGstRate` duplicated in `quotations/[id]/page.tsx:46-57` and `approvals/page.tsx:49-60`, drifting from the null-safe `lib/format.ts:144-158` | **Consolidation is in scope only where null-safety requires it** (R1/R4 of the UX verdict); full dedup deferred | 🔄 partial — see `evidence/T5-ux-pre-review.md` |
| **OQ-11** | `CommercialDetailPage.test.ts:317` asserts `₹0.00` and `:737` asserts contingency `₹50.00` — these lock current rendering | **In scope for T5.8** but must be a *deliberate inversion*, not a silent edit (anti-gaming rule P5) | ⬜ tracked for T5.8 |
| **OQ-12** | Android `Amend (new version)` renders on `accepted` and `rejected` quotations (BUG-Q07) | **Out of scope** — recorded in Android UX pre-review; backlog | ⏸️ recorded (`evidence/T4-ux-pre-review.md`) |
| **OQ-13** | Android accept action label `Field visitor recorded customer acceptance` has no confirmation dialog; reject card shows error before interaction | **Out of scope** — UX backlog | ⏸️ recorded (Android UX pre-review OOS-2) |
| **OQ-14** | Android form has no unsaved-changes guard on back; lines/validUntil use `remember` not `rememberSaveable` (new fields covered by R11) | **Out of scope** — UX backlog | ⏸️ recorded (Android UX pre-review OOS-3) |
| **OQ-15** | `TicketQuotationsScreen` empty state is a long paragraph; clickable card lacks visible affordance/`onClickLabel` | **Out of scope** — UX backlog | ⏸️ recorded (Android UX pre-review OOS-4) |
| **OQ-16** | Android `formatPaise` uses `Double` division — precision/grouping risk for large amounts | **Out of scope** — use BigDecimal in backlog | ⏸️ recorded (Android UX pre-review OOS-5) |
| **OQ-17** | Android PO capture form still exposes rate/discount/GST/HSN to field users | **Out of scope** — separate PO workflow decision | ⏸️ recorded (Android UX pre-review OOS-6) |
| **OQ-18** | Android detail never shows `contingency_paise`/grand total for issued quotations while server grand total = total + contingency | **Out of scope** — data consistency backlog | ⏸️ recorded (Android UX pre-review OOS-7) |
| **OQ-19** | `AnitaTopBar` clamps title/subtitle to one line with ellipsis at 200% font scale globally | **Out of scope** — design-system backlog | ⏸️ recorded (Android UX pre-review OOS-8) |
| **OQ-20** | Android detail action message wiped by follow-up `loadQuotation` reset; approvals/register fetch failures silently swallowed | **Out of scope** — UX/state backlog | ⏸️ recorded (Android UX pre-review OOS-9/10) |

---

# 1. Task register (chronological, least → most dependent)

## Phase 0 — Decisions and design (prerequisite for everything)

| Task | Subtasks | Status | Comment |
|---|---|---|---|
| **T0.1** Decisions locked | D-CQW-01 field header fields (valid_until only) · D-CQW-02 master gaps (snapshot as-is) · D-CQW-03 masking (server-side lifecycle-aware) · D-CQW-04…06 attachments (internal, ≤5×10MB, docx) · D-CQW-07 contract unfreeze | ✅ | User answered all three design questions, 29 Dec 2026; recorded in `00_Index` §4 |
| **T0.2** Per-system analysis | DB · Backend API · Dashboard · Android fact sheets (file:line) | ✅ | Four parallel analyses completed before any doc; synthesis in `00_Index` §1 |
| **T0.3** HLD/LLD pack | `00_Index` · `01_HLD` · `02_LLD_Backend` · `03_LLD_Android` · `04_LLD_Dashboard` · `05_UAT_and_Release` | ✅ | Six docs written 29 Dec 2026 |
| **T0.4** Tracking register (this file) | Task list + blockers/open questions | ✅ | This document |

## Phase 1 — DB migration + API schemas + contract (least dependent; everything else consumes this)

| Task | Subtasks | Status | Comment |
|---|---|---|---|
| **T1.1** Model edits | `Quotation.description` (Text nullable) · `Attachment.quotation_id` (FK→quotations, SET NULL, index) · `AttachmentKind.QUOTATION_NOTE` | ✅ | Files: `db/models/commercial.py`, `db/models/intake.py`, `db/models/enums.py`. Evidence `evidence/T1.1.md` (authored in `7526c44`, verified here) |
| **T1.2** Migration `0054_quotation_context_pricing.py` | `down_revision="0053"` · add description · add quotation_id + FK + index · batch CHECK swap for kind · downgrade path | ✅ | House rules: `op.f()` wrappers, explicit ck names, `batch_alter_table` (CQW-02 §1.3). SQLite round-trip upgrade→downgrade→upgrade exit 0; FK `SET NULL`, index and 6-value CHECK verified in DDL. PG still BLK-1. Evidence `evidence/T1.2.md` |
| **T1.3** API schema edits | `QuotationLineIn` money → optional · `QuotationCreate/Update` + `description`, `attachment_ids[≤5]` · `QuotationLineOut`/`QuotationOut`/`CommercialRegisterItemOut` money → `int\|None` · `QuotationOut` + `description` + `attachments` · new `QuotationAttachmentOut` | ✅ | `app/api_schemas/commercial.py`; `CommercialRegisterSummaryOut` aggregates also nullable (extra, consistent). Evidence `evidence/T1.3.md` |
| **T1.4** Serializer shape (skeleton only) | signature changes may be stubbed here if preferred; **real masking logic is T2.5** | ⏸️ | Deferred **into T2.5/T2.6** on purpose: schema defaults (`description=None`, `attachments=[]`, nullable money) keep `--strict` green without touching `serialize_quotation*`. Carried risk: BUG-Q04 masking not yet effective. Evidence `evidence/T1.4.md` |
| **T1.5** Contract regeneration + unfreeze | `check_openapi_contract.py --update` → `--strict` · unfreeze `com.yaml` + `generate_service_openapi.py --write` · `api_contract_registry.json` · `route_authorization_matrix.json` scope notes · event registry confirm (no payload change) | ✅ | BLK-2 cleared via D-CQW-07; exit gate strict + registry green. **Drift found & fixed:** `update_doc_counts` was stale (schemas 237 vs 238, new `QuotationAttachmentOut`) → `--write` run. Evidence `evidence/T1.5.md` |
| **T1.6** Phase-1 gate check | `check_openapi_contract --strict` · `check_api_contract_registry` · `generate_service_openapi --check` · `check_route_authorization_matrix` | ✅ | All four exit 0, plus parity / boundaries / event registry / doc-counts green. Run with `backend\.venv\Scripts\python.exe` (system python has no `uvicorn`). Evidence `evidence/T1.6.md` |

## Phase 2 — Backend service (depends on Phase 1)

| Task | Subtasks | Status | Comment |
|---|---|---|---|
| **T2.1** Service constants | `QUOTATION_MONEY_READ_ROLES` · `QUOTATION_CONTEXT_READ_ROLES` · `PRE_APPROVAL_STATUSES` · `MONEY_LINE_KEYS`/`MONEY_HEADER_KEYS` | ✅ | `services/commercial.py` (CQW-02 §3.1). Evidence `evidence/T2.md` |
| **T2.2** `_guard_field_payload` | field money lock (422 field errors) · free-text service rejection · `customer_gstin`/`terms` 403 guards (create + `model_fields_set` on update) · `valid_until` untouched | ✅ | Pattern: `_guard_contingency:667` (CQW-02 §3.2). Header guards raised before collected line errors. `_is_field_actor` also excludes web preparers holding the seeded `field_visitor` role (`evidence/T2.md` decision 7, `evidence/T3.2.md`) |
| **T2.3** Server pricing | NEW `_resolve_material_lines` (master snapshot, NULL HSN→None, NULL GST→0, 0-price allowed) · role split overwrite-vs-keep for material **and** existing `_resolve_service_lines` (preparer adjustments survive) | ✅ | CQW-02 §3.3–3.4; `test_t13:292` inverted under Rule B (`evidence/T3.1.md`) |
| **T2.4** Context link validation | `_validate_quotation_context` (ticket match, kind=quotation_note, no cross-quotation link, dedupe, ≤5) · link on create · swap on draft update (unlink orphans) | ✅ | Pattern: `_validate_document_attachment:2105` |
| **T2.5** Role-aware masking | `serialize_quotation(row, db, roles=)` + `serialize_quotation_line(mask_money=)` · register/summary masking · `description` + `attachments` metadata emission | ✅ | CQW-02 §3.6. Leak self-audit in `evidence/T2.md` |
| **T2.6** Route wiring | pass `roles` into serializers at all quotation call sites (`commercial.py` api:247,269,295,333,364,402,426,452,478,626 + register/summary) · no gate changes | ✅ | CQW-02 §4 |
| **T2.7** Attachment access branch | `_ensure_attachment_access`: linked (`quotation_id` set) → `QUOTATION_CONTEXT_READ_ROLES` only, placed **before** ticket branch; unlinked → existing uploader/ticket scope | ✅ | `submissions.py:97-135` (CQW-02 §5) |
| **T2.8** Ticket upload kind | add `quotation_note` to `TICKET_ATTACHMENT_KINDS` (`tickets.py:54-58`) | ✅ | No new route → no matrix op. Also fixed duplicate-upload response status (200, not 201) in `tickets.py:375,426` — found by T3.4 (`evidence/T3.4.md`) |
| **T2.9** docx ingestion | `ALLOWED_UPLOADS` + docx MIME + ext map (`submissions.py:21-26`, ~305) · `ALLOWED_MIMES` (`security/evidence.py:27`) · NEW `app/security/docx.py` container validation (zip header, ≤100 entries, ≤20× ratio, zip-slip, macro parts, require `[Content_Types].xml`+`word/document.xml`) · wire into `EvidencePipeline.process` before AV scan | ✅ | CQW-02 §6; OQ-4 (full CDR deferred) |
| **T2.10** Create/update flow integration | `create_quotation`: guard → resolve (service+material) → validate → context link → totals → audit · `update_quotation`: draft guard → field guard → context swap → resolve → totals | ✅ | CQW-02 §3.7 |

## Phase 3 — Backend tests (depends on Phase 2)

| Task | Subtasks | Status | Comment |
|---|---|---|---|
| **T3.1** Invert + companion tests | INVERT `test_t13_service_catalogue.py:443` → field free-text **422** (rename) · NEW preparer free-text **201** companion · `:292` hostile-money test inverted to **422** per HLD §4.2 (LLD §8.1 prediction stale) | ✅ | R6 mitigation (CQW-02 §8.1). Hostile-money test inverted to **422** per HLD §4.2; free-text companion **201**. Evidence `evidence/T3.1.md` |
| **T3.2** `test_cq01_pricing_lock.py` | 10 cases: hostile material overwrite · legal field payload · money-present 422 · gstin/terms 403 · valid_until 201 · preparer adjustment kept · preparer free-text · NULL HSN/GST snapshot · inactive material 422 · PATCH mirror | ✅ | CQW-02 §8.2. 11 tests pass; case 1 encoded as **422** per HLD §4.2 (LLD §8.2 case 1 stale — documented). Evidence `evidence/T3.2.md` |
| **T3.3** `test_cq04_masking.py` | field pre-approval all-null · field issued returned · web draft returned · register masked/unmasked · accounts always | ✅ | CQW-02 §8.3. 2 tests pass. Evidence `evidence/T3.3.md` |
| **T3.4** `test_cq05_context.py` | upload kind · link ≤5 · 6th 422 · wrong ticket 422 · wrong kind 422 · dup/cross-link 422 · field content after link 403 · web content 200+headers · field before link 200 · inventory/master_data linked 403 · PATCH swap · non-draft 409 | ✅ | CQW-02 §8.4. 5 tests pass. Found & fixed duplicate-upload HTTP 200 (`tickets.py`). Evidence `evidence/T3.4.md` |
| **T3.5** `test_cq05_docx.py` | valid docx · `.doc` 415 · macro 415/422 · zip-slip · zip-bomb · >10MB 413 · empty · image/pdf regression | ✅ | CQW-02 §8.5. 9 tests pass. Evidence `evidence/T3.5.md` |
| **T3.6** Full regression | `cd backend && pytest -q` green (410 baseline + new) · root checks re-run | ✅ | Exit gate for Phase 4/5 start. Full `pytest -q`: **718 passed, 4 skipped, 0 failed** in 927.95s (exit 0); all root checks green; independent reviewer PASS (0 blocking). Evidence `evidence/T3.6.md` |

## Phase 4 — Android (depends on Phase 3; **parallel with Phase 5**)

| Task | Subtasks | Status | Comment |
|---|---|---|---|
| **T4.1** Price-free form state | remove rate requirement in `issues()` (`CommercialForms.kt:95`) · delete `"18"` GST default (`:135`) · `toLine()` universal placeholder/omit (`:101-118`) · drop money fields from field-mode state | ✅ | CQW-03 §2.1; `evidence/T4.1.md` |
| **T4.2** Form UI | remove money inputs (`:261-286`) · remove "Add free-text line" (`QuotationFormScreen.kt:164-167`) · keep valid-until · fail-closed role detection (`ServiceViewModel.kt:29` pattern) | ✅ | CQW-03 §2.2–2.3; P9 pre-review R1–R12 applied; `evidence/T4.2.md` |
| **T4.3** Step-5 capture | description multiline (≤2000, `CompletionScreen.kt:263-269` pattern) · ≤5-file `OpenDocument` picker (`ServiceReportScreen.kt:82-93` pattern) · local preview + remove · upload `kind=quotation_note` via existing multipart helper (`FieldRepository.kt:248-263`) → collect ids → include `description`+`attachment_ids` in create/update · abort-on-failure with retry-safe pending set | ✅ | CQW-03 §3.2; includes R4/R5/R6 fixes (size exact copy, back/date/picker/BackHandler disabled while saving); `evidence/T4.3.md` |
| **T4.4** MIME + size plumbing | `MediaFiles.kt:8-24` stop forcing `.jpg` (real extension from SAF MIME) · `FieldRepository.kt:16-22` pass real MIME · `KIND_QUOTATION_NOTE` · client-side 10 MiB check with friendly error · `Errors.kt:50` 413 copy | ✅ | CQW-03 §3.4; ceiling-rounded `formatFileSize` + `actualBytes`; red test captured then green; `evidence/T4.4.md` |
| **T4.5** Nullable money DTOs + display | sync DTOs to Phase-1 contract (`Long?`) · null-safe rendering in `QuotationsScreens.kt` (:151, :257-273, :313-327) — hide money rows/columns when masked, never ₹0 | ✅ | CQW-03 §4; `QuotationMoneyDisplayTest` 6/6; `evidence/T4.5.md` |
| **T4.6** Android tests | rewrite `CommercialFormsTest.kt:12-45,:58-70,:172-220` · keep `ServiceContractTest.kt:154-171` green · NEW `QuotationFormRoleTest` · NEW `QuotationContextTest` · NEW `QuotationMoneyDisplayTest` | ✅ | CQW-03 §5; 4 suites + `ServiceReportContractTest` updated, stale test compile failure recorded; 122 tests 0 failures; `evidence/T4.6.md` |
| **T4.7** Android gate | full `gradlew test` green | ✅ | Final `gradlew test --offline` exit 0; P9 second UX pass FAIL→PASS (R5 fixes + `BackHandler`), non-blocking deviations recorded; `evidence/T4.7.md` |

## Phase 5 — Dashboard (depends on Phase 3; **parallel with Phase 4**)

| Task | Subtasks | Status | Comment |
|---|---|---|---|
| **T5.1** Types | `domain/types.ts`: `Quotation.description`/`attachments` · `QuotationAttachment` interface · money → `number\|null` on Quotation/QuotationLine/CommercialRegisterItem | ✅ | CQW-04 §3.2; `evidence/T5.1.md` (typecheck transitional red at T5.6 render sites, documented) |
| **T5.2** Searchable pickers | extend `QuotationFormOption` with prefill fields · debounced `q` search (300 ms, limit 20) for materials **and** services (new `/v1/service-catalogue?q` call) · explicit error banner on failure · **remove raw-UUID fallback input** · shared component for new + detail pages | ⬜ | CQW-04 §2.1; fixes `new/page.tsx:58-63` silent failure |
| **T5.3** Prefill on select | part: description/hsn/unit/rate/GST from material (respect `price_visible`) · service: name/sac/charge/gst · re-prefill on change · keep echo-option for legacy ids · free-text option preparer-only | ⬜ | CQW-04 §2.2–2.3 |
| **T5.4** Form payload | `emptyQuotationLine` drop `gst "18"` → blank · `QuotationLinePayload` money optional · `parseQuotationLinesJson` presence-conditional · `quotationPayloadFromForm` omit blanks + pass `description` | ⬜ | CQW-04 §2.4 |
| **T5.5** Context display | detail **"Quotation context"** panel (description + `AttachmentGrid`) · approvals `QuotationReview` description + chips · `QuotationForm` optional description textarea (create+edit) · **no** register change · PDF template untouched | ⬜ | CQW-04 §3.1 |
| **T5.6** Null-safe money rendering | detail `:770-781`/`:790-847` · register `:469-489` · approvals `:157-237` — no `₹NaN`/`₹0` on masked nulls | ⬜ | CQW-04 §4 |
| **T5.7** Proxy fixes | PDF proxy `APPROVER_ROLES` → `COMMERCIAL_ROLES` (`pdf/route.ts:24`) · attachments proxy gate allows `accounts` for quotation context (OQ-2) | ⬜ | CQW-04 §5 |
| **T5.8** Dashboard tests | update `QuotationForm.test.ts` · `commercial-actions.test.ts` · `actions.test.ts` · `CommercialDetailPage.test.ts` · `pdf/route.test.ts` · `CommercialApprovalInboxPage.test.ts` · `dashboard-guards.test.ts` (if actions change) · NEW `QuotationPickerTest` · NEW `QuotationContextTest` · NEW `QuotationMoneyNullTest` | ⬜ | CQW-04 §6 |
| **T5.9** Dashboard gate | `npm run typecheck && lint && test && build` green | ⬜ | |

## Phase 6 — Release verification (depends on Phases 4 + 5)

| Task | Subtasks | Status | Comment |
|---|---|---|---|
| **T6.1** Q11 e2e rewrite | `qa-company-tax-profile.spec.ts`: fix buttons `:196/:261/:288` → "Submit for approval"/"Issue to customer" · banner strings → live `DONE_MESSAGES` (resolve OQ-5) · seed payload → preparer/field-correct · add accounts-decision + inventory-verify acts · add field-masking act (UAT-13/14) | ⬜ | CQW-05 §3 |
| **T6.2** PG migration run (BLK-1) | `alembic upgrade head` → `downgrade -1` → upgrade on PG · `TEST_POSTGRES_DATABASE_URL` pytest · verify description/FK/index/CHECK | ⛔ | **BLK-1: awaiting PG connection string** — everything else in Phase 6 can run without it |
| **T6.3** Full suites | backend `pytest -q` · dashboard `typecheck/lint/test/build` · `gradlew test` · Playwright full · smoke | ⬜ | CQW-05 §4.2 rows 1–3, 11–12 |
| **T6.4** Root checks | contract `--strict` · registry · `generate_service_openapi --check` · route matrix · boundaries · parity · `check_pii --all` · `update_doc_counts --check` | ⬜ | CQW-05 §4.2 rows 4–10 |
| **T6.5** UAT execution | UAT-01…UAT-20 against shared env, evidence sheet | ⬜ | Requires a deployed build — scheduling question for user |
| **T6.6** Release evidence pack | logs, screenshots, diff summary, contract-unfreeze record | ⬜ | CQW-05 §5 |

---

# 2. Dependency graph (why this order)

```
T0 (decisions/design)
 └─ T1.1 model → T1.2 migration → T1.3 schemas → T1.5 contract regen → T1.6 gate   [BLOCKED BY BLK-2 → cleared]
     └─ T2.1 constants → T2.2 payload lock → T2.3 pricing → T2.4 context link
         → T2.5 masking → T2.6 routes → T2.7 access → T2.8 kind → T2.9 docx → T2.10 flow
         └─ T3.1…T3.5 tests → T3.6 pytest green
             ├─ T4.1→T4.7 (Android)        ┐ parallel
             └─ T5.1→T5.9 (Dashboard)      ┘
                 └─ T6.1 e2e → T6.3 suites → T6.4 checks → T6.5 UAT → T6.6 evidence
                     T6.2 PG run ⛔ BLK-1 (parallel slot, needs environment)
```

**Rule:** no task starts while any earlier-numbered task on its path is ⬜/🔄/⛔.

---

# 3. Change log (append on every status update)

| Date | Task | From → To | Note |
|---|---|---|---|
| 29 Dec 2026 | T0.1–T0.4 | ⬜ → ✅ | Decisions locked, analysis done, HLD/LLD pack + this register written |
| 29 Dec 2026 | BLK-2 | OPEN → CLEARED | D-CQW-07 unfreeze approved by user |
| 29 Dec 2026 | T1.1–T1.3, T1.5, T1.6 | ⬜ → ✅ | Continuation session verified the Phase-1 code already authored in `7526c44` (register had not been updated). SQLite migration round-trip + all four T1.6 gates green; `update_doc_counts` drift (237→238 schemas) found and fixed. Evidence: `evidence/T1.1…T1.6.md` |
| 29 Dec 2026 | T1.4 | ⬜ → ⏸️ | Serializer skeleton folded into T2.5/T2.6 — schema defaults keep the contract green without it; BUG-Q04 masking therefore still pending on T2.5 |
| 29 Dec 2026 | §0 process | + **P9** | User mandate: dashboard/Android UI-UX changes require an expert subagent pass before implementation and a second pass on the diff; verdicts go in the task evidence (scope: Dashboard + Android) |
| 29 Dec 2026 | T2.1–T2.10 | ⬜ → ✅ | Phase 2 service code verified and regression fixed: `_is_field_actor` now excludes web preparers holding the seeded `field_visitor` role; pre-CQW tests split Rule A (mechanics stay on preparer path) / Rule B (contract tests inverted to HLD §4.2). Evidence `evidence/T2.md` |
| 29 Dec 2026 | T3.1–T3.5 | ⬜ → ✅ | New suites `test_cq01_pricing_lock.py` (11), `test_cq04_masking.py` (2), `test_cq05_context.py` (5), `test_cq05_docx.py` (9) + T13 inversions/companion. Real failures found: ticket duplicate upload returned 201 (fixed to 200 in `api/v1/tickets.py`), two `test_cq01` assertion defects. Targeted 22-file batch **152 passed**. Evidence `evidence/T3.1…T3.5.md` |
| 29 Dec 2026 | T3.6 | ⬜ → 🔄 | Started full `backend/` pytest + root checks + independent gate review |
| 29 Dec 2026 | LLD §8.1/§8.2 | doc defect | LLD §8.2 case 1 and §8.1 single-inversion prediction are stale vs HLD §4.2 (authoritative): field + any money field is **422**, not 201. Recorded in `evidence/T2.md` / `evidence/T3.2.md`; design docs not edited in place |
| 29 Dec 2026 | T4.1–T4.6 | ⬜ → ✅ | Phase-4 Android code verified (authored in `803c519`), stale `CommercialFormsTest` rewritten, 3 new commercial test suites added, `ServiceReportContractTest` MIME assertions updated. Tests-first failure recorded (`$TEMP\cqw_android_test_before.txt`). P9 pre-review R1–R12 applied; second-pass FAIL on two R5 findings fixed (ceiling file size, exact actual-bytes message, back/date/picker/`BackHandler` disabled while saving) → re-review PASS. Evidence `evidence/T4.1…T4.6.md` |
| 29 Dec 2026 | T4.7 | ⬜ → ✅ | Full `gradlew test --offline` exit 0 (`$TEMP\cqw_android_gate_final.txt`), 122 unit tests 0 failures across 20 suites; non-blocking deviations recorded in `evidence/T4.7.md` |
| 29 Dec 2026 | T5.1 | ⬜ → ✅ | `domain/types.ts`: `QuotationAttachment`, `description`/`attachments`, nullable money on Quotation/QuotationLine/CommercialRegisterItem (+Summary aggregates per Phase-1 contract). Typecheck transitional failures map 1:1 to T5.6 sites. Evidence `evidence/T5.1.md` |
| — | — | — | *(next update appended here)* |
