# Feedback & approval — Preview B: System states, feedback & dark theme

**Mockup:** `preview-b-system-states/index.html`  
**Status:** Pattern library in review — reference for implementation

## How to review
1. Open `preview-b-system-states/index.html` (works offline). Step through web pending/error patterns, web page states, Android states, dark theme and usage rules.
2. Record approval or changes below. This library accompanies `Dev_Handoff/01_Dev_Instructions_Pending_Approval_Visibility_and_Error_Messaging_v1.0.md` (A24).

## Decisions requested
| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Pending status variants | Use default teal / warning amber / blocked no-approver variants exactly; no bare Pending | |
| 2 | Error anatomy | What happened → Why → What to do; inline + summary; keep work; retry only when safe | |
| 3 | Web page states | Loading + slow hint, empty (no records vs no match), offline/server, session expired, permission denied, refresh failure keeps list | |
| 4 | Android states | Pending cards, field errors, loading error, queued vs synced, sync failure | |
| 5 | Dark theme | Same tokens/patterns in dark mode; AnitaTheme / LocalAnitaColors, contrast AA, no hardcoded colours; no new deps (A19) | |
| 6 | Accessibility | Polite live region for status; assertive alert + focus for errors; icon + text; 48dp targets | |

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
- (e.g. dark theme token parity, any additional state examples needed)
