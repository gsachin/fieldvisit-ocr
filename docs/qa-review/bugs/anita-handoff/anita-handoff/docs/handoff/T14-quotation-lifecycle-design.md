# T14 — Quotation lifecycle and web preparation (WEB-03): design note

**Status:** **APPROVED 2026-12-28** — signed by the operator ("next approved and signed").
The recommended option in every §15 question is adopted as the implementation decision:
**Q1 = A** (seed default `accounts` rule; unconfigured submit refused) · **Q2 = rewrite**
existing quotation-scope rules to `accounts` · **Q3 = keep `issue` name** as
submit-for-approval · **Q4 = reuse `require_inventory`** · **Q5 = yes** (rule admin →
`system_admin`) · **Q6 = yes** (release/reverse gate → `inventory_user`+`system_admin`) ·
**Q7 = yes** (mandatory reject remarks) · **§8/§6/§4 recommendations accepted** (D6/D7
ratified as recorded).
**Date:** 2026-12-28 · **Branch:** `fix/t14` (cut from `manual-qa-fix` @ `0e1742e`)
**Task:** `anita-bugfix.md` — "### T14. Quotation lifecycle and web preparation (WEB-03)"
**Decisions consumed:** D1, D3, D4, D6, D7 (recorded 2026-12-28 in `blocked-decisions-brief.md`
and the Decisions table of `anita-bugfix.md`).
**Approver(s):** product owner (lifecycle, roles) · finance (totals/tax treatment) ·
inventory (verification step).

---

## 1. What this note must settle

The work order requires six things to be stated and approved before implementation:

1. **State transitions** — the full quotation state machine, including the two new states.
2. **Roles** — who may perform each transition, including the **new `accounts` role** (D7).
3. **Approval-rule behaviour** — how `approval_rules`/delegations apply to quotations once
   Accounts approval is mandatory (no more auto-issue).
4. **Quotations already pending** — what happens to in-flight rows when the code changes.
5. **Revisions and numbering** — how a revised quotation keeps its original number although
   `quotations.number` is unique today (FR-WEB-093/BR-18).
6. **Contingency and totals** — D6: contingency outside the GST base, added after GST.

Out of scope for this note: stock deduction at issue (T15 design note), Service Master (T13,
landed), centre code (T8), PIN/Post Office (T7), PO lifecycle (unchanged except where noted).

---

## 2. Current state (as-built, verified on `0e1742e`)

**Status and row shape** (`backend/app/db/models/commercial.py`)

- `status` is `String(20)`, default `draft`, **no DB check** (`commercial.py:129`); the
  canonical live set is `draft`, `pending_approval`, `issued`, `accepted`, `rejected`,
  `expired` (`_QUOTATION_STATUSES`, `backend/app/api/v1/commercial.py:624-631`). There is
  **no** `void`/`cancel`/`withdraw`/`commercial_approved` path anywhere in code.
- The model docstring ("draft -> issued -> …", `commercial.py:103`) is **stale** — it omits
  `pending_approval`. Doc fix folded into T14.
- `number`: `String(30)`, nullable, **unique** — column `unique=True` (`commercial.py:118`)
  *and* `UniqueConstraint("number", name="uq_quotations_number")` (`commercial.py:110`).
  Allocated only at issue, so drafts have `number = NULL`.
- `version: Integer, default 1` (`commercial.py:145`); `parent_quotation_id` FK →
  `quotations.id`, `ON DELETE SET NULL`, nullable, indexed (`commercial.py:149-154`,
  migration `0046_quotation_parent_link.py`). **The revision link and version increment
  already exist** — only number inheritance does not.
- Totals: `subtotal_paise`, `discount_paise`, `taxable_paise`, `cgst_paise`, `sgst_paise`,
  `igst_paise`, `tax_paise`, `total_paise` — all `Integer NOT NULL DEFAULT 0`
  (`commercial.py:131-138`). **No `contingency` column exists.**
- `rejection_reason` (Text, nullable, `commercial.py:144`) exists and is written on
  `issued → rejected` (`services/commercial.py:1579-1580`), but the request field is
  **optional** (`api_schemas/commercial.py:142-145`).
- Numbering counter: `QuotationNumberCounter`, per-financial-year, row-locked
  (`commercial.py:86-97`); format `QTN-{fy}-{seq:04d}` (`services/commercial.py:765-783`).

**Lifecycle functions** (`backend/app/services/commercial.py`, routes in `api/v1/commercial.py`)

