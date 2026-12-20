# MW-02 — Commercial-release gate keyed on billable ticket consumption

**Type:** Defect · **Severity:** Medium · **Platform:** Backend service logic (`create_ticket_material`) + ticket commercial context · **Wave:** 2  
**Decisions:** DEC-04 · **Depends on:** MW-01, MW-04 (chargeable flag) · **Blocks:** —  
**Screen blueprint:** S5, S6 (master spec §6) · **Journeys:** J3, J4 (master spec §5)  
**Applies:** UX-03, UX-06 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

`create_ticket_material` blocks **every** movement for a material with `unit_price_minor > 0` unless an approved `PartsRelease` or legacy `CommercialRelease` exists for that ticket. That includes `damaged`, positive/negative `adjustment`, and `returned` — store loss/receipt events that are not customer charges. The gate uses the wrong signal (price plus type) instead of whether the movement is **customer-billable consumption on a ticket**. “Where chargeable policy says so” in the prior draft was undefined; this version defines the rule in DEC-04.

## Platform

Backend: `backend/app/services/inventory.py` (`create_ticket_material`, release lookup around lines 1019–1070), `backend/app/api_schemas/inventory.py` (`MaterialTxnCreate`), ticket model/commercial fields (`backend/app/db/models/service.py`, `backend/app/db/models/commercial.py`). Dashboard: S5/S6 messaging only; no new screen.

## Existing implementation of workflow

- `MaterialTxnCreate` accepts `transaction_type` in `{used, damaged, returned, replaced, adjustment}`, with `direction` only for `adjustment`.
- `create_ticket_material` checks `if material.unit_price_minor > 0:` then looks for an approved `PartsRelease` net of reversals, or legacy approved `CommercialRelease`; if none raises `409 COMMERCIAL_RELEASE_REQUIRED` — **regardless of transaction type or billability**.
- `MaterialTxnCreate` has no `billable_to_customer` field and no `original_transaction_id`/release reference; ticket model has no `billing_mode`.
- Material has `unit_price_minor` but no explicit `chargeable` flag (`MW-04` adds it).
- `damaged`/negative adjustment are store loss; current code forces a customer release for them.
- Historical defect #13 introduced the minimal commercial gate for chargeable parts; this issue corrects its scope.

## Expected workflow (resolved — DEC-04)

1. **Explicit chargeability:** material has `chargeable: boolean` (`MW-04`); priced `chargeable=true` parts are billable candidates; `chargeable=false` parts never require a customer release.
2. **Ticket billing context:** add `billing_mode` on ticket: `customer_billable | warranty | contract | internal` (default `customer_billable` for existing tickets; editable by permitted ticket roles with audit). For `used`/`replaced` on a customer-billable ticket with a `chargeable` material, movement is billable consumption and requires an approved `PartsRelease` (or legacy approved `CommercialRelease`) covering ticket + material, net of reversals. For warranty/contract/internal tickets, no customer release is required (policy may later require warranty claim, out of scope).
3. **No release gate for non-billable movements:** `damaged`, `adjustment` (either direction), `opening`, `received`, `returned`, `transfer_out`/`transfer_in` never require a customer release — regardless of `unit_price_minor`.
4. **Returns:** a `returned` movement for a priced part on a ticket records optional/required `original_transaction_id` or `parts_release_id` when the part was previously consumed under a release; it creates **no new charge** and never requires a new release. If no original exists (e.g. engineer returning unused stock from van), allow with location/reason and no release reference.
5. **Error precision:** billable consumption without release → `COMMERCIAL_RELEASE_REQUIRED` with `allowed_actions=["record_commercial_release","change_billing_mode"]` only for billable case; non-billable never returns this code. Add `BILLABLE_CONTEXT_REQUIRED`/field validation if `used`/`replaced` on ticket lacks billing context (server derives from ticket; engineer cannot set `billable_to_customer` arbitrarily).
6. **UI transparency:** S5/S6 shows info panel only when movement will require release: “This is a chargeable part on a customer-billable ticket. Consumption needs an approved quotation/PO release for this ticket.” Shows current release status and link to release workflow; no commercial fields/error for receipts/adjustments/damaged/returns/transfers.

## Missing / deviated items

- Release check unconditional on transaction type; blocks receipts/loss/adjustment/return paths.
- No `chargeable` flag (`MW-04`), no ticket `billing_mode`, no `billable_to_customer` derivation.
- No return-to-original-release link; no return validation against original issue.
- No distinction in error codes/`allowed_actions` between receipt blocked (bug) and consumption needing release.
- No tests covering damaged/adjustment/return/receipt bypass of release gate.
- Severity Medium because after `MW-01` direct opening/adjustment/receipt paths exist; ticket consumption still needs correct gating.

## Validation steps

1. Material chargeable=true, price ₹150, opening stock 5 via MW-01 → succeeds without quotation/PO.
2. On customer-billable ticket, `returned` qty 2 of that material → succeeds as proposed without release; if original issue/release exists, reference links; approve → on-hand 7.
3. On same ticket, `adjustment` increase 1 and decrease 1 → succeed without release; adjustment requires second-person approval (`DEC-01`).
4. `damaged` qty 1 on ticket → succeeds without release; approve → on-hand decreases; negative projection override rules apply if needed.
5. `used` qty 1 on customer-billable ticket, chargeable material, no release → blocked `COMMERCIAL_RELEASE_REQUIRED`; UI names missing release and link.
6. Create/approve `PartsRelease` covering ticket+material qty 1 → repeat `used` qty 1 → succeeds; transaction links `parts_release_id`; approve → balance decremented.
7. Repeat `used` after release exhausted/reversed → blocked; net-of-reversals respected.
8. Ticket `billing_mode=warranty` (or contract/internal), chargeable material `used` qty 1 → succeeds without customer release; UI shows non-billable context clearly.
9. Non-chargeable material (chargeable=false, price 0) `used` on customer-billable ticket → no release required.
10. API crafted request trying to set `billable_to_customer=true/false` directly → ignored/rejected; server derives from ticket/material.
11. Regression: existing historical release gating behavior for billable `used` stays enforced; tests for all types.

## Measurable acceptance & usability test

- No user sees a commercial-release error for opening/receipt/return/damaged/adjustment/transfer; billable consumption block names exact missing release with a next-step link.
- All movement types in DEC-04 have an automated service test for gate/no-gate matrix (chargeable × billing_mode × type).
- Usability check: field engineer proposes `damaged` and `returned` on scanner/mobile without seeing quotation/PO terminology; billable `used` error understood by ≥4/5 users.

## Migration / rollout

- Add `materials.chargeable` backfill (`MW-04`): price > 0 → true pending MDA review; price 0 → false.
- Add `tickets.billing_mode` default `customer_billable`; existing tickets with approved release remain covered; legacy approved `CommercialRelease` remains accepted.
- Add nullable `original_transaction_id`/`parts_release_id` linkage to `inventory_transactions` for returns; historical rows unchanged.
- Release with Wave 2; verify no existing billable ticket path regresses via backend tests.

## Traceability

DB-14, DB-17, DB-18; FR-023/055/057; defect #13 (minimal gate superseded); AUD-11; MP-07/WF-08/WF-10/WF-11; DEC-04.
