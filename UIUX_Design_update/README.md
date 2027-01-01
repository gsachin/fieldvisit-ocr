# UI/UX Design Update — Anita Medical Field Service

Planning folder for the visual/UX redesign of the web operations console
(Next.js dashboard) and the Android field app.

| File | Purpose |
|---|---|
| **`UX_Master_Plan_Flowwise_LLM_v2.1.md`** | **CURRENT master plan — updated by the UX Designer after the PO, Product Architect and Android Tech Lead reviews; give this to the LLM/designer, one phase at a time.** Includes prefilled 41-row checklist, corrected backend register (A1–A24), "already implemented — verify/polish only" map, cross-phase engineering guardrails, rewritten Android Phase 9 and updated phases/DoD. |
| `UX_Master_Plan_Flowwise_LLM_v2.0.md` | Previous reviewed draft (superseded by v2.1); kept for review history. |
| `01_UIUX_Redesign_Prompt_v1.0.md` | Redesign prompt (v1, tailored to this application). |
| `02_UIUX_Redesign_Plan_v1.0.md` | Earlier implementation plan (as-built snapshot, design system proposal, sorting/API gap, samples, rollout gates). |
| `UxDesigner brief/UX_Design_Brief_Anita_Field_Service_v1.0.md` | Full UX design brief: personas, journeys, screen inventory, accessibility, deliverables, open questions, embedded screenshots. |
| `UxDesigner brief/sachin_prompt/ux-review-prompt.md` and `ux-review-checklist.md` | Owner's 7-prompt UX review pack and answer key (historical, commit `4fbebff`; re-verify in Phase 0). |
| `UxDesigner brief/screenshots/` | Current-issue, web and mobile reference screenshots. |
| `UxDesigner brief/UX_Screen_Update_Plan_Phasewise_v1.0.md` | Superseded pointer to the v2.0 master plan. |
| `Reviews/01_Product_Owner_Review_UX_Design_Plan_v1.0.md` | Product Owner review of the v2.0 master plan (conditional approval, product comments, decisions needed, acceptance criteria, other reviewers). |
| `Reviews/02_Product_Architect_Review_UX_Design_Plan_v1.0.md` | Product/Solution Architect review of the v2.0 master plan (code-verified findings, architecture requirements, verification gates, other reviewers). |
| `Reviews/03_Android_Tech_Lead_Review_UX_Design_Plan_v1.0.md` | Android Tech Lead review of Phase 9 / Android track (code-verified route/inset/loading/theme findings AT-01–AT-12, A16 bottom-nav gate, Phase 9 acceptance criteria, build/test gates; conditional approval). |
| `Reviews/04_UX_Designer_Response_to_Reviews_v1.0.md` | UX Designer response to all three reviews: accepted / partially accepted / not accommodated with reasons and owner actions (updated plan v2.1; pending PO decisions and reviewer confirmations listed). |
| **`previews/mockups/index.html`** | **Clickable stakeholder mockups — all 9 flows, 112 steps (open in browser, offline, SAMPLE DATA only).** Flow 01 Materials (15), 02 Inventory (16), 03 Sign in/access/shell (10), 04 Centre approval (12), 05 Centre directory (7), 06 Service tickets (11), 07 Commercial (11), 08 Master data/admin/insight (12), 09 Android field app (18). Queue screens in Flows 01, 04, 06 and 07 support single + bulk decisions (checkboxes, bulk bar, row actions, confirmations, shared note, per-item results, safety exclusions). Pending-approval visibility (where it is pending, who has it, waiting time, who to contact) and plain-language error reasons (what happened, why, what to do) are applied across web flows and Android. Each flow has `feedback.md`; see `previews/mockups/README.md`. **Developer instruction for pending-approval visibility + error messaging (A24, UX decided): see `Dev_Handoff/`.** |
| **`Dev_Handoff/01_Dev_Instructions_Pending_Approval_Visibility_and_Error_Messaging_v1.0.md`** | **Development team instruction (UX decisions final, v1.0): pending-approval status block rules (stage, holder, waiting time, next step, contact), named-approver vs role-queue rule, no-approver blocked state, What happened → Why → What to do error standard, required data per item, screen-by-screen web + Android requirements, acceptance criteria and QA scenarios. Dev team owns API/data approach and development plan.** |
| `Build5.docx` | Stakeholder note listing status colour-code requests (service tickets, centre approvals, commercial register quotations, notifications, service types, stock on hand, cycle counts, location master); contains status names only, colour mapping to confirm. |
| `Screenshot 2027-01-01 110405.png`, `Screenshot 2027-01-01 110701.png` | Current UI screenshots (service-type rows overlapping/cramped, long single-column form). |

**Status:** Planning/design instructions only. No live application code has been
changed. Use `UX_Master_Plan_Flowwise_LLM_v2.1.md` and start with Phase 0 only
after PO/reviewer confirmation of `Reviews/04_UX_Designer_Response_to_Reviews_v1.0.md`.