- All commercial routes use `require_actor` + ticket-scope helpers `_ensure_update` /
  `_ensure_view` (`api:113-148`). **There is no role-set dependency on create, update, issue,
  accept, reject, amend or send** — server-side role enforcement today exists only for PO
  approve (`require_ticket_approver`, `api:476`) and releases (`require_ticket_approver`,
  `api:505`). Quotation role gating is currently **dashboard-only** (§12). This is the
  single biggest gap T14 closes.
- **create** → `draft` (`services:646`, audit `quotation.created` `:689-702`); **update**
  draft-only guard `QUOTE_NOT_DRAFT` (`:717-722`), audit `quotation.updated` `:750-759`.
- **`POST /quotations/{id}/issue`** → `issue_quotation` (`services:1380`, route `api:294-325`).
  Pre-checks: not draft (`:1393`), `QUOTE_EXPIRED` (`:1400-1405`), seller GST state
  (`:1408-1413`), GSTIN/POS (`:1416-1443`), `HSN_REQUIRED` (`:1445-1461`), active materials
  (`:1463-1470`), server tax recalculation (`:1481-1503`). Then:
  - **rules matched** → `pending_approval` (`:1520-1543`), audit
    `quotation.approval_requested` (`:1526-1540`);
  - **no rules matched** → **auto-issue** straight to `issued` via
    `_finalize_quotation_issue` (`:1545`).
  Stale pending batches are cancelled first (`:1512-1519`).
- **`_finalize_quotation_issue`** (`services:1199-1216`): allocates `number` (`:1200`), sets
  `status="issued"` (`:1201`) + `issued_at` (`:1202`), emits outbox `quotation.issued`
  (`:1204`), audits `quotation.issued` (`:1205-1216`). Called **only** from
  `decide_approval` when the chain completes (`:1361-1363`).
- **`decide_approval`** (`services:1219`, route `api:960-981`): decision row must be `pending`
  (`:1234`), entity `pending_approval` and in the latest batch (`:1261-1268`), no earlier
  pending step (`:1269-1283`); **self-approval blocked** — creator/engineer cannot approve
  (`:1284-1290`); step role must be in actor roles or an active `ApprovalDelegation`
  (`:1293-1310`); **reason already mandatory on reject** (`:1241-1250`). Reject → entity back
  to `draft`, siblings `cancelled` (`:1334-1360`); all approved → `_finalize_quotation_issue`
  (`:1361-1363`) or PO `approved` (`:1364-1374`). Decision vocabulary is
  `approved|rejected` only — **no "return" step exists**
  (`api_schemas/commercial.py:442`).
- **accept** `issued → accepted` (`services:1617-1622`, route `api:328-349`); **reject**
  `issued → rejected` (`services:1625-1631`, route `api:352-375`), reason optional at schema.
- **amend** (`services:1634-1718`, route `api:378-401`, returns 201): source must be
  `issued|expired` (`:1643`); **one amendment per source row** (`QUOTE_ALREADY_AMENDED`
  `:1649-1659` — per-row, so a revision may itself be amended, giving chains); new row is
  `status="draft"` (`:1686`), `version = source.version + 1` (`:1691`),
  `parent_quotation_id = source.id` (`:1692`), lines deep-copied (`:1700`), totals
  recalculated (`:1695`), **`number` not set — it stays NULL** (`:1681-1694`) and a fresh
  `QTN-…` number is allocated when the revision is issued. Source row is unchanged (link is
  one-way); the register derives "superseded by" from the parent link.
- **Expiry**: lazy `_refresh_expiry` (`services:585-611`) moves **`issued|accepted`** past
  `valid_until` → `expired` (audit `:601-610`); batch `expire_due_quotations` (`:614-636`)
  runs before register reads and at the start of every transition (`:1564`), send, PO
  approve and parts release. Pending states are never auto-expired.
- **send (delivery)** (`services:2678-2745`): requires `issued|accepted` + `pdf_status=ready`
  (`:2694-2705`); email channel is `409 DELIVERY_PROVIDER_PENDING`; **does not change
  status**. PDF is generated only when a quotation actually issues (`api:315-322`).
