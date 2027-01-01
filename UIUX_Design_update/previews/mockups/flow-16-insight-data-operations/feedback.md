# Feedback & approval — Flow 16: Reports, audit, notifications & import results

**Mockup:** `flow-16-insight-data-operations/index.html`  
**Status:** In review — no implementation until approved

## How to review
1. Open `flow-16-insight-data-operations/index.html` (works offline). Step through with **Next →** / arrow keys; guide on the right.
2. Record decisions/verdict below or use **Print / Save PDF**.

## Decisions requested
| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Reports Visits | Keep scope/UTC date note, filters, table, CSV/JSON export | |
| 2 | Reports Materials | Transaction type + status filters, columns (Date, Material, Type, Qty, Location, Ticket, Status), role scope note, CSV/JSON only | |
| 3 | Export feedback & limits | File/rows/filters confirmation; 500 on-screen / 10,000 export caps; failure pattern A24 (What/Why/What to do, filters kept, no partial file) | |
| 4 | Audit | Read-only role-masked events with actor+role, action, entity, summary, View; filters + CSV export | |
| 5 | Notifications | Unread icon + UNREAD label; Mark read/Dismiss/Restore; System-admin-only Delivery monitor with failed reason + Retry delivery (same event, max 5 attempts, masked recipient) | |
| 6 | Bulk import clean confirm | 0 errors enables Confirm import; preview 42 materials + 42 opening-stock postings; safe rules | |
| 7 | Bulk import result | Counts processed/created/posted/failures; result rows; row-failure box with row number, reason and fix | |
| 8 | Partial failure policy | Confirm whether import confirm rolls back or continues per row; result copy follows live safe-import rules | |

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
- (e.g. report on-screen row cap, how export failure is detected client-side, notifications retry endpoint/attempt limit, import partial-failure policy)
