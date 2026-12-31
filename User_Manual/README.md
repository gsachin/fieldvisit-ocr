# User Manual and SOP — Anita Field Service (Web + Android)

This folder contains the complete, screenshot-based User Manual and Standard Operating Procedures for new employees, training, operational implementation and rollout.

## Deliverables

| File | Description |
|---|---|
| `Anita_Field_Service_User_Manual_and_SOP_v1.0.docx` | Final Word manual (cover, document control, contents, Parts 1–6, 87 embedded screenshots). |
| `Anita_Field_Service_User_Manual_and_SOP_v1.0.md` | Markdown source of the manual (same content, editable). |
| `screenshots/web/` | 68 fresh web screenshots captured from the live local dashboard (`http://127.0.0.1:3000`). |
| `screenshots/mobile/` | 32 Android screenshots captured from the running emulator. |
| `scripts/build_docx.py` | Rebuilds the `.docx` from the Markdown source (requires `python-docx` and `Pillow`). |
| `scripts/mobile_util.py` | ADB / UI-automator helper used to capture Android screenshots. |


## Additional gap-analysis document

- `Ticket_Outcome_and_Assignment_Gap_Analysis_and_Solution_v1.0.docx` and `.md` — detailed explanation of the Appendix D limitation about ticket outcome recording and ticket assignment, current-state evidence, recommended solution, concrete change plan, delivery phases, decisions needed and acceptance criteria.

- `Field_User_Quotation_PDF_View_and_Share_Development_Plan_v1.0.docx` and `.md` — requirement review and development plan for viewing/sharing the final issued quotation PDF in the Android app (partial current state, gaps, backend/mobile/web steps with impact analysis, acceptance criteria and decisions).

- `Replacement_Evidence_Upload_Feature_Implementation_v1.0.docx` and `.md` — implementation record for the replacement-evidence upload provision (new backend endpoint, Android Complete visit card and Add material requirement, tests, live verification, rollback/limitations).

## Manual structure

- **Part 1** — System overview, roles and responsibilities, preparation and training accounts.
- **Part 2** — Start the web application: login, landing pages by role, navigation, no-access, sign out.
- **Part 3** — Start the Android app and field SOPs: centre capture, service ticket, materials, visit outcome, service report and feedback, quotation draft, settings/troubleshooting.
- **Part 4** — Web procedures in process-flow order: centre approvals/centres, service tickets/service reports, inventory, commercial (quotations, approvals, finance export), master data/bulk import, reports, notifications, administration.
- **Part 5** — SOP quick-reference catalogue (SOP-FLD-01…06, SOP-CEN-01, SOP-TKT-01…02, SOP-INV-01…05, SOP-COM-01…05, SOP-MDM-01…04, SOP-RPT-01, SOP-ADM-01…02).
- **Part 6** — Appendices: role permission matrix, status reference, common messages, as-built gaps/limits, local training setup/reset, glossary, revision history.

## Rebuilding the DOCX

From the repository root:

```powershell
python User_Manual/scripts/build_docx.py
```

## Recapturing screenshots (local dev stack)

1. Prepare the training data described in Appendix E of the manual (clean baseline + demo seed + inventory baseline + services/team/quotations via the app).
2. Web: run `node scripts/capture-user-manual-web.mjs` from `dashboard/` (Playwright).
3. Android: start an emulator, install `android/app/build/outputs/apk/debug/app-debug.apk`, open the app, then use `User_Manual/scripts/mobile_util.py` helpers or follow Part 3.

The manual documents the **live as-built** application only; see Appendix D for known gaps and limits.
