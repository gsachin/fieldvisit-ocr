# Feedback & approval — Flow 07: Commercial

**Mockup:** `flow-07-commercial/index.html`  
**Reviewers:** Product Owner, commercial / accounts stakeholders, system admin  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-07-commercial/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right.
3. Record approval or changes below. Use the **Print / Save PDF** button in the mockup and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Approval inbox — single + bulk (A23) | Checkbox + bulk bar **Approve selected / Reject selected** and row Approve / Reject quick actions on existing approval inbox cards; chain-order rules preserved | |
| 2 | Mismatch steps stay individual | A PO whose value differs from the quotation is excluded from bulk approve (no checkbox / disabled) and opens the exception review; bulk approve is blocked if selected | |
| 3 | Bulk approve confirmation & result | Confirmation lists each selected step and its chain position; per-item results show approved / failed with reason and Retry; partially approved chains refresh | |
| 4 | Bulk reject reason | One required shared rejection note recorded against each selected step; individual reject can use its own note | |
| 5 | Register layout & KPIs | Four KPI cards (quotations in scope, total quotation value, accepted value, PO value) plus existing search, quotation status, PO status and centre filters; no invented APIs (A14) | |
| 6 | New quotation form | Customer/site, validity, lines and discounts; totals and tax are **server-calculated** and shown read-only; no client-side price maths | |
| 7 | Quotation detail layout | Full-width lines table first, then totals and context, actions, approval chain and linked PO; version and PDF status grouped under the quotation number | |
| 8 | PO value mismatch exception (A14) | Difference shown prominently (PO lower/higher than quotation); Approve PO stays disabled until a non-blank exception reason is entered | |
| 9 | Parts release | System admin view of releases with release / reverse actions and clear confirmation; no finance role exists — Accounts user is a commercial role | |
| 10 | Finance export / outbox | Read-only export list and outbox status; download only, no editing from the console | |
| 11 | Bulk decision delivery (A23) | Option 1: server action loops the existing single approval-decision endpoint per item (no backend change; partial results). Option 2: new backend bulk endpoint. Confirm before implementation | |

## Reviewer feedback applied — pending approval visibility & error reasons (2027-01-01)

- New quotation (step 6) side panel now shows where the quotation goes after submit: each approval step, current holder (sample Kavita Rao · Accounts user), after-approval path and who to ask if held up.
- PO mismatch (step 8) now shows a pending card: Waiting on Accounts user approval · Step 1 of 1 · sample Kavita Rao · 5 h in this step · what happens after approval · contact hint.
- Bulk result callout names concrete failure reasons (waiting for earlier chain step / mismatch needs exception reason) with Retry.
- UX decision (A24): show named approver + role when known, otherwise role queue. ApprovalChainOut already stores sequence, approver role and status; dev team decides display-name delivery.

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

- (e.g. A23 approval, A14 sorting/filter and PO mismatch rule, whether quote/PO creation UI is in scope for this phase, finance handoff recipient rules)
