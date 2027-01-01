# Feedback & approval — Flow 01: Materials (review & approve material movements)

**Mockup:** `flow-01-materials-approval/index.html`  
**Reviewers:** Product Owner, inventory stakeholders, other role owners  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-01-materials-approval/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right.
3. Record approval or changes below. Use the **Print / Save PDF** button in the mockup and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Status wording & colours (D1) | Amber **Proposed**, green **Approved**, red **Rejected**. Confirm “Proposed” vs “Pending approval” and tone mapping. | |
| 2 | Pending queue & priority cards | Keep two priority cards (Pending approvals + Below minimum), tabs for inventory links, aged/override notices | |
| 3 | Movement detail layout | Material slip beside entered values; Stock impact On hand → This movement → Projected after approval in the right panel | |
| 4 | Reject confirmation dialog | New final confirmation for Reject only; normal approvals stay one click | |
| 5 | Negative-stock override | Two-step: confirmation summary + final dialog, override reason required, audited notice | |
| 6 | Success / rejected messages | Success names material, quantity and new on-hand; rejected says stock unchanged and reason visible to submitter | |
| 7 | Queue multi-select + bulk actions (new) | Checkboxes + bulk bar: Approve selected / Reject selected; row Approve/Reject quick actions; Select all selects eligible rows; bulk approve blocked if a selected row needs negative-stock override; override rows open individually or can be rejected in bulk | |
| 8 | Bulk approve confirmation & result | Dialog lists all selected items + optional shared approval note; per-item result shows approved/failed; failed items stay pending with reason + Retry; approved items not reversed | |
| 9 | Bulk reject reason | One required shared reason (10–500 chars) with presets, recorded against each selected movement; individual reject available for different reasons | |
| 10 | Bulk decision delivery approach (A20) | Option 1: Next server action loops existing single decision endpoint per item (no backend API change; partial results per item). Option 2: new backend bulk-decision endpoint (cleaner contract, backend work). Confirm before implementation | |

## Reviewer feedback applied — pending approval visibility & error reasons (2027-01-01)

- Flow 02 submit confirmations now show where a movement is pending: waiting with Inventory approval queue · Step 1 of 1 · cannot approve own request · sample approver · what happens on approve/reject · contact hint · no-approver-available warning (existing `no_approver_available` flag).
- Partial-failure callout now names concrete reasons (stock changed / negative stock blocked / already decided) with Retry; queue rules unchanged.
- UX decision (A24): stage, waiting time, holder (named approver + role when known, otherwise role queue), next step and contact guidance are always shown; dev team decides data delivery.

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
| | | |

## Open questions for the team

- (e.g. status label confirmation from Product Owner decision D1; bulk/row decision approval A20; shared reason for bulk reject)
