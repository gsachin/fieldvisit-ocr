# Feedback & approval — Flow 03: Sign in, access & app shell

**Mockup:** `flow-03-sign-in-access-shell/index.html`  
**Status:** In review — no implementation until approved

## Decisions requested

| # | Decision | Recommendation | PO decision |
|---|---|---|---|
| 1 | Login headline & product story (D2) | “Service operations, from first visit to final report.” — broadens beyond centres | |
| 2 | Forgot password (D3/A12) | Help text “Contact your administrator” only; real reset is a new feature | |
| 3 | Phone format guidance (D4/A5) | Show +91 / +44 hint; backend normalization separate | |
| 4 | Role landings | Keep existing ROLE_HOME: manager/master data/system admin → Centre approvals; accounts → Commercial approvals; inventory user → Inventory; website admin/field visitor → Notifications | |
| 5 | Switch-account / login redirect fix | Real logout server action then /login; existing-session login redirect uses homeRouteForRoles (needs Security/RBAC review) | |
| 6 | Branded 404 | Add dashboard/app/not-found.tsx with workspace + sign-in actions | |
| 7 | Breadcrumb safety | Inaccessible ancestors shown as plain text, never as links to No access | |

## Reviewer feedback applied — pending approval visibility & error reasons (2027-01-01)

- Existing error states already follow the plain-reason pattern: wrong password names what is wrong and what to do; No access explains the current role and allowed roles; 404 explains possible causes and next steps. No screen change needed for this note beyond copy review.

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
