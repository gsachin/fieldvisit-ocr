# Feedback & approval — Flow 04: Centre approval

**Mockup:** `flow-04-centre-approval/index.html`  
**Reviewers:** Product Owner, reporting managers, master data / centre stakeholders  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-04-centre-approval/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right.
3. Record approval or changes below. Use the **Print / Save PDF** button in the mockup and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Queue layout & selection | Keep the pending centre queue with row checkboxes; queue shows centre type, submitter and age; bulk bar shows count selected | |
| 2 | Single + bulk decisions (A21) | Checkboxes + bulk bar **Approve / Return / Reject**; row quick actions for individual decisions. Only eligible rows can be bulk-approved | |
| 3 | Duplicate / possible-duplicate rows | CR-1003 is a possible duplicate: no bulk approve or quick approve; it must be opened for side-by-side comparison. Bulk approve is blocked while a duplicate is selected | |
| 4 | Bulk approve confirmation & result | Confirmation dialog lists selected proposals; optional shared note; per-item results show approved / failed (with reason and Retry) / skipped; approved items are not reversed | |
| 5 | Bulk return note | One required shared note (reason for return) recorded against every returned proposal; individual return still allows its own note | |
| 6 | Bulk reject reason | One required shared reason recorded against each rejected proposal; duplicate rejection requires the duplicate reason | |
| 7 | Duplicate comparison screen | Side-by-side existing centre vs proposed change with acknowledgement checkbox, Link to existing / Reject as duplicate / disabled Approve until acknowledged | |
| 8 | Approve / return outcomes | Approve creates or updates the centre and address version; Return requires a note and sends the proposal back to the submitter; success message names the centre | |
| 9 | Bulk decision delivery (A21) | Option 1: server action loops the existing single decision endpoint per item (no backend API change; partial results). Option 2: new backend bulk endpoint. Confirm before implementation | |

## Reviewer feedback applied — pending approval visibility & error reasons (2027-01-01)

- Request detail (step 6) and submission view (step 11) now show an approval-status card: Waiting with Reporting manager approval queue · Step 1 of 1 · submitted time · current holder · next step after approval · who to contact if urgent (sample Arjun Deshmukh · Reporting manager).
- Bulk result callout now names concrete failure reasons (already returned / readiness duplicate) with Retry.
- UX decision (A24): show stage, waiting time, named approver + role when known, otherwise role queue, next step and contact guidance. Dev team decides how to supply approver data (ProposalOut reviewer is set only after decision).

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

- (e.g. A21 approval for single + bulk centre decisions, shared-note behaviour on partial failures, duplicate acknowledgement wording)
