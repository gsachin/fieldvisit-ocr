# Feedback & approval — Flow 09: Android field app

**Mockup:** `flow-09-android-field-app/index.html`  
**Reviewers:** Product Owner, Android Tech Lead, field engineer representatives  
**Status:** In review — no implementation until approved

## How to review

1. Open `flow-09-android-field-app/index.html` (double-click works offline) or serve `previews/mockups/` locally.
2. Step through with **Next →** or the arrow keys. Each step has a plain-language guide on the right; phone screens scroll inside the frame for longer forms.
3. Record approval or changes below. Use the **Print / Save PDF** button in the mockup and attach comments if easier.

## Decisions requested

| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Shared form foundation | Keyboard-safe/IME pattern, flat 12dp hero and cards, StatusPill with icon + text (material-icons-core), Manrope + light/dark themes preserved. No global shape rewrite | |
| 2 | Login & Settings | Show/hide password, clear error placement, HTTPS-only server URL rules, OIDC branch, connection badge icon + text; Settings scrolls above keyboard | |
| 3 | Home bottom navigation (A16) | Concept only: Home, My tickets, Proposals, Settings using existing destinations. **Blocked on A16 approval** — current app has no bottom bar and must not ship without approval. Implementation is a separate structural task (back stack, state, OIDC return, insets) | |
| 4 | Capture & OCR presentation | Frame guidance + OCR stage card mapped to existing states; retake/manual note; no OCR/CameraX/pipeline changes | |
| 5 | Centre review & proposals | Sectioned review form with inline errors and offline save; proposals show Pending review / Needs changes (with reviewer note + Edit & resubmit) / Approved | |
| 6 | Service visit & My tickets | Service centre search only approved centres; New ticket shows Service types only with a helper distinguishing billable Services; My tickets states: loading → slow-network hint → error + Retry; list with inline warning on refresh failure | |
| 7 | Slow-network threshold | UX defines states; Android dev confirms timeout/threshold after field network testing. No fixed number in copy until agreed | |
| 8 | Android sorting (A17) | Not offered: APIs have no sort/search params and sorting a loaded page of 50 would mislead. Deferred unless explicitly approved | |
| 9 | Ticket detail & materials gate | Completion blocked while any material is pending inventory, with reason and disabled Complete visit; Add material clear | |
| 10 | Add material & replacement photo | Movement chips (Used / Replaced / Returned / Damaged), barcode scan, required replacement photo for Replaced movements, offline submit-for-approval note | |
| 11 | Completion | Outcome radio cards with plain descriptions, completion notes, replacement evidence check, owner verification code, disabled Complete until ready | |
| 12 | Service report & quotations | Report PDF ready/version/signed copy with View PDF / Open in PDF app / Replace signed copy; quotation list/detail with server totals and role masking preserved | |
| 13 | Dependencies (A19) | No new icon packs, Compose UI test libraries or instrumentation dependencies; Material 3 + Manrope + material-icons-core only | |
| 14 | Scope & delivery | Phase 9A covers visual system, forms, Home, lists, detail, states, Settings only; no ViewModel/API/Room/SyncWorker/OCR/CameraX/OIDC changes; legacy unrouted screens out of scope | |

## Reviewer feedback applied — pending approval visibility & error reasons (2027-01-01)

- New step 6 Submitted status: after submitting a centre proposal, shows Waiting with Reporting manager · Arjun Deshmukh · Step 1 of 1 · submitted time · Submitted ✓ → Pending approval → Centre created · what happens on approve/return/reject · who to contact if urgent · offline queued state.
- Step 7 Proposals, step 9 My tickets and step 11 Ticket detail now show who has it now (named approver + role + step + waiting time) and contact/follow-up guidance; step 12 Add material explains waiting with Inventory and the self-approval rule.
- Step 10 My tickets error states name Why (no internet connection) and What to do, plus how session expired / timeout / no permission errors are named.
- New step 13 Error reasons: form error (missing replacement photo: what happened, why, what to do) and submit error (connection dropped during upload: draft saved, Try again / Keep working), plus no-inventory-approver, session expired and possible-duplicate cases.
- UX decision (A24): every pending item shows stage, waiting time, holder (named approver + role when known, otherwise role queue), next step and who to contact; every error shows What happened → Why → What to do. Dev team decides data delivery and error-code mapping.

## Extension steps added (2027-01-01) — Flow 09 now 20 steps

- **Step 8 Returned proposal** — Proposal details with reviewer banner (Arjun Deshmukh · Reporting manager, note), requested changes, what to do, Edit & resubmit; Edit & resubmit form prefilled with Centre changes, Address changes, Reason and Resubmit for approval.
- **Step 14 Scanner & photo** — full-screen Barcode scanner (BARCODE frame guidance, Looking for barcode, manual entry, not-recognised error fallback) and Complete visit ready state with replacement photo attached (mobile-34) and owner verification verified, enabling Complete visit.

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

- (e.g. A16 bottom navigation decision, slow-network threshold, A17 sorting deferral confirmation, A19 dependency policy, canonical role label wording D2)