- **Approval machinery**: `ApprovalRule` (`db/models/control.py:35-52`, `scope` default
  `"ticket"`, `approver_role` any `RoleCode`), `ApprovalDecision`
  (`control.py:55-93` — snapshots `approver_role`, unique entity+rule+batch),
  `ApprovalDelegation` (`control.py:96-121`). Rule admin = `require_approval_admin` =
  **`MASTER_DATA_ROLES`** (`api:865-917`, `deps.py:468-470`); decision endpoint and inbox are
  `require_actor` only, with role eligibility resolved from the step + DB roles
  (`services:3439-3568`; own-document exclusion `:3545-3562`; a pure workload caller sees
  every sequence-ready step — `:3452-3454`). Rule matching: `_matched_rules`
  (`services:952-966`), metrics at issue (`:1505-1511`).
- **Roles**: six codes — `field_visitor`, `reporting_manager`, `master_data_admin`,
  `inventory_user`, `website_admin`, `system_admin` (`db/models/enums.py:12-18`). Seeded at
  **runtime** by `Role.seed_rows()` (`db/models/identity.py:70-79`) via `seed_reference_data`
  (`db/session.py:52-63`, called from `main.py:91` and `cli.py`) — **no migration inserts
  role rows**. Backend role sets and gates live in `api/deps.py:17-84` / `:427-484`
  (`require_approver`, `require_ticket_approver`, `require_inventory`, …). *Note: the
  `require_*_or_service` names in `CLAUDE.md` do not exist in code; every gate chains
  `require_actor`, so a service/workload caller must present an actor identity.*
- **Parts release** (`create_parts_releases`, `services:2197-2379`, route `api:501-519`):
  requires quotation **`accepted`** (`:2215-2220`), approved PO or non-blank
  `exception_reason` (`:2231-2242`), cumulative qty vs line (`:2270-2278`), on-hand check with
  blocked rows persisted (`:2298-2320`). **No verification step exists between Accounts
  approval and issue** — the final approval finalises straight to `issued`.

**Tests that encode today's lifecycle** (their expectations change under §3; listed again in
§14): `test_commercial_slice_c.py:96,168`, `test_approval_inbox.py:117`,
`test_g12_commercial_p1.py:219-342`, `test_commercial_quotations.py:176,595`,
`test_commercial_slice_b.py:75-145` (PDF-at-issue), dashboard
`commercial/quotations/[id]/actions.test.ts`, `commercial/approvals/actions.test.ts`.

---

## 3. Target state machine

Two states are added; every other state keeps its name and stored totals.

```
   draft ──submit──▶ pending_approval ──Accounts approve──▶ commercial_approved
     ▲                    │                                        │
     │                    └──Accounts reject (reason)──────────────┤
     │                                                            │
     │                              inventory verify (inventory_user)
     │                                                            ▼
     │                                              inventory_verified
     │                                                            │
     │                        send-for-acceptance (allocates number, PDF, outbox)
     │                                                            ▼
     └──────────────────────────────────────────────────────── issued
                                        │
                     accept (whole quote, first decision wins) ─▶ accepted ──(valid_until)──▶ expired
                     reject (mandatory remarks)                 ─▶ rejected
                     amend (issued|expired) ─▶ new draft row, version+1, same number
                     (issued|accepted past valid_until) ─▶ expired   [existing lazy expiry]
```

| # | From | To | Trigger | Who (§4) |
|---|---|---|---|---|
| 1 | `draft` | `pending_approval` | submit for approval (`POST …/issue`) | preparer: `reporting_manager`, `system_admin` |
| 2 | `pending_approval` | `commercial_approved` | Accounts approve (approval decision) | `accounts` or active delegate for `accounts` |
| 3 | `pending_approval` | `draft` | Accounts reject, mandatory reason (already enforced `services:1241-1250`) | `accounts` or delegate |
| 4 | `commercial_approved` | `inventory_verified` | stock verification passed | `inventory_user` (see §6 gate note) |
| 5 | `commercial_approved` | `draft` | verification returned, mandatory reason (new) | `inventory_user` |
| 6 | `inventory_verified` | `issued` | **send-for-acceptance**: allocates number, `issued_at`, PDF, outbox `quotation.issued` | preparer: `reporting_manager`, `system_admin` |
| 7 | `issued` | `accepted` | customer accepts — whole quotation, first decision wins | ticket visitor / assigned manager / `system_admin` (existing `_ensure_update` scope) |
| 8 | `issued` | `rejected` | customer rejects, **mandatory remarks** (new) | same scope as 7 |
| 9 | `issued`/`accepted` | `expired` | existing lazy expiry, unchanged | system |
| 10 | `issued`/`expired` | new `draft` row | amend: `version+1`, `parent_quotation_id`, **inherits number** (§10) | existing scope |

