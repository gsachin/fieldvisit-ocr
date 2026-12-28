# Blocked-task decision brief — D1 to D8 (T8, T13, T14, T15)

**Date:** 2026-12-28
**Lenses:** TPO (scope/trade-offs) · Solution Architect (feasibility/data model) · Domain (commercial, inventory, centre master, RBAC)
**Inputs checked on this tree (branch `manual-qa-fix` at `b8791e8`, plus T10 working changes):**
`docs/qa-review/bugs/anita-handoff/anita-handoff/docs/handoff/anita-bugfix.md`,
`.../reference/Ticket_process26-Dec-26_docx.md`,
`docs/sdlc/25-mod04-commercial-scope.md`,
`docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md`,
and live code in `backend/app`, `dashboard/`, `android/app`.

**Purpose.** Give every blocked task a complete, analysed decision record so an implementing agent can start without guessing. D9 is already answered (`free text — no PIN directory; manual entry`). Answers for D1–D8 are recorded in the Decisions table of `anita-bugfix.md` from this brief; D6 and D7 include a business/finance preference that should be ratified by the owner/finance before go-live, but are concrete enough to unblock implementation now.

## 1. Unlock map

| Decision | Short answer recorded | Unblocks | Owner to confirm |
|---|---|---|---|
| D1 | Yes — mobile creates a price-free draft (items + quantity only); server prices; web prepares/issues | T13, T14 | Product owner |
| D2 | Yes — service lines carry quantity (default 1) | T13 | Product owner |
| D3 | Yes — mandatory inventory verification after Accounts approval, before issue, no stock reservation | T14 | Product owner / Inventory |
| D4 | Field visitor records the single whole-quotation decision now; authenticated Centre Owner later | T14 | Product owner |
| D5 | Four material requirement types: Placement, New, Damage, Repair | Not T0–T15 (ticketing work) | Product owner |
| D6 | No — contingency is outside GST (no HSN/SAC) and is added after tax; revisit only if Finance supplies a rate/SAC | T14 | Finance |
| D7 | Add `accounts` role; `reporting_manager` prepares; `accounts` approves; `inventory_user` verifies/releases; `field_visitor` drafts/accepts; `system_admin` administers | T14 | Product owner / Security |
| D8 | `AM-<2-digit state code>-<6-digit per-state sequence>`; state from GSTIN then address.state, `00` if unknown; keep existing codes | T8 | Product owner |
| D9 | Free text — no PIN directory; manual entry (recorded 2026-12-28) | T7 part B (not required) | Already answered |

