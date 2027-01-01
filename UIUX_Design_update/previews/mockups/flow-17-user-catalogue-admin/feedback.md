# Feedback & approval — Flow 17: User & catalogue administration forms

**Mockup:** `flow-17-user-catalogue-admin/index.html`  
**Reviewers:** Product Owner, Master data admin, System admin representatives  
**Status:** In review — no implementation until approved

## How to review
1. Open `flow-17-user-catalogue-admin/index.html` (double-click works offline). Step through the eleven steps — Users, Teams, Service types, Services, Catalogue models, role gates and the approval summary.
2. Each step has a plain-language guide on the right; record approval or changes below, or use **Print / Save PDF**.

## Decisions requested
| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Users — new staff account form | Show the live fields (Phone, Name, Email, Employee code, Team, six role checkboxes) with the Approval coverage panel and role hints | |
| 2 | Users — edit card | Name, Status (active / suspended / pending verification), Team and Roles with Saved messages “User created.” / “User updated.” | |
| 3 | Users — errors | Show duplicate phone/email/employee code, approver coverage block and own-role/status block in What happened → Why → What to do anatomy; input kept; no Retry | |
| 4 | Teams | Name + Manager chosen from active users only (or No manager); “Team created.” / “Team updated.”; members assigned on the Users page | |
| 5 | Service types | Label, Code with normalised preview (PM-CT-SCAN → pm_ct_scan), checklist editor (add/move/remove, 50 items, 200 chars), Requires manager approval with effective hint | |
| 6 | Service types — edit | Code locked “Code (cannot be changed)”, Status Active/Inactive, inline validation error and exact messages | |
| 7 | Services | Name, Code (locked on edit), Description, SAC/HSN, Status (edit only), Standard charge (rupees), GST % (0–100); server prices quotation lines | |
| 8 | Catalogue models | Product code permanent, Name, Brand, Family, Public description, Status, Website published; inactive + published blocked with exact message | |
| 9 | Role gates | Users and Teams System admin only; Service types, Services, Models Master data admin or System admin; API messages match; No access page explains the required role | |

## Confirmations needed from Product Owner / Backend
| # | Question | Mockup follows | Decision |
|---|---|---|---|
| 1 | Accounts user role not offered on the New staff account form (six roles listed) — intentional? | Live role list (six options) | |
| 2 | Team manager must merely be an active user (backend) — should a manager role check be added? | Live rule: active users only | |
| 3 | New accounts are created as active (no status field on create) — confirm | Live create action sends status active | |
| 4 | Service type codes save lower-case with underscores (PM-CT-SCAN → pm_ct_scan) — confirm | Live normalisation | |
| 5 | New service form has no Status field (status set on edit) — confirm | Live create form | |
| 6 | Approver coverage minimums: 2 active normal approvers and 2 active override approvers — confirm copy | Live backend messages | |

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
