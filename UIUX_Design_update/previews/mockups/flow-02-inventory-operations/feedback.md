# Feedback & approval — Flow 02: Inventory (stock overview & operations)

**Mockup:** `flow-02-inventory-operations/index.html`  
**Reviewers:** Product Owner, inventory stakeholders, other role owners  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-02-inventory-operations/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right.
3. Record approval or changes below. Use the **Print / Save PDF** button in the mockup and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Status wording & colours (D1) | Keep Flow 01 mapping; confirm **In progress** = info/blue (UX recommendation), Dispatched = amber, Received/Posted = green, Cancelled/Released = neutral | |
| 2 | Inventory tabs | Group existing inventory links into tabs under the page header (no new routes) | |
| 3 | Stock overview | Priority cards, summary cards, plain-language metric guide and labelled On hand / Available / Proposed / Held / Reorder columns | |
| 4 | Materials master & form | Stock + pricing + active status in list rows; four-section form with live material summary | |
| 5 | Supplier receipts | Keep 3-step guide; add Receipt impact preview (before → after) and clear posted receipt protection note | |
| 6 | Stock transfers | Three-section transfer form + Dispatch summary; confirmation dialog lists route, items and source stock after dispatch | |
| 7 | Cycle counts | Blind count banner, sticky count footer, variance summary dialog before submit; proposed adjustments wait for another approver | |
| 8 | Holds, locations & stock movements | Hold preview (available after hold); deactivation rule shown in panel; movement-kind cards + impact preview | |

## Reviewer feedback applied — pending approval visibility & error reasons (2027-01-01)

- Cycle-count submit dialog (step 12) and Record stock movement impact panel (step 15) now include an after-submit card: waiting with Inventory approval queue · Step 1 of 1 · you cannot approve your own request · sample approver Ravi Kulkarni · what happens on approval/rejection · who to contact · No approver available warning.
- UX decision (A24): show named approver + role when known, otherwise role queue; no-approver flags must be surfaced. Dev team decides data delivery.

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

- (e.g. status label confirmation from Product Owner decision D1; PO sign-off on preview panels using existing availability data)