**Task order after this brief:** T8 can start now. T13 can start now (D1, D2 answered); its Service Master UI/API and Android picker do not require the T14 lifecycle to land first. T14 can start with the design note (all its decisions answered), then implement in small PRs. T15 remains **after T14** (no decision ID; it depends on T14's issue/release model and has its own design-note first session).

---

## 2. Decision analysis and recommendations

### D1 — May field users create quotations on mobile?

**Blocks:** T13 (AND-03 service picker on Android), T14.

**Evidence**
- Reference `Ticket_process26-Dec-26_docx.md`: FR-MOB-046 (mobile must not display or calculate material selling prices, GST or quotation totals), FR-MOB-073 (mobile must not generate quotations or calculate material prices, service charges, contingency or GST), BR-10 (mobile shall not calculate commercial quotations), BR-11 (all quotations shall be generated through the Web Application).
- Conflicting bug sheet: AND-03 “New quotation / Field visitor — Services cannot be added”; expected searchable service picker fed by a Service Master; G2 fix: “Android picks service and quantity, and the server prices it”; UI shows Android new quotation with service picker.
- Live code: Android already has `ui/commercial/QuotationFormScreen.kt`, `CommercialViewModel.kt`, and `FieldApi.kt` calls (`POST v1/quotations`, `PATCH v1/quotations/{id}`, `POST .../issue`). The form currently lets the user type description, quantity, rate (₹), discount and GST % for any line (`CommercialForms.kt`). Backend `POST /v1/quotations` (`services/commercial.py:create_quotation`) validates ownership through the ticket (`_ensure_update`) and trusts the client's `rate_paise`, `discount_paise`, `gst_rate_bp`; only totals are server-computed. There is no service price master yet.

**Options**
1. **Keep full mobile authoring (status quo).** Field users enter descriptions, rates, discounts and GST on Android. Pros: no change. Cons: directly contradicts FR-MOB-046/073 and BR-10/11; field users can set commercial prices; no service master; allows issuing from mobile (Android shows Issue/Amend/Accept/Reject actions).
2. **Strict web-only quotations (literal BR-10/11).** Remove “New quotation” from Android; Android only views issued quotations and records acceptance/rejection. Pros: matches literal BRD text and keeps pricing with office staff. Cons: conflicts with AND-03 bug row and spec UI (“Android picks service and quantity, server prices”); ticket capture currently has only one `service_type_id` and no ticket-level multi-service/material request model, so removing mobile creation would leave field users no way to add quotation items without building a new ticket-request model first (scope growth beyond T13/T14).
3. **Mobile draft/request only with server pricing (recommended).** Field users may create/edit draft quotations for their own ticket, selecting materials and services from masters plus quantities only. Android sends `material_id`/`service_id` + `quantity`; the server fills description, HSN/SAC, rate/charge, discount=0 (unless an authorised web role sets it) and GST from the Material/Service Master. Mobile never shows prices, rates, discounts, GST or totals, never accepts contingency, and cannot issue or submit for approval (or can only submit a draft request for web review). Web `reporting_manager` (preparer) reviews/edits, enters contingency, submits for Accounts approval; issue/accept remain role-gated.
4. **Explicit “Quotation request” object separate from quotation.** Mobile submits a request record tied to ticket; web converts to draft quotation. Pros: clearest audit separation from “formal quotation”. Cons: a new table/entity/endpoints beyond the spec's design (`service_catalogue`, `quotation_lines.service_id`); duplicates existing draft quotation state; more work for no product benefit over option 3 where the draft itself is the request.

**Recommendation:** **Option 3.** It satisfies the bug sheet (AND-03) and preserves the intent of FR-MOB-046/073/BR-10 (no mobile price calculation or formal quotation generation) while recording an explicit deviation from the literal BR-11 wording: mobile may create a draft, but the formal quotation is prepared, approved and issued on the web.

**Answer recorded for D1:**
> Yes — mobile draft/request only: materials/services + quantity, server prices; no mobile totals, contingency or issue; web prepares and issues.

**Implementation notes for the agent**
- Scope T13 to the Service Master first: new catalogue table (code, name, SAC/HSN, standard charge paise, GST rate bp, active, timestamps), admin CRUD for `master_data_admin`/`system_admin`, search API `GET /v1/service-catalogue?q=` returning active services (max 20; charge/GST hidden from field-user responses), `service_id` on `quotation_lines`; server resolves rate/SAC/GST from the catalogue for service lines. The existing `service_types` table is ticket-purpose labels (AMC, Breakdown, …) with no commercial fields — do not overload it as the price master unless the schema is deliberately extended and old ticket workflows tested.
- Narrow `POST/PATCH /v1/quotations`: when called by `field_visitor`, accept only `material_id`/`service_id` + `quantity` (and optionally description); reject/ignore client-supplied `rate_paise`, `discount_paise`, `gst_rate_bp`, contingency and HSN/SAC; prove with a test that a field user cannot set a price through the API. Web preparer roles keep price editing where allowed by rules.
- Android: replace free-text service line/rate/GST inputs with service picker + quantity; remove price/GST/total display for field users where the reference forbids it (at minimum do not collect price inputs); remove/hide issue and commercial approval actions on mobile; keep acceptance per D4.
- Update contracts/OpenAPI/route matrix for new endpoints in the same change.

---

### D2 — Do services carry a quantity?

**Blocks:** T13.

**Evidence**
- Reference FR-MOB-051: “The system shall provide a quantity field for service entries e.g. Repair - 2, Replacement - 3 and Service - 1.”
- Reference BR-07: “Services shall not have a quantity field.” TC-009: “No service quantity field shall be available.”
- Live code: `quotation_lines.quantity` is `Numeric(12,3) NOT NULL` with check `quantity > 0` (`backend/app/db/models/commercial.py`); `QuotationLineIn.quantity` is `Decimal(gt=0, le=1_000_000)` for all line kinds; Android `QuotationLineForm` already has a quantity field for service and part lines; `CommercialFormsTest`/backend schemas require it.

**Options**
1. **Yes — services carry quantity (recommended).** Keep the existing data model; default 1; allow positive decimals (e.g., 1, 1.5, 2); line amount = quantity × standard service charge; one charge per service entry (BR-08). Pros: matches FR-MOB-051 examples; no migration; already supported by schema/API/Android; supports multiple units of the same service. Cons: conflicts with BR-07/TC-009; must document the resolution in the contract/requirements.
2. **No — quantity fixed at 1 for services.** Hide/disable quantity for service lines on Android; backend forces `quantity=1` for `kind="service"`; web preparation shows 1. Pros: matches BR-07/TC-009 literally; simpler service semantics. Cons: contradicts FR-MOB-051 examples; requires API special-casing and UI changes; users needing two repairs must add two lines; no migration needed but tests change.
3. **Yes, but integer-only.** As option 1 but restrict service quantity to whole numbers. Pros: matches examples. Cons: arbitrary restriction not in any requirement; schema already supports decimals and materials can be decimal; extra validation without benefit.

**Recommendation:** **Option 1 (Yes).** FR-MOB-051 is the specific mobile-service requirement and matches the current data model; record the conflict with BR-07/TC-009 as resolved in favour of quantity.

**Answer recorded for D2:**
> Yes — quantity is required for service and material lines; default service quantity 1, allow positive values within the existing schema bounds.

**Implementation notes:** T13 service picker must include a quantity input for service lines; server calculates line amount as `round_half_up(quantity × standard service charge)` using existing integer paise rules; HSN/SAC and GST come from the Service Master. Keep `QuotationLineIn.quantity` validation unchanged (`gt=0, le=1_000_000`).

---

### D3 — Add inventory verification after commercial approval?

**Blocks:** T14.

**Evidence**
- Reference: FR-WEB-056 to FR-WEB-068 (Accounts-approved quotation routed to Inventory Administrator; show requested qty, available stock, availability/shortage; approve or reject with mandatory remarks; **no reservation, allocation or deduction**; point-in-time check; status **Inventory Approved**); BR-13 (Accounts approval precedes Inventory verification), BR-14 (no reservation/deduction), BR-15 (formal issuance requires both Accounts and Inventory approvals), BR-21/22 (release requires accepted quote; stock deducted only at physical issue); FR-WEB-069 (formal quotation only after both approvals).
- Spec G2 target lifecycle: `draft` → `pending_approval` → `commercial_approved` → `inventory_verified` → `issued` → `accepted`; design API `POST /v1/quotations/{id}/verify-stock` (new) and dashboard `inventory/issues` (new).
- Live code: quotation status is free `String(20)` (`quotations.status`), no DB constraint; current statuses in use: `draft`, `pending_approval`, `issued`, `accepted`, `rejected`, `expired`; `decide_approval` finalizes a fully approved quotation straight to `issued` via `_finalize_quotation_issue` and assigns the number; no `commercial_approved`/`inventory_verified`; `create_parts_releases` checks `_on_hand_for_release` and persists blocked rows but writes no inventory transaction.

**Options**
1. **Yes — mandatory inventory verification for every quotation after Accounts approval, before issue (recommended).** Add status `commercial_approved`; `POST /v1/quotations/{id}/verify-stock` or equivalent decision by `inventory_user` (or `system_admin` under rules) records availability check for each material line, can return for revision with mandatory reason; on approve → `inventory_verified`; preparer then issues → `issued`. No stock is reserved or deducted. Pros: matches BR-13/14/15, FR-WEB-056–068, TC-016/017 and bug WEB-03 target; explicit auditable point-in-time check. Cons: one more state/step; service-only quotations also pass through (can be a quick confirmation).
2. **No — Accounts approval goes straight to issue; inventory only checks at release.** Pros: fewer states; current code close. Cons: violates BR-13/BR-15/FR-WEB-069 and the bug's expected workflow (“commercial approval, acceptance, material release, stock update”); user may accept a quotation with unavailable parts and discover at release.
3. **Conditional — verify only when the quotation contains part lines; service-only skips.** Pros: avoids a pointless step for service-only quotes. Cons: BR-15 is unconditional; adds branching and a second issuance rule; if chosen the design note must define `inventory_verified` auto-transition and audit entry. Not recommended initially.
4. **Combine verification with stock reservation/hold.** Pros: guarantees availability at issue. Cons: explicitly forbidden by BR-14/FR-WEB-064; holds exist in inventory schema (`holds`) and could be a later optional feature, but cannot be part of this decision.

**Recommendation:** **Option 1 (Yes, mandatory, point-in-time, no reservation).** Inventory verification is a read/check plus decision; issue is allowed only from `inventory_verified`.

**Answer recorded for D3:**
> Yes — mandatory `inventory_user` verification after Accounts approval and before issue; point-in-time availability check for material lines, return requires reason, no stock reservation/deduction.

**Implementation notes for T14 design note**
- Target state machine (suggested, aligned to spec table): `draft` → (`POST /issue` now means “submit for approval”) `pending_approval` → Accounts approve via approval decisions → `commercial_approved` → inventory verification → `inventory_verified` → preparer `POST /v1/quotations/{id}/send-for-acceptance` (allocates number) → `issued` → accept/reject → `accepted`/`rejected`; `expired` unchanged. Rejection at Accounts or Inventory returns to `draft` with mandatory reason (Accounts/Inventory remarks) and requires re-approval from the start on resubmit.
- If no approval rule matches: current code auto-issues. Under the target lifecycle commercial approval is mandatory, so the design note must either seed a default `accounts` rule for scope `quotation` or make approval mandatory regardless of rules; do not preserve auto-issue for quotations without an explicit exception.
- Approval rules: scope `quotation` approval must target the `accounts` role (D7); existing `approval_rules` accepts any `RoleCode` (`_validate_rule_role`) and `decide_approval` enforces role/active delegation, sequence, no creator/engineer self-approval, reject reason mandatory. Inventory verification can use either a dedicated endpoint/status transition with hardcoded `inventory_user` gate or the approvals framework with an `inventory_user` rule; prefer explicit endpoint/role gate because it is a stock check, not a generic approval chain step, unless the design note justifies reuse.
- Out-of-scope at this stage: no reservation/hold creation in `verify-stock`; no ledger rows; availability read should reuse the inventory projection/on-hand logic; for service-only statements record verification with no shortage.

---

### D4 — Who accepts a quotation?

**Blocks:** T14.

**Evidence**
- Reference BR-16: “Centre Owner/Field Visitor User acceptance/rejection shall apply to the complete quotation”; BR-17: partial acceptance not permitted; FR-WEB-079–084: Centre Owner receives link/notification, must authenticate, view full quotation, accept or reject whole quotation, mandatory rejection remarks; FR-WEB-088 history; TC-018.
- Live code: `accept_quotation` / `reject_quotation` in `services/commercial.py` move `issued` → `accepted`/`rejected`; routes gate via `require_actor` + `_ensure_update` (ticket visitor, assigned manager approver, or system admin). Android `QuotationsScreens.kt` shows “Record customer acceptance”, optional reject reason field, and calls accept/reject; no Centre Owner authentication/identity exists: `RoleCode` has six staff roles, `centres` stores `owner_name`/phones only, no centre-owner user linkage or OTP/public-access flow. `QuotationStatusRequest.reason` is optional at schema level though FR-WEB-084 requires mandatory rejection remarks.

**Options**
1. **Field visitor records acceptance/rejection now; authenticated Centre Owner later (recommended).** Field visitor (ticket owner/visitor) records the customer's decision on mobile for the whole issued revision; Centre Owner path is added when authenticated owner access exists (FR-WEB-079/080). Reject requires a non-blank reason server-side. First decision on an issued revision transitions it; accepted quotes are locked. Pros: works with existing auth/role model and Android; matches spec proposal and BR-16 “Centre Owner/Field Visitor User”; unblocks T14. Cons: field visitor is not independent proof of customer acceptance; no Centre Owner login yet (must be tracked as follow-up).
2. **Field visitor only permanently.** Same as option 1 without the Centre Owner follow-up. Pros: simplest. Cons: does not satisfy FR-WEB-079/080/081 role model; customer-facing gap remains.
3. **Centre Owner only.** Build Centre Owner auth (new identity/role/OTP link, centre-user association, session) before T14 acceptance works. Pros: closer to reference ideal. Cons: large cross-cutting auth/identity scope outside T14; blocks release/acceptance until built; no existing Centre Owner role/table.
4. **Either field visitor or Centre Owner, first decision wins.** This is the behavioural rule for option 1 once Centre Owner auth lands: acceptance/rejection is whole-quotation, one valid decision per issued revision; later duplicates refused (conflict/already decided). Pros: consistent with BR-16; no ambiguity. Cons: must ensure Centre Owner link does not let someone override an already rejected/accepted revision.

**Recommendation:** **Option 1 + Option 4 rule now.** Field visitor records the single whole-quotation decision for an issued revision; Centre Owner authenticated path is a later additive capability; reject requires mandatory remarks server-side; no partial acceptance.

**Answer recorded for D4:**
> Field visitor records the single acceptance/rejection for the whole issued quotation now; authenticated Centre Owner later; rejection requires mandatory remarks; partial acceptance not allowed.

**Implementation notes**
- Add server-side validation: reject reason required (non-blank) for `POST /quotations/{id}/reject`; decision must be against the latest issued revision only; accepted/rejected locked (amend creates new revision rather than editing).
- Dashboard/Android labels should distinguish “Field visitor recorded acceptance” until Centre Owner auth exists; history/audit must record actor and timestamp; do not silently claim Centre Owner identity without authentication.
- When Centre Owner access is added later, use the same decision rules and whole-quotation rule; no second acceptance after a decision.

---

### D5 — Which material requirement types?

**Blocks:** ticketing work, not in T0–T15.

**Evidence:** FR-MOB-038 lists **Placement, New, Damage, Repair**; BR-05 lists only Placement, New, Damage; FR-WEB-020 mentions Placement/New/Damage. No ticket material-requirement-type model exists today (ticket has one `service_type_id`; no ticket material/service line tables found).

**Options**
1. **Four: Placement, New, Damage, Repair (recommended).** Covers FR-MOB-038 and the field example (repair without replacement). Pros: complete field capture; matches bug reference. Cons: web FR wording mentions three; web screens must include Repair too.
2. **Three: Placement, New, Damage.** Matches BR-05 and FR-WEB-020 literally, but blocks recording repair-only requirements.
3. **Configurable master list.** Flexible but adds master data/UI complexity and no requirement asks for it.

**Recommendation:** **Option 1 (Four, including Repair).**

**Answer recorded for D5:**
> Four — Placement, New, Damage, Repair.

---

### D6 — Is GST charged on contingency?

**Blocks:** T14.

**Evidence**
- Reference FR-WEB-029 (authorized preparer enters Contingency Amount), FR-WEB-030 (maintained separately from material/service charges), FR-WEB-031 (summary: material total, service charges, contingency, applicable GST, Grand Total), FR-WEB-044 (“contingency amount shall be maintained separately, and its GST treatment shall follow the configured accounting and tax rules”).
- Live code: `company_tax_profile` stores legal name, GSTIN, state code, address only (T3); there is no accounting/tax-rules table or contingency rate/SAC. GST is computed per quotation line from `quantity`, `rate_paise`, `discount_paise`, `gst_rate_bp`, keyed by line `hsn_sac`; `issue_quotation` requires HSN/SAC on every taxable line and splits CGST/SGST vs IGST by seller vs place-of-supply state (`backend/app/finance/gst.py`). `quotations` currently has no contingency column; design table proposes `quotations.contingency_paise INTEGER DEFAULT 0`.
- Rule from the handoff prompt: never invent GST rates, SAC codes, or tax policy data.

**Options**
1. **No — contingency is outside the GST base for now (recommended).** Keep contingency separate; GST is calculated on material/service lines only (existing calculator); Grand Total = taxable + GST + contingency. Since contingency has no HSN/SAC classification or configured tax rate, this avoids inventing a rate/SAC. Finance can revise later by configuring a rate/SAC. Cons: if Finance treats contingency as part of taxable consideration, quotation GST presentation underestimates; but this system stops at quotation/PO/release (no tax invoice, MOD-04 scope), and the rule is explicit and testable.
2. **Yes — add a configurable contingency GST rate** on the company tax profile (e.g. `contingency_gst_rate_bp`, default 0; server computes GST on contingency using the same POS split). Pros: satisfies FR-WEB-044 “configured rules” and lets Finance switch on a rate without code change. Cons: needs migration/API/admin form/test updates beyond the minimal T14 design; still needs Finance to supply a rate and SAC before charging is meaningful; more moving parts (historical snapshots of rate).
3. **Yes — use a derived rate (e.g., highest or proportional line GST rate).** Pros: no new master field. Cons: no rule basis; mixed-rate quotes ambiguous; risks over/under-taxing; effectively invents a tax allocation policy.
4. **Yes — allocate contingency into each line proportionally and tax at each line's rate.** Pros: most theoretically consistent with consideration allocation. Cons: complex rounding and reporting; changes line totals/meaning; overkill for a quotation that is not an invoice; hard to audit.

**Recommendation:** **Option 1** — do not charge GST on contingency in this change; keep it separate and add after tax to the Grand Total. Document this as the initial configured rule (0%); revisit with Finance if they require a positive contingency tax rate/SAC.

**Answer recorded for D6:**
> No — contingency is outside the GST base (no HSN/SAC or rate); show it separately and add after GST to the Grand Total. Revisit with Finance if a contingency rate/SAC is configured later.

**Implementation notes for T14:** add `contingency_paise INTEGER DEFAULT 0` to `quotations` (design table migration); accept only for web preparer roles (field visitors cannot send it); include in quotation serializer/PDF/register totals as a separate line; never include in `taxable_paise`/tax calculation. If Finance later chooses option 2, add the rate as a stored snapshot per quotation revision and recompute immutably.

---

### D7 — Who prepares quotations and who is Accounts?

**Blocks:** T14.

**Evidence**
- Reference role table §8: Reporting Manager — “Prepare quotations, enter contingency, review pricing and submit for approval”; Accounts User — “Review commercial details and approve or reject quotations”; Inventory Administrator — verify stock, process physical release, update inventory; Centre Owner / Field Service User — accept/reject quotation; System Administrator — users, roles, masters, workflows/config.
- Live code: `RoleCode` has only six roles: `field_visitor`, `reporting_manager`, `master_data_admin`, `inventory_user`, `website_admin`, `system_admin` (`backend/app/db/models/enums.py`); role seed labels in `identity.py`; no `accounts`/finance role anywhere.
- Current gate inconsistencies: dashboard `/commercial*` and `/commercial/quotations/[id]` pages require `APPROVER_ROLES` (`reporting_manager`, `master_data_admin`, `system_admin`), while quotation detail server actions use `TICKET_APPROVER_ROLES` (`reporting_manager`, `system_admin`); backend quotation mutations use `_ensure_update` (ticket visitor/assigned reporting manager/system admin) and approval decisions check the rule's `approver_role` + delegation, with self-approval blocked; `/commercial/finance-export` uses `APPROVER_ROLES`; `master_data_admin` can open pages it cannot mutate.
- Existing docs: `docs/sdlc/25-mod04-commercial-scope.md` open decision #4 “New commercial/finance role(s) vs reusing reporting_manager/system_admin”; addendum `DEC-01` recommends Option A: add finance role (and commercial sales role) to `RoleCode` with own gates, least privilege `MP-05`; spec design migration 0050 includes “role `accounts`”.

**Options**
1. **Add one new role `accounts` (recommended).** `accounts` (Accounts user) approves/rejects quotations (and receives commercial approval inbox/finance handoff as appropriate); `reporting_manager` prepares quotations on web, enters contingency and submits; `field_visitor` creates server-priced draft items on mobile (D1) and records acceptance (D4); `inventory_user` verifies stock (D3) and releases material; `master_data_admin` maintains master/service catalogue only; `system_admin` administers users/rules/config (admin override only via explicit role assignment/rule, not silent `auth.kind == service` bypass). Pros: matches reference role table and spec migration, resolves current page/action gate mismatch, least privilege; one enum/seed/migration change. Cons: role addition touches enum/seed/dashboard access constants/nav/tests; must backfill role seeds and admin UI role picker.
2. **Add two roles: `accounts` + commercial preparer/sales role.** Dedicated commercial team prepares quotations; reporting_manager only reviews tickets/approves tickets. Pros: strongest separation. Cons: reference role table explicitly assigns quotation preparation to Reporting Manager; extra role/model/seed/nav work not requested; more migration/reporting churn.
3. **Reuse existing roles without adding a role** (e.g., reporting_manager approves; master_data_admin or inventory_user as accounts). Pros: no enum migration. Cons: violates separation of duties (preparer cannot approve own quote; same role pool), contradicts DEC-01 recommendation and reference Accounts User; does not model distinct finance/Accounts user; likely fails T14 acceptance roles.
4. **Add accountant as a permission flag on existing users rather than RoleCode.** Pros: avoids role enum. Cons: diverges from every existing RBAC pattern (RoleCode/JWT roles/role seed/requireRole), harder UI/contract; not recommended.

**Recommendation:** **Option 1.** Add `RoleCode.ACCOUNTS = "accounts"` with label “Accounts user” (seed row), dashboard `accounts` role label/home/navigation; quotation approval rules for scope `quotation` must target `accounts`; only `accounts` holders or active delegates for `accounts` decide; `reporting_manager` prepares/submits; `inventory_user` verifies/releases; `field_visitor` drafts/accepts; `system_admin` administers, and does not inherit commercial approval unless explicitly assigned the role or a rule targets `system_admin`.

**Answer recorded for D7:**
> Add role `accounts` (Accounts user) for commercial approval of quotations; `reporting_manager` prepares/submits on web; `field_visitor` creates server-priced drafts and records acceptance; `inventory_user` verifies stock and releases; `system_admin` administers; `master_data_admin` stays master data only.

**Implementation notes for T14 design note**
- List exact gates per transition: create/edit draft (field visitor own ticket / reporting_manager / system_admin? per D1 web preparer), submit for approval (preparer), Accounts approve/reject (accounts or active delegation; no creator/engineer self-approval; reject reason mandatory), inventory verify (inventory_user; reject reason mandatory), issue/send-for-acceptance (preparer/authorized web role), accept/reject (field visitor or later Centre Owner; whole quote), release (inventory_user after accepted + approved PO/exception), finance export (accounts / system_admin as appropriate).
- Migration: add role seed row idempotently; add `accounts` to dashboard access constants only where needed (`APPROVER_ROLES` replacement for commercial or a new `COMMERCIAL_APPROVER_ROLES = ["accounts"]`; keep registries/tests aligned); update admin users role picker/validation (`RoleCode`), auth login claims include DB roles, seed/dev account docs if a dev `accounts` account is needed; update tests that enumerate roles.
- Resolve `master_data_admin` read/mutation mismatch explicitly; no UI-only enforcement — backend routes must enforce the new role gates.
- Approval-rule behaviour: existing `approval_rules` accepts any `RoleCode`; tighten validation for `scope="quotation"` to the approved role(s) (`accounts`), keep ticket/PO legacy rules unchanged; existing pending quotation approval rows snapshot their old `approver_role`; decide migration rule for in-flight quotes in design note (recommended: let existing pending chains complete, then route into `commercial_approved` → inventory verification rather than auto-issue; new submissions use the new chain).

---

### D8 — Centre Code format?

**Blocks:** T8.

**Evidence**
- Spec G4/design: generate `centre_code` at approval when blank as `AM-<GST state code>-<6-digit sequence>` (format to confirm); never change existing code; backfill existing centres; migration example 0052 `centre_code_counters(state_code PK, last_sequence)`; unique index on `lower(centre_code)` after a duplicate check.
- Live code: `Centre.centre_code` is `String(60)`, unique nullable (`db/models/master.py`); approval `decide` for CREATE copies `_normalized_centre_code(centre_data.get("centre_code"))` and rejects duplicates case-insensitively (`_assert_centre_code_available`); if blank, code stays NULL. Demo seeds use `CTR-DEMO-001..003`; OCR extraction may supply a printed code; existing tests use `SHREE-01`, `ADC-1`, etc.
- State availability: `Centre.gstin` is optional but format-validated (15 chars with state code first two digits, `gstin_state_code`); `Address.state` is optional free text mapped by `state_code_for_name` (handles names and numeric state codes; `VALID_STATE_CODES` = `01`–`38`); centres mandatory fields default `centre_name, phones, address.line1, address.pin, address.district` — **state is not mandatory**; `Centre` has no state_code column.

**Options**
1. **`AM-<2-digit GST state code>-<6-digit per-state sequence>` with `00` fallback (recommended).** Resolve state: valid `centre.gstin[:2]` → `state_code_for_name(address.state)` → `"00"` (state not recorded). Format example `AM-27-000123`; counter row per state code in `centre_code_counters`, locked in the same transaction as approval (`SELECT … FOR UPDATE` like `QuotationNumberCounter` in `commercial.py`). Existing non-blank codes are kept exactly (including OCR/legacy formats). Backfill assigns codes to blanks using the same resolver; `00` rows are flagged for later state cleanup; never regenerate existing codes. Pros: matches spec proposal, readable, per-state sequences, no approval dead-end when state missing (state optional today), backfill can complete for all blanks without inventing a real state. Cons: `00` is not a GST state code (must be documented as “state not recorded”, not a tax code); state cleanup later cannot change the code (accepted rule: never change existing code).
2. **Same format, but block approval when state cannot be resolved.** Require valid GSTIN or mapped state at approval (and backfill skips/reports unresolvable rows needing manual state). Pros: no synthetic `00`; codes always real GST state codes. Cons: changes mandatory approval rules; existing centres without state cannot be backfilled automatically; T8 "backfill blanks" may remain incomplete until data cleanup; blocks approvals for otherwise valid centres.
3. **Global sequence without state (`AM-000001` or `AMC-000001`).** One counter, simpler, no state dependency; but loses state prefix promised by G4/spec and makes regional allocation less readable; requires changing proposal/UI expectations.
4. **Include district/type/year (e.g., `AM-27-PUN-0001`, `AMC-27-2026-0001`).** More descriptive but needs district normalisation/master (district free text), longer codes, no requirement; not recommended.
5. **Random suffix (`AM-27-A1B2C3`).** No counter contention but not sequential; spec asks 6-digit sequence; support/audit readability worse.

**Recommendation:** **Option 1.** `AM-<state>-<6 digits>` with per-state counter locked in the approval transaction; state resolver `gstin → address.state → "00"`; keep existing codes; backfill blanks idempotently; report/fail on existing case-insensitive duplicates before adding the unique index.

**Answer recorded for D8:**
> `AM-<2-digit GST state code>-<6-digit per-state sequence>` (e.g. `AM-27-000123`); state from valid centre GSTIN first two digits, else `address.state` mapped by `state_code_for_name`, else `00` (state not recorded); generate only when blank; keep existing codes; backfill blanks; case-insensitive unique index after duplicate report.

**Implementation notes for T8**
- Table `centre_code_counters(state_code PK varchar(2), last_sequence integer not null default 0)`; allocate inside `services/centres.py:decide` transaction when approving a new centre and `centre_code` blank; lock/update counter with row lock or atomic upsert; if existing generated codes match the pattern, seed/advance counter above the max used sequence for that state to avoid collisions; never touch non-blank codes; code remains string `AM-XX-000001` zero-padded 6 digits.
- Backfill blanks for existing centres (including rows with NULL or blank string) using same state resolver; migration/report output should state count filled and rows with `00`; running twice produces no duplicate changes (idempotent); tests cover two concurrent approvals (unique codes), existing code kept, backfill twice.
- Duplicate report before unique index: query `lower(centre_code)` groups having count > 1; print ids/codes; if duplicates exist, do not silently drop/overwrite — stop with a clear message for operator cleanup (or report and skip index creation until fixed) per work order; on clean data create unique index on `lower(centre_code)` (and keep existing column unique constraint).
- New-centre UI/Android: approved/queue review screens should show Centre Code as “Generated on approval” when blank (G4 UI note); ensure proposal detail shows generated code after approval; update contracts/OpenAPI only if API schemas change (they already expose `centre_code`).

---

## 3. Non-decision blockers / task notes

- **T14 existing quotations:** design note must state what happens to quotations already in `pending_approval`: recommended keep their existing status/totals and approval rows; on completion route to `commercial_approved` (then inventory verification) rather than `_finalize_quotation_issue` auto-issue; existing `issued`/`accepted`/`rejected`/`expired` keep status and stored totals.
- **T14 revision numbers:** today `quotations.number` has a unique constraint and each `amend_quotation` issues a new row with a new number; FR-WEB-093/BR-18 require revised quotations to keep the original number with revision incremented. Design note should propose replacing unique `number` with unique `(number, version)` (and parent link) while keeping already-issued numbers unchanged; existing historical rows must keep their current number/version; no number assigned to drafts pending approval.
- **T15 stock deduction:** no decision ID blocks T15; it follows T14. Current facts: `create_parts_releases` checks cumulative released qty and `_on_hand_for_release` (sums approved ledger, subtracting used/damaged/replaced) but writes `PartsRelease` rows only, no inventory transaction; `inventory_transactions.parts_release_id` already exists and used/replaced movements are summed against a release. The design note must list every stock/consumption calculation and prove issue/use/return/reversal never double-count (the trap: posting an ordinary `used` movement at issue counts against the release and can block the engineer's later usage entry). No option selection is required from this brief beyond keeping D3's “no reservation/deduction at verification; deduct once at physical issue”.
- **T13 service catalogue:** no decision remains after D1/D2; use a dedicated Service Master table (existing `service_types` is ticket-purpose labels without price/SAC/GST); server pricing/authorisation and hidden field-user prices are acceptance tests.

## 4. Copy-paste answers for the Decisions table

| ID | Answer |
|---|---|
| D1 | Yes — mobile draft/request only: materials/services + quantity, server prices; no mobile totals, contingency or issue; web prepares and issues |
| D2 | Yes — quantity is required for service and material lines; default service quantity 1, allow positive values within existing bounds |
| D3 | Yes — mandatory `inventory_user` verification after Accounts approval and before issue; point-in-time availability check for material lines, return requires reason, no stock reservation/deduction |
| D4 | Field visitor records the single acceptance/rejection for the whole issued quotation now; authenticated Centre Owner later; rejection requires mandatory remarks; partial acceptance not allowed |
| D5 | Four — Placement, New, Damage, Repair |
| D6 | No — contingency is outside the GST base (no HSN/SAC or rate); show it separately and add after GST to the Grand Total; revisit with Finance if a contingency rate/SAC is configured later |
| D7 | Add role `accounts` (Accounts user) for commercial approval of quotations; `reporting_manager` prepares/submits on web; `field_visitor` creates server-priced drafts and records acceptance; `inventory_user` verifies stock and releases; `system_admin` administers; `master_data_admin` stays master data only |
| D8 | `AM-<2-digit GST state code>-<6-digit per-state sequence>` (e.g. `AM-27-000123`); state from valid centre GSTIN first two digits, else `address.state` mapped by `state_code_for_name`, else `00` (state not recorded); generate only when blank; keep existing codes; backfill blanks; case-insensitive unique index after duplicate report |
| D9 | Free text — no PIN directory; manual entry (recorded 2026-12-28) |
