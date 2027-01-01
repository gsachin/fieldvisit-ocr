# Feedback & approval — Preview C: Design system & component specimen

**Mockup:** `preview-c-design-system/index.html`  
**Status:** Reference specimen in review — companion to the approved flows and the A24 developer instruction

## How to review
1. Open `preview-c-design-system/index.html` (works offline). Step through the ten frames: colour tokens & dark map, type & layout, status pills, controls & validation, feedback & pending, data display, web shell, Android kit, accessibility & do/don't.
2. Record approval or changes below, or use **Print / Save PDF**.

## Decisions requested
| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Token set & dark map | Use the pine/teal/paper tokens and the Android light → dark map as the single reference; implementation source remains AnitaTheme / LocalAnitaColors | |
| 2 | Status pills | All statuses as icon + text pills from the shared status set; D1 colour names await PO confirmation; never a bare “Pending” | |
| 3 | Controls & validation | One primary button per view; summary banner + inline error; What happened → Why → What to do; input kept; no Retry for validation | |
| 4 | Feedback & pending | Banner for page/section, inline error for fields, pending block for waiting; toast is a specimen only (not required for current flows) | |
| 5 | Data display & dialogs | Panels as grouping unit; compact tables; confirm dialog names the record and effect and keeps destructive action as the only solid-red button | |
| 6 | Web shell & Android kit | Document existing shell, role-filtered nav, page anatomy and Android `.m-*` components; no new components or dependencies | |
| 7 | Accessibility | Status live region polite; errors assertive + focus; icon + text; 48dp targets; contrast AA; dark parity | |

## Verdict
- [ ] Approved as shown
- [ ] Approved with minor changes (list below)
- [ ] Changes needed before approval

**Reviewer / role:** ______________________  **Date:** ____________

## Comments / changes requested
| Frame | Comment | Severity (Blocker / Major / Minor) |
|---|---|---|
| | | |
| | | |
