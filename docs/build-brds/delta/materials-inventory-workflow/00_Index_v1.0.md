# Materials → Inventory Workflow — Per-Issue PO + UX Rectification Index v1.1

**Document:** Materials → Inventory Workflow PO + UX Rectification · **Version:** 1.1 (engineering-ready revision addressing review feedback) · **Date:** 2026-12-20  
**Owner:** Independent Product Owner + UX · **Status:** Engineering sign-off ready — all product decisions resolved in §3  
**Code basis:** verified against repository `HEAD e7bd264` (static review; no application code changed)  
**Master specification (personas, role matrix, journeys, screens, microcopy, UAT, migration):** [`01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md`](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

**Plain-English workflow guide with Mermaid diagrams for MW-01–MW-20:** [`mw-functional-wf.md`](./mw-functional-wf.md) (current code behaviour is distinguished from target requirements).

This folder contains one standalone specification per issue. Each document contains: issue, platform, existing implementation, resolved expected workflow, stories/MVP slice where applicable, missing/deviated items, validation steps, measurable acceptance + task-based usability test, migration/rollout and traceability. Shared cross-cutting content (personas, device/input modes, role matrix, journeys, screen blueprint `S1`–`S12`, error/microcopy standard, consolidated UAT, migration plan) lives once in the master specification; issue files link to the screens and journeys they use instead of repeating them.

**Pack rules**
- Every routine action must be completable from the dashboard UI by an authorised user with no API/CLI/DB workaround. Backend changes exist only to support that UI.
- Each issue lists only the 2–3 UX principles that materially apply; the full `UX-01`–`UX-08` definitions are in the master specification §2.
- Product decisions are closed in §3 (`DEC-01`–`DEC-10`). Issues cite the resolved decision, not an open question.
- Roadmap items are typed `Enhancement`; BRD/LLD expectations are `Missing requirement`; incorrect implemented behaviour is `Defect`.

---

## 1. Severity and type rubric

### Severity

| Severity | Definition | Response expectation |
|---|---|---|
| **Critical** | Authorization/identity bypass affecting multiple routes or roles; cross-role or cross-scope data exposure/mutation; ledger or stock-corruption defect; blocks go-live or security sign-off. | Fix immediately in Wave 0; no workaround accepted. |
| **High** | Core workflow blocked, materially wrong data shown/saved, or financial/stock integrity risk; no safe UI workaround. | Fix in current release wave before go-live/UAT sign-off. |
| **Medium** | Significant gap or guardrail missing, but a manual/complex workaround exists; affects a subset of roles/scenarios; recoverable without data loss. | Schedule in next wave; documented workaround until fixed. |
| **Low** | Cosmetic, performance/optimisation, documentation or deferred enhancement with no integrity impact. | Backlog; schedule opportunistically. |

### Type

| Type | Definition |
|---|---|
| **Defect** | Implemented behaviour is incorrect, misleading, unsafe or inconsistent with the approved BRD/security policy. |
| **Missing requirement** | Expected behaviour in the approved BRD/delta HLD/LLD is not implemented (e.g. minimum-level alerts, opening stock). |
| **Enhancement** | New capability or roadmap item beyond the approved baseline (e.g. bulk import DB-27, notification centre, cycle counts). |

---

## 2. Issue register

| ID | Issue | Type | Severity | Platform | Wave | Depends on | Document |
|---|---|---|---|---|---|---|---|
| **MW-13** | **Service/BFF authorization bypass across all routes (Critical split-out from MW-05/MW-06)** | Defect | **Critical** | Backend deps/read routes + Dashboard BFF | 0 | — | [`MW-13_service_bff_authorization_bypass_v1.0.md`](MW-13_service_bff_authorization_bypass_v1.0.md) |
| MW-05 | Pricing/GST exposure across every material-bearing API endpoint (widened beyond list) | Defect | High | Backend API | 0 | MW-13 | [`MW-05_pricing_leak_materials_list_api_v1.0.md`](MW-05_pricing_leak_materials_list_api_v1.0.md) |
| MW-06 | Role mismatch (`inventory_user` vs Materials), untruthful navigation, canonical route | Defect | High | Dashboard + Backend gates | 0 | MW-13 | [`MW-06_role_mismatch_dead_navigation_v1.0.md`](MW-06_role_mismatch_dead_navigation_v1.0.md) |
| MW-01 | Stock entry workflow: opening stock + adjustments (MVP stories; receipts/transfers/cycle counts split to MW-18/19/20) | Missing requirement | High | Backend API + Dashboard | 1 | DEC-01, DEC-04 | [`MW-01_opening_stock_receipt_adjustment_workflow_v1.0.md`](MW-01_opening_stock_receipt_adjustment_workflow_v1.0.md) |
| MW-03 | New material invisible in stock views — left-join read model only | Defect | High | Backend projection + Dashboard | 1 | — (blocks MW-08) | [`MW-03_zero_stock_visibility_new_material_v1.0.md`](MW-03_zero_stock_visibility_new_material_v1.0.md) |
| MW-04 | Material pricing, chargeability and cost/valuation fields missing from UI | Missing requirement | High | Backend schema + Dashboard | 1 | MW-05, DEC-02 | [`MW-04_sale_price_missing_materials_form_v1.0.md`](MW-04_sale_price_missing_materials_form_v1.0.md) |
| MW-12 | Bulk materials + opening-stock import (DB-27 roadmap, go-live data-load prerequisite when >50 materials) | Enhancement | Medium | Backend import API + Dashboard | 1 (go-live gate) | MW-01, DEC-06 | [`MW-12_bulk_materials_opening_stock_import_v1.0.md`](MW-12_bulk_materials_opening_stock_import_v1.0.md) |
| MW-02 | Commercial-release gate keyed on billable ticket consumption, not price + type | Defect | Medium | Backend service | 2 | MW-01, DEC-04 | [`MW-02_priced_material_release_gate_receipts_v1.0.md`](MW-02_priced_material_release_gate_receipts_v1.0.md) |
| MW-07 | Negative-stock override UX, separation of duties, negative-balance policy, server re-check | Defect | High | Dashboard + Backend | 2 | MW-01, MW-03, DEC-09 | [`MW-07_negative_stock_override_dashboard_v1.0.md`](MW-07_negative_stock_override_dashboard_v1.0.md) |
| MW-17 | Mandatory reject/withdraw reasons for material decisions (split from MW-07) | Defect | Medium | Backend + Dashboard | 2 | DEC-09 | [`MW-17_reject_reasons_v1.0.md`](MW-17_reject_reasons_v1.0.md) |
| MW-18 | Supplier receipts / GRN with distinct `received` movement type | Missing requirement | High | Backend + Dashboard | 2 | MW-01, DEC-04 | [`MW-18_supplier_receipts_grn_v1.0.md`](MW-18_supplier_receipts_grn_v1.0.md) |
| MW-19 | Stock transfers between stores, vans and engineers | Missing requirement | High | Backend + Dashboard | 2 | MW-01, DEC-04 | [`MW-19_stock_transfers_v1.0.md`](MW-19_stock_transfers_v1.0.md) |
| MW-08 | Minimum-level alerts with per-location thresholds | Missing requirement | Medium | Backend + Dashboard | 3 | MW-03, DEC-03 | [`MW-08_minimum_level_alerts_v1.0.md`](MW-08_minimum_level_alerts_v1.0.md) |
| MW-09 | Lifecycle guardrails for unit, serialised, deactivation, default location, inactive decisions | Defect | Medium | Backend + Dashboard | 1 (before go-live import) | DEC-05 | [`MW-09_lifecycle_guardrails_material_edits_v1.0.md`](MW-09_lifecycle_guardrails_material_edits_v1.0.md) |
| MW-10 | Approval notification routing to approvers + server-count pending badge (narrowed scope) | Defect | Medium | Backend notifications + Dashboard | 3 | DEC-08 | [`MW-10_approval_notifications_dashboard_signal_v1.0.md`](MW-10_approval_notifications_dashboard_signal_v1.0.md) |
| MW-11 | Audit read API + material/movement history tab (MVP split of old MW-11) | Missing requirement | Medium | Backend API + Dashboard | 3 | MW-05, DEC-07 | [`MW-11_audit_read_api_history_tab_v1.0.md`](MW-11_audit_read_api_history_tab_v1.0.md) |
| MW-14 | Global `/audit` viewer with filters and safe CSV export (split from old MW-11) | Missing requirement | Medium | Backend + Dashboard | 4 | MW-11, DEC-07 | [`MW-14_global_audit_viewer_v1.0.md`](MW-14_global_audit_viewer_v1.0.md) |
| MW-15 | Projection drift status + admin-only repair (split from old MW-11) | Enhancement | Low | Backend + Dashboard | 4 | MW-11, DEC-07 | [`MW-15_projection_drift_status_v1.0.md`](MW-15_projection_drift_status_v1.0.md) |
| MW-16 | Notification centre/inbox, per-user read state, delivery monitor (split from old MW-10) | Enhancement | Medium | Backend + Dashboard | 4 | MW-10, DEC-08 | [`MW-16_notification_centre_v1.0.md`](MW-16_notification_centre_v1.0.md) |
| MW-20 | Cycle counts / stock counts with variance adjustment | Enhancement | Medium | Backend + Dashboard | 4 (roadmap R1.1/R1.2) | MW-01 | [`MW-20_cycle_counts_v1.0.md`](MW-20_cycle_counts_v1.0.md) |

**Traceability note:** `MW-01` keeps the historical identifier but is now the MVP stock-entry epic (opening stock + adjustments). Supplier receipts/GRN (`MW-18`), transfers (`MW-19`) and cycle counts (`MW-20`) are separate so ledger semantics and reporting stay clean. Old `MW-11` was split into `MW-11` (API + history), `MW-14` (global viewer), `MW-15` (drift status); movement creation lives only in `MW-01`. Old `MW-10` was narrowed to routing + badge and split to `MW-16` (notification centre). Old `MW-07` retain override/SoD/policy and split reject reasons into `MW-17`.

---

## 3. Resolved decision register

All decisions below are **closed** for build. Owners are accountable for any operational/config parameter; due dates are before the dependent wave starts. Parameter changes require PO + owner approval.

| ID | Decision (resolved) | Owner | Approver / consulted | Due | Status |
|---|---|---|---|---|---|
| **DEC-01** | **Posting policy.** Opening stock, supplier receipts and transfer dispatch/receive: direct-post by `inventory_user`/`system_admin` with mandatory reference/reason as specified (opening reason 10–500 chars) + audit; opening allowed only when the material has no approved non-opening ledger movement in that location. Adjustments (increase/decrease, cycle-count variance): always propose → approve by a **different** user holding an `INVENTORY_ROLES` role (`inventory_user`, `master_data_admin`, `system_admin`; four-eyes; submitter cannot approve). Field-origin `used`/`damaged`/`replaced`/`returned`: propose → approve by `INVENTORY_ROLES`. No quantity/value threshold exceptions in MVP. | Product Owner | Inventory Lead, Finance Controller | Before Wave 1 (2026-12-24) | **Decided** |
| **DEC-02** | **Ownership, route and field rights.** Canonical Materials route is `/inventory/materials` (308 redirect from `/admin/materials`). `inventory_user`, `master_data_admin`, `system_admin` access Materials. Commercial fields (`unit_price_minor`, `cost_price_minor`, `chargeable`, `gst_rate_bp`, `hsn_sac`) are editable only by `master_data_admin`/`system_admin`; `inventory_user` sees them read-only (price visible per `PRICE_ROLES`). Stock fields (`name`, `unit`, `category`, part/barcode, `minimum_level`/location thresholds, `serialised`, `default_location_id`, image) are editable by all three roles subject to MW-09 guards. | Product Owner | Operations Head, Master Data Admin Lead | Before Wave 1 (2026-12-24) | **Decided** |
| **DEC-03** | **Minimum-level rule.** Per-location thresholds (`material_location_minimums`) with fallback to `materials.minimum_level`. Evaluate per `(material, location)`: **Out of stock** when `available <= 0`; **Below minimum** when `effective_minimum > 0` and `0 < available < effective_minimum` (strict `<`; equal is OK); **No minimum set** when no effective minimum. Pending incoming does not count as available; pending outgoing already reduces `available`; on-hand held does not count. Reorder quantity = `max(0, effective_minimum - available)` per location. No alert when no threshold. | Product Owner | Inventory Lead | Before Wave 3 (2027-01-07) | **Decided** |
| **DEC-04** | **Movement taxonomy & commercial gate.** Ledger types: `opening`, `received` (supplier/GRN), `returned` (field/van return only), `used`, `damaged`, `replaced`, `adjustment`, and transfer pair `transfer_out` + `transfer_in` exposed in UI as `transfer`. Commercial release gate applies **only** to customer-billable consumption: movement `used` or `replaced`, material `chargeable = true`, and ticket context `billable_to_customer = true`, requiring an approved `PartsRelease` (or legacy release) covering ticket + material. `damaged`, negative `adjustment`, `opening`, `received`, `returned`, `transfer` never require a customer release. A `returned` movement for a priced part references the original `PartsRelease`/issue transaction when one exists; it creates no new charge. | Product Owner | Commercial Lead, Finance Controller, Engineering Lead | Before Wave 2 (2026-12-31) | **Decided** |
| **DEC-05** | **Lifecycle guardrails.** `unit` is immutable once any stock/ledger row exists (`MATERIAL_UNIT_LOCKED`); no admin override; unit conversion/migration is out of scope (create new material). `serialised` can change only when no stock, ledger, holds or pending transactions exist (`MATERIAL_SERIALISED_LOCKED`). Deactivation blocked while on-hand ≠ 0 anywhere, active holds exist, or proposed transactions exist (`MATERIAL_HAS_STOCK`/`HOLDS`/`PENDING_TXNS`); deactivation keeps history and allows reactivation. Default-location change allowed with consequence warning; only fallback rows move; projection recomputed in the same transaction. Legacy `default_stock_location` free-text auto-create is deprecated; require `default_location_id` (`LOCATION_ID_REQUIRED`). Guards run in the same transaction under a material row lock; inactive material cannot be approved (`MATERIAL_INACTIVE`), reject still allowed. | Product Owner | Engineering Lead, Inventory Lead | Before Wave 3 (2027-01-07) | **Decided** |
| **DEC-06** | **Bulk import policy.** All-or-nothing transactional apply (no partial writes). Modes: `create_only` or `upsert` (explicit per upload). Opening-stock import allowed only when the material has no approved non-opening ledger movement and no proposed transactions; otherwise row rejected with `OPENING_STOCK_ALREADY_POSTED` (use adjustment/receipt). Batch idempotency key generated client-side; replay returns same batch result. No automatic undo; reversal via adjustment/transfer with audit; batch report downloadable. Owner: Delivery Manager (business input owner) + Master Data Admin (approver); engineering owner: Backend Lead. Move to Wave 1 go-live gate when >50 materials or >100 opening-stock rows. | Delivery Manager | Product Owner, Master Data Admin, Backend Lead | Before go-live data load (Wave 1, 2026-12-31) | **Decided / owner assigned** |
| **DEC-07** | **Audit scope, masking and retention.** `MW-11` delivers audit read API + material/movement history tab; `MW-14` delivers global `/audit` viewer + CSV export; `MW-15` delivers drift status + repair. Audit price/GST values and before/after diffs are masked using `MW-05` `PRICE_ROLES` rules. Audit log is append-only (no update/delete API), 7-year retention (configurable), cursor pagination (max 200/page). CSV export escapes formula-injection characters (`= + - @` prefixed with `'`), quotes fields, and sets private/no-store/nosniff. Drift repair is `system_admin` only with reason + audit. | Product Owner | Security Lead, Compliance | Before Wave 3 (2027-01-07) | **Decided** |
| **DEC-08** | **Notification routing, badge, SLA.** MVP = routing + server-count pending badge (`GET /v1/inventory/pending-summary`), no notification centre. Recipients: active users with a decision role in `INVENTORY_ROLES`, excluding the submitter; if movement would require negative override, route only to active `OVERRIDE_ROLES` users excluding submitter; if recipient set empty, fallback to active `system_admin` excluding submitter. Dashboard badge is canonical channel; outbox phone optional until T13 push. Reminder after 4 business hours; escalation to `system_admin` after 24 hours; dedupe key `(transaction_id, recipient_user_id, event)`. Per-user read state and inbox are `MW-16`. | Product Owner | Operations Head, Engineering Lead | Before Wave 3 (2027-01-07) | **Decided** |
| **DEC-09** | **Decision governance.** Reject reason mandatory server-side and UI: 10–500 chars (`REJECT_REASON_REQUIRED`); approve note optional max 2000; override reason 10–500 chars. Self-approval forbidden (`SELF_APPROVAL_FORBIDDEN`) for any material decision; submitter may self-reject/withdraw with mandatory reason (recorded as withdrawal comment). Rejections require reason for all movement types. | Product Owner | Compliance, Engineering Lead | Before Wave 2 (2026-12-31) | **Decided** |
| **DEC-10** | **UX, devices and test standard.** Personas and device/input modes in master spec §1. Stores workflows are scanner-first and keyboard-first on tablet/desktop; touch targets ≥44px; Indian digit grouping (`en-IN`, e.g. ₹1,23,456.78) for display; paise stored internally. Subjective words ("seamless", "self-explanatory") are replaced by task-based usability tests in master spec §2.4 (5 participants per persona group, ≥4/5 complete without help, time/click budget, zero critical errors). Stock entry and decisions use idempotency keys + disabled-while-submitting double-submit protection. | Product Owner | UX Lead, Operations Lead | Before Wave 1 (2026-12-24) | **Decided** |

---

## 4. Cross-issue dependency map

| Issue | Depends on | Blocks / why |
|---|---|---|
| MW-13 | — | MW-05, MW-06 and every role/scope fix: service/BFF bypass widens every read/mutation; must land first. |
| MW-05 | MW-13 | MW-04 (pricing UI must not expose price to unauthorised roles), MW-11/MW-14 (audit diffs must mask price). |
| MW-06 | MW-13 | MW-04 (route/role gate for Materials), MW-01 (inventory_user must reach stock-entry screens). |
| MW-01 | DEC-01, DEC-04 | MW-02 (direct stock path replaces ticket workaround), MW-07 (resolution link for negative stock), MW-12 (opening-stock import target), MW-18/19/20. |
| MW-03 | — | MW-08: a material with no stock row cannot be evaluated for low stock; inventory stock list. |
| MW-04 | MW-05, DEC-02 | MW-02: `chargeable` flag consumed by billable gate; quoting/pricing completeness. |
| MW-12 | MW-01, MW-09, DEC-06 | Go-live initial data load (opening stock) — schedule in Wave 1 when >50 materials; owner assigned. |
| MW-02 | MW-01, DEC-04, MW-04 | Correct gate for `used`/`replaced`; receipts/returns/transfers must never be blocked. |
| MW-07 | MW-01, MW-03, DEC-09 | Negative-balance exception handling and resolution path. |
| MW-17 | DEC-09 | Decision audit quality; referenced by MW-07 and MW-10. |
| MW-18 | MW-01, DEC-04 | Supplier/GRN receipts; uses `received` type; independent of customer commercial release. |
| MW-19 | MW-01, DEC-04 | Transfers between locations; uses paired `transfer_out`/`transfer_in`; depends on stock locations and balances. |
| MW-08 | MW-03, DEC-03 | Per-location threshold table + low-stock UI/notification. |
| MW-09 | DEC-05 | Lifecycle guards before opening-stock/import scale; migration runbook. |
| MW-10 | DEC-08 | Pending badge consumed by Inventory/Materials; reminder/escalation outbox. |
| MW-11 | MW-05, DEC-07 | MW-14 global viewer; history tab linked from Materials/Movement detail. |
| MW-14 | MW-11, DEC-07 | Global audit export/viewer; masking and CSV safety. |
| MW-15 | MW-11, DEC-07 | Drift status/repair; admin-only. |
| MW-16 | MW-10, DEC-08 | Notification centre/inbox; outbox monitor; read state. |
| MW-20 | MW-01 | Cycle-count workflow using adjustment propose→approve. |

---

## 5. Implementation waves (recommended order)

| Wave | Goal | Issues |
|---|---|---|
| **0 — Security & truth** | Remove cross-route bypass; mask price everywhere; align roles/nav/route. | MW-13, MW-05, MW-06 |
| **1 — Go-live stock readiness** | Material can be created with complete pricing/cost/chargeability, seen at zero stock, given opening stock or adjusted with audit; lifecycle guards in place before imported/updated data; bulk load ready if data volume needs it. | MW-01 (MVP stories 1–3), MW-03, MW-04, MW-09, MW-12 |
| **2 — Decision control & movement breadth** | Billable-only release gate, overrides with SoD, mandatory reject reasons, supplier receipts/GRN, transfers. | MW-02, MW-07, MW-17, MW-18, MW-19 |
| **3 — Alerts, notifications, history** | Per-location min alerts, approver routing/badge, audit history API/tab. | MW-08, MW-10, MW-11 |
| **4 — Deferred enhancements** | Global audit viewer, drift status/repair, notification centre, cycle counts. | MW-14, MW-15, MW-16, MW-20 |

**Go-live gate:** Wave 0 + Wave 1 must be complete before production data load; if material/opening-stock row count exceeds thresholds in DEC-06, MW-12 must complete before go-live (manual entry is not an acceptable bulk data-load plan).

---

## 6. Related documents

- Master specification: [`01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md`](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)
- Approved BRD v1.0 (unchanged): `docs/build-brds/01_Dashboard_BRD_v1.0.md`
- Live audit: `docs/audit/dashboard-functional-audit.md` (`AUD-01`, `AUD-02`, `AUD-04`, `AUD-07`, `AUD-08`, `AUD-09`, `AUD-10`, `AUD-17`, `AUD-18`)
- PO rectification addendum: `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md`
- Interactive Materials exercises: `docs/audit/materials-menu-workflow-exercises.md`
- Domain skills: `.claude/skills/inventory-materials/SKILL.md`, `.claude/skills/dashboard-nextjs-bff/SKILL.md`, `.claude/skills/tpo-product-delivery/SKILL.md`
