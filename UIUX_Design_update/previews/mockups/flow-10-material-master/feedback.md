# Feedback & approval — Flow 10: Material master lifecycle

**Mockup:** `flow-10-material-master/index.html`  
**Reviewers:** Product Owner, inventory / store stakeholders, master data admin  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-10-material-master/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right.
3. Record approval or changes below. Use the **Print / Save PDF** button and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Material detail overview | Stock summary first (On hand / Available / Held / Proposed), then Identity, Stock by location, Material history preview, Pricing & tax, Stock rules, Description & image | |
| 2 | Stock is read-only on material pages | Confirm quantities change only via receipts, transfers, holds, cycle counts or approved movements; no direct quantity edit on material form | |
| 3 | Role-aware pricing | Sale price shown only when pricing is visible; cost price and stock valuation only for cost-visible roles; hidden values explained, never shown as zero | |
| 4 | History tab | Read-only audit timeline (who/when/old → new) separate from stock ledger; empty/error states; confirm visibility for inventory users | |
| 5 | Edit form rules | Existing MaterialForm sections; Unit locked when stock/movements exist with reason; chargeable parts need sale price > ₹0; location minimum override optional | |
| 6 | Validation error copy | Summary banner + inline field error: What happened → Why → What to do; values kept; focus near invalid field | |
| 7 | Saved outcome | Before/after changes table, stock-unchanged message, and price impact: new/amended quotation lines use new price, existing quotations keep saved rates | |
| 8 | Deactivate / Reactivate | Keep existing action in header with current backend behaviour; confirm whether confirmation dialog is wanted (not invented in flow) | |

## Verdict

- [ ] Approved as shown
- [ ] Approved with minor changes (list below)
- [ ] Changes needed before approval

**Reviewer / role:** ______________________  **Date:** ____________

## Comments / changes requested

| Step / screen | Comment | Severity (Blocker / Major / Minor) |
|---|---|---|
| | | |
| | | |

## Open questions for the team

- (e.g. price impact wording vs finance/quotation rules, history visibility for inventory users, deactivation confirmation)
