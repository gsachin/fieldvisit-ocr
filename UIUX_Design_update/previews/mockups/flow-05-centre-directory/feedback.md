# Feedback & approval — Flow 05: Centre directory

**Mockup:** `flow-05-centre-directory/index.html`  
**Reviewers:** Product Owner, master data admin, field / reporting stakeholders  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-05-centre-directory/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right.
3. Record approval or changes below. Use the **Print / Save PDF** button in the mockup and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Directory list layout | Keep existing filters, sorting and paging; show centre name, code, district, type, status and contact summary in a readable table | |
| 2 | Centre detail — contact first | Contact person, phone and verification state appear before address and administrative fields; every field uses plain-language labels | |
| 3 | Address block | Structured address with an illustrative map placeholder (offline mockup shows no live map tiles); no external map request in the preview | |
| 4 | Contact verification flow | Two-step verify / reject with notes; shows current verification status, who verified and when; verification does not edit centre master directly | |
| 5 | Propose correction | Correction form prefilled from the centre record, sent as a centre change request for approval rather than editing inline | |
| 6 | Related records | Tickets, equipment and recent activity shown role-safely; restricted sections are hidden or summarised according to the signed-in role | |
| 7 | Phone search gap (A1) | Mockup notes that search by phone is not supported by the current backend; request a backend search parameter or defer. Existing filters are shown working | |
| 8 | Empty / not found states | Clear message and next action when a centre does not exist or was not found by filters | |

## Reviewer feedback applied — pending approval visibility & error reasons (2027-01-01)

- Propose correction (step 5) side panel now shows an after-submit card: waiting with Centre approvals · Step 1 of 1 · sample reviewer Arjun Deshmukh (Reporting manager) · what happens on approval/return/rejection · contact hint.
- UX decision (A24): named reviewer + role when known, otherwise role queue; dev team decides data delivery.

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

- (e.g. A1 phone search backend support, whether contact verification needs an audit-visible reason, map provider decision outside this mockup)
