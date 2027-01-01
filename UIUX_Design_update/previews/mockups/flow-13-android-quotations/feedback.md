# Feedback & approval — Flow 13: Android quotations & purchase orders

**Mockup:** `flow-13-android-quotations/index.html`  
**Reviewers:** Product Owner, Android Tech Lead, commercial/accounts stakeholders, field engineer representative  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-13-android-quotations/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right.
3. Record approval or changes below. Use **Print / Save PDF** and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Quotations list | Ticket-scoped list with Issued / Draft / Rejected pills, totals/PO context, price masking, New quotation; draft note “prices pending office” | |
| 2 | New quotation draft | Pick parts/services from master data; quantity only — no rate, discount, GST, HSN or unit inputs on Android; optional valid until, office note and supporting files | |
| 3 | Validation error | Quantity 0/blank stops save with inline “Enter a quantity greater than 0.” plus summary banner (What → Why → What to do); entries preserved | |
| 4 | Draft saved handoff | Where-pending card: Waiting with Web office → prices/GST/place of supply → Accounts approval → stock verification → issued; field prepares drafts only | |
| 5 | Issued quotation actions | Record customer acceptance, capture customer PO, reject with required reason, amend new version; totals server-calculated; role masking preserved | |
| 6 | Reject reason error | Banner + inline error when reason empty; nothing changed, status stays Issued; explain why (office + audit) and what to do | |
| 7 | Accepted state | Acceptance confirmation (who/when), next-step pending card → Capture customer PO; View PDF / Amend secondary | |
| 8 | Capture customer PO | PO number, PO date, lines prefilled from quotation with editable description/qty/rate/discount/GST/HSN; server calculates PO value + mismatch; add line | |
| 9 | PO saved status | PO value vs quotation total, mismatch −₹2,700.00 flagged, Pending approval; A24 warn card Waiting with Accounts user approval (web office), exception reason for mismatch, parts release only after approval, contact with PO reference | |
| 10 | Edit after rejection | Note says rejected PO can be edited/resubmitted from quotation screen — verify against current PurchaseOrderScreens behaviour before implementation | |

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

- (e.g. reject reason enforcement app + backend, field-user visibility of quoted totals after issue, PO edit/resubmit after rejection, whether PO capture is allowed before acceptance)
