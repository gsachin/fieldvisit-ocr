# Feedback & approval — Flow 06: Service tickets

**Mockup:** `flow-06-service-tickets/index.html`  
**Reviewers:** Product Owner, reporting managers / ticket approvers, service stakeholders  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-06-service-tickets/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right.
3. Record approval or changes below. Use the **Print / Save PDF** button in the mockup and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Queue tabs | Keep All / Pending approval / Approved / In progress / Completed and add **Returned / Rejected** so returned tickets are findable | |
| 2 | Single + bulk ticket decisions (A22) | Row checkboxes + bulk bar **Approve / Return / Reject**; row quick actions for individual decisions; only pending-approval tickets are selectable for decisions | |
| 3 | Bulk approve confirmation & result | Confirmation lists selected tickets; optional shared note; per-item results show approved / failed with reason and Retry; approved items are not reversed | |
| 4 | Bulk return / reject note | One shared required note for bulk return or reject, recorded per ticket; individual actions can still give their own note | |
| 5 | Reject comment enforcement | Dashboard requires a reject comment; backend does not. Confirm whether backend enforcement is in scope or the dashboard rule stays UI-only for now | |
| 6 | Queue grid & readability | Status pill, service type, centre, age and action buttons must not overlap at desktop width; row actions are clear text links | |
| 7 | Search / sort gaps (A2 / A3) | Mockup uses only existing filters; search and sort are marked as backend gaps and not faked | |
| 8 | Ticket detail & next action | Stepper shows where the ticket is and what happens next; completion is blocked while materials are pending inventory, with the reason shown | |
| 9 | Completed visit & service report | Outcome, service report number, PDF status and signed copy are readable; report actions stay on the existing report endpoints | |
| 10 | Bulk decision delivery (A22) | Option 1: server action loops the existing single decision endpoint per item (no backend change; partial results). Option 2: new backend bulk endpoint. Confirm before implementation | |

## Reviewer feedback applied — pending approval visibility & error reasons (2027-01-01)

- Ticket detail (step 6) now shows where it is pending: Waiting with Reporting manager approval queue · Step 2 of 6 · submitted 12 min ago · current holder · if approved next step · who to contact if urgent.
- Materials gate (step 7) now names the inventory queue: 1 material waiting with Inventory approval queue · sample Priya Nair (Inventory user) · movement TX-2027-0194 · what happens when decided · contact hint · No approver available case.
- Bulk result callout names concrete failure reasons (already approved / no longer pending) with Retry.
- UX decision (A24): show named manager/approver + role when known, otherwise role queue. TicketOut has manager_user_id only — dev team decides how to expose display data.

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

- (e.g. A22 approval, A2/A3 backend search/sort, backend-required reject comment decision, whether ticket queue should also show Returned/Rejected as counts)
