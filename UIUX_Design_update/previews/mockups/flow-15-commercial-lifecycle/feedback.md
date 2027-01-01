# Feedback & approval — Flow 15: Commercial lifecycle & exceptions

**Mockup:** `flow-15-commercial-lifecycle/index.html`  
**Status:** In review — no implementation until approved

## How to review
1. Open `flow-15-commercial-lifecycle/index.html` (works offline). Step through with **Next →** / arrow keys; guide on the right.
2. Record decisions/verdict below or use **Print / Save PDF**.

## Decisions requested
| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Pending quotation detail | Show summary/lines + A24 pending card Waiting with Accounts user approval · Step 1 of 2 · holder/waiting/next; chain timeline pending/next steps; no customer actions until issued | |
| 2 | Issued & sent | Signed link banner + delivery history event; actions issued-status only | |
| 3 | Accepted | Record who/when; next step capture customer PO; release disabled until PO approved | |
| 4 | Rejected | Reason shown on record; versions kept; Amend to new version offered; reject reason required (Android error pattern in Flow 13) | |
| 5 | Amend version | Confirmation explains new draft version, copied vs reset fields, previous version retained; never silent edit | |
| 6 | PO approved & release | Mismatch exception reason visible; release panel explains immediate stock deduction; reverse creates compensating record | |
| 7 | Reverse release reason | Mockup requires a reason; live ReleaseReverseRequest.reason is optional — confirm UI requirement or keep optional | |
| 8 | Finance & outbox | System admin sees export + commercial outbox monitor (pending/published/failed, oldest pending, read-only); Accounts sees export only; failed notification retry lives in Notifications | |

## Verdict
- [ ] Approved as shown
- [ ] Approved with minor changes (list below)
- [ ] Changes needed before approval

**Reviewer / role:** ______________________  **Date:** ____________

## Comments / changes requested
| Step / screen | Comment | Severity (Blocker / Major / Minor) |
|---|---|---|
| | | |

## Open questions for the team
- (e.g. reverse reason required, amend resets approvals, outbox failed-event follow-up, retry endpoint ownership)