**Behavioural changes vs today**

1. **No auto-issue.** The `no rules matched → issued` branch (`services:1545`) is removed.
   Commercial approval is mandatory for every quotation (§5).
2. **Issue is a two-gate act.** `POST …/issue` becomes strictly "submit for approval"
   (it already does this whenever rules match); formal issuance is the new
   `send-for-acceptance` from `inventory_verified`, which runs the existing
   `_finalize_quotation_issue` path (number, `issued_at`, PDF, outbox) — moved, not
   rewritten (BR-15, FR-WEB-069).
3. **Rejection returns to `draft`** (unchanged from today's reject behaviour `:1346`) with
   the mandatory reason recorded; resubmission creates a fresh batch (existing behaviour
   `:1512-1519`). No partial carry-over of a failed chain.
4. **Submit-time validations stay where they are**: the GST/HSN/POS/active-material checks
   remain on submit (Accounts must review a commercially valid document). `send-for-acceptance`
   re-checks only state, `valid_until` (`QUOTE_EXPIRED`) and number availability.

---

## 4. Roles and gates (D7)

**New role:** `accounts` — "Accounts user".

**Where it is added** (all touchpoints verified): `RoleCode` enum (`enums.py:12-18`);
`Role.seed_rows()` (`identity.py:70-79`) — runtime seeding covers existing databases at next
startup, **no migration needed for the row itself**; OpenAPI role note (`main.py:198-205`);
dashboard `ROLE_LABELS` (`domain/access.ts:78-85`), `AUTHENTICATED_ROLES` (`:49-56`),
`ROLE_HOME` (`:344-351`), `ROLE_HOME_PRIORITY` (`:355-362`), `NAV_LINKS` (`:124-257`),
`ROUTE_ACCESS` (`:262-287`); guard-contract test
(`infrastructure/dashboard-guards.test.ts:87-131`). Approval-rule validation is enum-driven
(`services:861-866`), so `accounts` is automatically usable as `approver_role`.

**No existing user's roles change automatically** — a person assigns `accounts` to the right
users after deploy (admin users screen already supports role assignment, T7).

### Per-transition gates

| Transition / action | Backend gate today | Backend gate after T14 |
|---|---|---|
| create / edit draft | `_ensure_update` scope only | unchanged scope; payload rules: `field_visitor` may set only `material_id`/`service_id` + `quantity` (+description) and **never** contingency (D1, server-enforced, T13 pattern); contingency accepted only from web preparer roles |
| submit for approval (row 1) | **none** (scope only) | **new role gate:** `reporting_manager`, `system_admin` |
| Accounts decision (rows 2–3) | step `approver_role` + delegation, self-approval block | unchanged mechanics; quotation-scope rules now target `accounts` (§5) |
| inventory verify (rows 4–5) | n/a (does not exist) | **new gate:** reuse `require_inventory` (`deps.py:447-449`) — see note below |
| send-for-acceptance (row 6) | n/a | **new role gate:** `reporting_manager`, `system_admin` + `_ensure_update` |
| accept / reject (rows 7–8) | `_ensure_update` scope only; reason optional | scope unchanged; **reject reason mandatory** (`min_length` on `QuotationStatusRequest.reason`) |
| amend (row 10) | scope only | unchanged |
| parts release / reverse | `require_ticket_approver` (`api:505,1043`) | **flagged for decision** — D7 says `inventory_user` releases; see §15 Q6 |
| approval-rule admin | `require_approval_admin` = `MASTER_DATA_ROLES` | **flagged for decision** — D7 says `system_admin` administers rules; see §15 Q5 |
| finance export read | `require_finance_reader` = `APPROVER_ROLES` (`deps.py:471-473`) | extend to include `accounts` (finance handoff) |

**Verify-stock gate note:** `require_inventory` = `inventory_user`, `master_data_admin`,
`system_admin`. Reusing it is the smallest change and matches today's inventory authority,
but `master_data_admin` inclusion is a slight deviation from D7's "master data stays master
data" reading. Alternative: a dedicated `STOCK_VERIFY_ROLES = [inventory_user, system_admin]`.
**Recommendation: reuse `require_inventory`** (one set, no new dependency); the approver may
choose the tighter set (§15 Q4).

**Separation of duties (server-side, never by hiding buttons):**

- The preparer cannot approve their own quotation (existing block, `services:1284-1290`).
- `master_data_admin` loses implicit commercial authority: today it can open `/commercial*`
  (`APPROVER_ROLES`) and approve rules (`require_approval_admin`) while quotation actions
  require `TICKET_APPROVER_ROLES`. Per D7 its commercial access is removed (§15 Q5 covers
  rule admin explicitly); read access, where genuinely needed, is granted by an explicit
  constant, not inheritance.
- `system_admin` does **not** inherit commercial approval; it administers and may act only
  through explicit role assignment or a rule that targets it.
- The current **dashboard-only** gating of quotation mutations is closed: every new/changed
  transition above gets a backend role gate with a refused-user test (handoff rule:
  "Enforce permissions on the server").

---

## 5. Approval-rule behaviour

- For `scope="quotation"`, rule create/update validation is tightened from "any `RoleCode`"
  (`services:861-866`) to **`accounts` only**. Ticket/PO rules untouched.
- **No rule match ⇒ no auto-issue.** The auto-issue branch (`services:1545`) is deleted and
  replaced by one of:
  - **Option A (recommended):** an idempotent migration seeds a default active
    `scope="quotation"` rule targeting `accounts` (no threshold ⇒ always matches,
    `services:952-966`), so every quotation has a chain. If a quotation still matches no
    rule at submit (rules deactivated/deleted), refuse with a configuration error — never
    issue silently.
  - **Option B:** approval is mandatory in code regardless of rules (hardcoded accounts
    gate); rules remain for future multi-step/threshold extensions only.
  — **Approver picks A or B (§15 Q1).**
- **Existing quotation-scope rules** (today they may target `reporting_manager` etc.):
  **Option A′ (recommended):** the same migration rewrites active `scope="quotation"` rules'
  `approver_role` to `accounts` and reports the count — rules are configuration, not user
  data, and leaving them would let a non-Accounts role approve a quotation after D7.
  Alternative: leave them (separation of duties stays violated for pre-existing rules).
  — **Approver picks (§15 Q2).**
- Delegations, sequence, self-approval block, mandatory reject reason and inbox
  eligibility keep working unchanged; only the target role and the post-approval
  destination change. In-flight decision rows keep their snapshotted `approver_role`
  (`control.py:55-93`) and complete under the old role — but land in `commercial_approved`
  (§9).

---

## 6. Inventory verification (D3)

- New endpoint **`POST /v1/quotations/{id}/verify-stock`**, gated `require_inventory` (§4),
  deliberately **not** a generic approval-chain step: it is a stock check, not a commercial
  approval (per the brief's preference for an explicit gate).
- **Point-in-time only:** reads current availability for each material line using the
  existing on-hand logic (`_on_hand_for_release`, `services:2138-2169`), records per line
  requested / available / shortage plus the decision. **No reservation, no hold, no ledger
  row, no deduction** (BR-14). A test asserts no `inventory_holds`/`inventory_transactions`
  row is created.
- **Return requires a mandatory reason** and moves the quotation to `draft` (row 5).
- Service-only quotations: verification records "no material lines — no shortage" and passes
  (BR-15 is unconditional, so they still traverse the state).
- Outcome audited (`quotation.stock_verified` with the per-line snapshot) and shown on the
  quotation detail page; visible in the register filter (§11).

---

## 7. Acceptance and rejection (D4)

- One decision per issued revision, **whole quotation**; partial acceptance impossible
  (BR-16/17). "First decision wins": a later duplicate against an already decided revision is
  refused `409` (already implied by the `issued`-only guards at `services:1619,1627`).
- **Reject remarks become mandatory server-side** (`min_length=1` on
  `QuotationStatusRequest.reason`, `api_schemas/commercial.py:142-145`) — today only the
  dashboard enforces it (`actions.ts:153-168`). This is an intentional behaviour change
  flagged for approval (§15 Q7). Android already sends a reason when rejecting.
- `accepted` is locked against edits/decisions (amend is the only path forward) but remains
  subject to lazy expiry (`issued|accepted → expired`, `services:585-611`) — unchanged.
- Actor is whoever actually decided; UI labels must read **"Field visitor recorded customer
  acceptance"** until authenticated Centre Owner access exists — never imply an
  authenticated Centre Owner decision that did not happen. When Centre Owner auth lands, the
  same rules apply (first valid decision wins).

---

## 8. Contingency and totals (D6)

- New column **`quotations.contingency_paise INTEGER NOT NULL DEFAULT 0`** (additive
  migration; no new table, so no table-ownership change).
- **Outside the GST base:** GST continues to be computed only from material/service lines by
  the existing integer-paise calculator. **Grand Total = taxable + GST + contingency.**
- Shown as its own summary line on detail, PDF and register; never folded into
  `taxable_paise` or any tax computation; no HSN/SAC or rate invented (handoff rule).
- Editable by web preparer roles only (`reporting_manager`, `system_admin`); rejected/ignored
  in any `field_visitor` payload (§4).
- Serializer/PDF/register additions are additive fields — Android ignores unknown keys.
- If Finance later requires a contingency tax rate, that is a separate change storing a
  per-revision rate snapshot — explicitly out of scope.

---

## 9. Quotations already in flight

| State at deploy | Treatment |
|---|---|
| `draft` | unchanged; next submit enters the new chain |
| `pending_approval` | **keep status, totals and existing approval rows**; when its current chain completes it lands in **`commercial_approved`** (not `issued`) and then needs inventory verification. Existing decision rows keep their snapshotted `approver_role` and complete under it (§5) |
| `issued` | keep status, number and stored totals; accept/reject/send/PDF/amend behave as before |
| `accepted` / `rejected` | keep status and totals; locked as today |
| `expired` | keep status; amendable as today |

- **No backfill rewrites any status, number or total.** The only behavioural delta applies
  when an in-flight row next transitions.
- Rows approved-but-not-finalised at the cut-over: finalisation runs under new code →
  `commercial_approved` (consistent with row 2; no auto-issue after cut-over).
- **No number is assigned to a draft or pending row**, before or after the change.

---

## 10. Revisions and numbering (FR-WEB-093 / BR-18)

**Problem:** `quotations.number` is unique (`commercial.py:110,118`) and each amend issues a
new row that gets a **fresh** `QTN-…` number at issue; the requirement is that a revised
quotation **keeps the original number with the revision incremented**.

**Proposal** (building on what already exists — `version` and `parent_quotation_id`):

1. **Constraint:** drop the single-column uniqueness (`uq_quotations_number` +
   column `unique=True`) and add **`UniqueConstraint("number", name=…)` →
   `UniqueConstraint("number", "version")`**. Safety: today's unique constraint guarantees
   no duplicate `number` exists; the migration **runs a duplicate check first and aborts
   loudly** if any are found (handoff rule: never silently rewrite data). Implementation
   note: SQLite (test DB) needs batch mode for constraint replacement; verify
   up/down/up + `alembic check`.
2. **Inheritance:** `amend_quotation` copies `parent.number` onto the new row (parent is
   always `issued|expired`, so a number exists). `version = parent.version + 1` and
   `parent_quotation_id` already happen (`services:1691-1692`) — unchanged. The per-source
   "one amendment" rule (`:1649-1659`) is per row, so chains (rev 1 → rev 2 → rev 3) already
   work and all revisions share one number.
3. **Allocation point moves** from `_finalize_quotation_issue` (called by Accounts approval
   today) to **send-for-acceptance** (row 6): a quotation gets its number only when it is
   formally issued. First revision allocates from the existing `QuotationNumberCounter`
   (unchanged format `QTN-{fy}-{seq:04d}`, same row lock); later revisions inherit and never
   touch the counter.
4. **Existing rows keep their current `number` and `version` exactly** — no renumbering, no
   data migration beyond the constraint swap.
5. **Display:** register, detail, PDF and history show `number` plus a revision marker
   (e.g. `QTN-2026-0042 (rev 2)`); history lists every revision of a number.

**Approver note:** this is the only change that relaxes a database constraint. Uniqueness is
*strengthened* for the pair `(number, version)`; the duplicate check makes the migration safe
on any data.

---

## 11. API / contract delta (additive-first; contracts in the same change per spec rule 4)

| Surface | Change |
|---|---|
| `POST /v1/quotations/{id}/issue` | semantics narrowed: **submit for approval only**; auto-issue branch removed; new role gate (§4). Name kept so existing clients keep working; docs renamed to "submit for approval" |
| `POST /v1/quotations/{id}/verify-stock` | **new** — `require_inventory`; per-line snapshot; approve/return |
| `POST /v1/quotations/{id}/send-for-acceptance` | **new** — preparer gate; allocates number, `issued_at`, PDF, outbox |
| `POST /v1/quotations/{id}/reject` | reject `reason` now required (schema tightening; flagged Q7) |
| `QuotationOut` / register filters | add `contingency_paise`, revision fields; status values gain `commercial_approved`, `inventory_verified` (`_QUOTATION_STATUSES`, `api:624-631`) |
| `POST/PATCH /v1/approval-rules` | `scope="quotation"` approver role restricted to `accounts`; admin gate possibly `system_admin` (Q5) |
| Role seed | `accounts` code + label (runtime seed, no migration) |
| OpenAPI / registry / route authorisation matrix / doc counts | updated in the same PR (spec rule 4); frozen-contract process checked — quotation routes are MST/COM service contracts, not frozen RPT |

Android compatibility: the app ignores unknown JSON keys; the two new status labels are
additive; Android's "Issue" action is removed in PR 4 (D1: field users do not submit/issue).

---

## 12. Surfaces

**Dashboard** (all gates server-side in server actions, repeated in `requireRole`):

- **Web preparation (new — the other half of T14):** today the dashboard has **no** create or
  edit action for quotations (`commercial/quotations/[id]/actions.ts` starts at issue/accept/
  PDF/send/PO/release; the register is explicitly read-only). Add `createQuotationAction` and
  `updateQuotationAction` (draft only, lines, contingency) gated `reporting_manager`/
  `system_admin` — this is what makes "web preparation" real instead of Android-only (D1).
- **Quotation detail:** action buttons per §4 — submit, Accounts decision entry point,
  verify/return, send-for-acceptance, accept/reject (reason required), amend; contingency
  field on drafts; revision history section; new-state badges.
- **Register `/commercial`:** status filter gains the two new states; contingency column in
  totals summary.
- **Approvals inbox `/commercial/approvals`:** continues to drive the commercial decision;
  backend already role-filters steps (`services:3530-3544`), so `accounts` sees quotation
  steps and nothing else.
- **Access constants:** new `ACCOUNTS_ROLES = ["accounts"]`; a commercial-union constant
  (`APPROVER_ROLES ∪ accounts`) for `/commercial*` pages, the decide action and finance
  export — **without** widening centre change-request decisions (those keep `APPROVER_ROLES`).
  `master_data_admin` removed from commercial page access per D7. `dashboard-guards.test.ts`
  updated with the new mapping.
- **Nav:** Commercial + Approvals entries for `accounts` (`NAV_LINKS`, `ROUTE_ACCESS`,
  `ROLE_HOME`).

**Android:** status labels for `commercial_approved`/`inventory_verified`; **remove**
issue/submit and commercial-approval actions from field flows (D1); keep accept/reject with
mandatory reject reason (D4); no price/contingency/total inputs (already removed in T13).

---

## 13. Implementation sequence (small PRs off `fix/t14`)

1. **PR 1 — backend lifecycle + contracts (one change, spec rule 4):** migration (drop/add
   number constraint with duplicate check, `contingency_paise`, quotation-rule seed/rewrite),
   `accounts` role seed + backend gates, state machine (submit/verify/send-for-acceptance,
   no auto-issue), mandatory reject reason, in-flight handling; OpenAPI/registry/route matrix/
   doc counts in the same commit.
2. **PR 2 — dashboard:** web preparation (create/edit + contingency), new-state actions,
   revision history, register filter, `accounts` access/nav, guard tests.
3. **PR 3 — Android:** status labels, removed issue/approval actions, mandatory reject
   reason.
4. **PR 4 — doc fixes:** stale model docstring (`commercial.py:103`), runbook/status
   references.
5. **PR 5 — evidence:** `T14-quotation-lifecycle-status.md` with baseline command results
   (handoff protocol), plus this note marked APPROVED with the signature block completed.

---

## 14. Acceptance / test plan

Work order "Done when": **every allowed and refused transition has a test, and existing
quotations keep status and totals.**

**New tests**

- Transition matrix: each row of §3 allowed; every off-diagram move refused — wrong state
  `409`, wrong role `403`, missing reason `422`.
- No auto-issue: no matching rule → submit refused (A) / routed (B); a deactivated-rule
  configuration is reported, never silently issued.
- Role matrix: `field_visitor`, `reporting_manager`, `master_data_admin`, `inventory_user`,
  `accounts`, `system_admin` × each transition, positive and negative; self-approval still
  blocked; delegation path approves for `accounts`.
- Verify-stock: per-line snapshot, shortage display, return-with-reason, service-only pass,
  **and proof that no hold/ledger/reservation row is created**.
- In-flight: seeded `pending_approval`/`issued`/`accepted` rows keep status and totals across
  the migration and behave per §9.
- Numbering: draft has no number; send-for-acceptance allocates once; amend inherits the
  number and increments version; duplicate `(number, version)` impossible; migration aborts
  on synthetic duplicate numbers; counter untouched by revisions.
- Contingency: excluded from tax base; grand-total arithmetic; `field_visitor` payload
  cannot set it.
- Reject reason: empty reason refused server-side.
- Dashboard: server-side gate + refused-user test for every new action; Android unit tests
  for labels/actions.

**Existing tests whose expectations change (deliberate, approved by this note)** — they
encode the old "approval finalises to `issued` / issue allocates the number" behaviour and
must be updated to the new lifecycle, not deleted:

| Test | Old expectation → new |
|---|---|
| `test_commercial_slice_c.py:96` (`…_and_finalize`) | chain completes → `issued` → **`commercial_approved`** |
| `test_approval_inbox.py:117` | decide finalizes to `issued` → **`commercial_approved`** |
| `test_g12_commercial_p1.py:264,303,327` | issue→approve→`issued` → insert verify + send-for-acceptance |
| `test_commercial_quotations.py:176` | issue allocates number → **send-for-acceptance** allocates |
| `test_commercial_quotations.py:595` (amend) | new draft gets fresh number at issue → **inherits parent number** |
| `test_commercial_slice_b.py:75-145` (PDF at issue) | PDF on `issue` → PDF on **send-for-acceptance** |
| dashboard `quotations/[id]/actions.test.ts`, `approvals/actions.test.ts` | issue/decide redirects and payload shapes per new gates |

If any test outside this list starts failing and contradicts the approved note, the agent
stops and reports (handoff rule) rather than weakening it.

---

## 15. Open questions for the approver

1. **Approval rule option A (seed default `accounts` rule + refuse unconfigured submit) vs
   B (hardcoded mandatory gate)?** — recommended **A**.
2. **Existing quotation-scope rules:** rewrite their `approver_role` to `accounts` in the
   migration (recommended) or leave them targeting their current roles?
3. **`issue` endpoint:** keep the name as submit-for-approval (recommended — keeps current
   clients working) or introduce a new path and retire `issue`?
4. **Verify-stock gate:** reuse `require_inventory` (recommended; includes
   `master_data_admin`) or dedicated `[inventory_user, system_admin]`?
5. **Approval-rule admin:** move `require_approval_admin` from `MASTER_DATA_ROLES` to
   `SYSTEM_ADMIN_ROLES` per D7 ("system_admin administers rules")? — recommended **yes**;
   it also removes `master_data_admin`'s commercial write path.
6. **Parts release/reverse gate:** move from `require_ticket_approver` to
   `inventory_user`+`system_admin` per D7 ("inventory_user releases")? — recommended
   **yes**, but it touches an existing tested gate, so it is called out separately.
7. **Mandatory reject remarks on customer rejection** (server-side, may break an old client
   that sends an empty reason)? — recommended **yes** (FR-WEB-084).
8. **D6/D7 ratification:** finance and product/owner sign-off per the decision brief — these
   are recorded answers the owner may still amend before go-live.

---

## 16. Approval checklist

- [x] §3 state machine accepted (two new states, rejection → draft, no auto-issue, expiry
      unchanged)
- [x] §4 role matrix + `accounts` role accepted; `master_data_admin` removed from commercial
      authority; server-side gates added where none exist today
- [x] §5 Q1 (rule option) and Q2 (existing rules) chosen
- [x] §6 verification semantics accepted (point-in-time, no reservation, explicit endpoint)
- [x] §7 mandatory reject remarks accepted (Q7 — behaviour change)
- [x] §8 contingency treatment accepted (finance, D6)
- [x] §9 in-flight handling accepted (nothing backfilled)
- [x] §10 `(number, version)` constraint change + number inheritance accepted
- [x] §11–12 surfaces, contract delta and access-constant changes accepted
- [x] §13 sequence accepted; §14 test list, including the existing-test updates, accepted
- [x] §15 Q3–Q6 chosen

**Approver / date:** Operator (chat approval, "next approved and signed") · 2026-12-28
**Finance (§8):** D6 ratified (no GST on contingency) · 2026-12-28
**Inventory (§6):** D3/D7 ratified (mandatory inventory verification) · 2026-12-28
