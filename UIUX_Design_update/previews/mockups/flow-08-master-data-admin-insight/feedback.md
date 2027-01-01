# Feedback & approval — Flow 08: Master data, admin & insight

**Mockup:** `flow-08-master-data-admin-insight/index.html`  
**Reviewers:** Product Owner, master data admin, system admin, reporting manager  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-08-master-data-admin-insight/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right.
3. Record approval or changes below. Use the **Print / Save PDF** button in the mockup and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Service types vs services | Keep them on separate pages with a plain-language explanation banner so admins do not confuse visit purpose (service type) with billable catalogue items (services) | |
| 2 | Status labels & colours (D1) | Confirm Active / Non-Active wording and amber/green/red tone mapping; never colour alone — icon + text always shown | |
| 3 | Service types & services forms | Add forms with required-field markers, inline helper text and clear Save / Cancel; service form explains that standard charge and GST are starting values for quotation lines | |
| 4 | Model review queue | Each captured model is decided individually (Link to model / Create new / Reject). Bulk model review is **not** offered because a wrong link splits equipment history; confirm this stays individual | |
| 5 | Catalogue models list | Show model name, code, manufacturer, category and status in a readable table; note that create model UI does not exist in the dashboard today | |
| 6 | Bulk import dry run | Stepper Upload → Dry run → Confirm import → Result; dry run lists row-level errors with how to fix; Confirm import stays blocked while errors exist; existing dry-run / validate / confirm rules preserved | |
| 7 | Users & teams | Role and team membership shown clearly with Active / Inactive status pills; edits stay on existing admin endpoints | |
| 8 | Read-only configuration (T14) | Configuration page shows environment-authoritative values read-only with a clear notice that values are set by deployment | |
| 9 | Reports & audit | Reports tabs (Visits / Materials) with existing filters and export actions; Audit page with filters and read-only rows; sorting gaps marked (A14) | |
| 10 | Notifications | Preferences / notification list readable, with unread state shown by icon + text; no push delivery implied | |

## Reviewer feedback applied — pending approval visibility & error reasons (2027-01-01)

- Bulk import dry run (step 5) already follows the reasons pattern: row number, problem and how to fix, with import blocked until errors are fixed. No change needed for this note beyond confirming error copy.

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

- (e.g. D1 status wording, whether model review stays individual, A14 report/audit sorting, scope of create-model UI)
