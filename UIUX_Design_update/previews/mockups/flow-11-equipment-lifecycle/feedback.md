# Feedback & approval — Flow 11: Equipment capture, model review & history

**Mockup:** `flow-11-equipment-lifecycle/index.html`  
**Reviewers:** Product Owner, Android Tech Lead, master data admin, field engineer representative  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-11-equipment-lifecycle/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Phone screens (steps 2–5) cover Android; desktop screens (steps 6–10) cover web.
3. Record approval or changes below. Use **Print / Save PDF** and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Android service centre entry | Approved centre detail with existing equipment list, primary Add equipment and existing “Create a ticket without equipment” link | |
| 2 | Nameplate capture | Reuse existing CaptureScreen with title/subtitle/frame guidance configured for nameplate; OCR stages and manual fallback stated | |
| 3 | Equipment review | Nameplate fields (Make, Model, Serial, Asset ref); optional catalogue model search with explicit wrong-link warning; saving without model sets Model pending review | |
| 4 | Ticket eligibility while pending | Mockup says engineer can still raise a ticket while model review is pending — confirm against live ServiceCentreScreen behaviour; if not allowed change copy to “Ticket unlocks after review” | |
| 5 | Equipment saved status | A24 where-pending card: Waiting with Model review (web office), tracker Equipment saved → Model pending review → Linked | |
| 6 | Model review queue | Individual review only; cards show printed text, centre, serial, capture age/engineer, Pending review; Confirm no bulk review | |
| 7 | Review decision outcomes | Three live options only: Link to catalogue model (replace printed text), Approve printed text (keep free text, no link), Reject printed text (reason required); evidence + suggestion + consequence shown | |
| 8 | Equipment history | Facts + linked service history; ticket codes plain text for roles that cannot open tickets (Master data admin), links only for ticket approver roles; confirm acceptable | |
| 9 | Catalogue models create/edit | Create model form shown with live fields (product code, name, brand, family, public description, active, website published); create here then link in Model review; confirm exact field list and whether create-from-review shortcut is desired | |
| 10 | Flow 08 alignment | Update Flow 08 model review wording to the same three real outcomes (remove simplified Link / Create new / Reject wording) | |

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

- (e.g. ticket eligibility while model pending, create-model entry point, exact ModelCreateForm fields/validation, plain-text ticket references for master data admin)
