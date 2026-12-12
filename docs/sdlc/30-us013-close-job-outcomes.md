> **Lens:** Architect + Backend · **Inputs:** US-013, MOD-05 TRD-24, BR-13/BR-27, D-07 label matrix · **Status:** IMPLEMENTED + TESTED · **Date:** 2026-12-06

# US-013 — Close Job outcomes + manager amendment (implementation record)

## What landed

| Area | Change |
|---|---|
| Outcomes | `POST /v1/tickets/{id}/complete` gains `outcome` (default `complete`, backwards compatible), `reason`, `follow_up_date`. Non-complete outcomes (`parts_awaited`, `incomplete`, `under_observation`) **keep the ticket in progress**, bypass the completion gate, and record `job_outcome/job_outcome_reason/follow_up_date/outcome_recorded_at/by` (migration `0013`) + `ticket.outcome_recorded` event/audit + manager notification. Validation: reason required for parts_awaited/incomplete; follow-up date required for under_observation (422 field errors). Re-recording while open overwrites (event history preserved). Recording a non-complete outcome on a completed ticket → `409 JOB_ALREADY_CLOSED`; duplicate `complete` calls remain idempotent returns |
| Completion | `complete` outcome now also stamps the outcome fields (`job_outcome="complete"`) so history/register views are uniform; gate, report and PDF behaviour unchanged |
| Manager amendment | `POST /v1/tickets/{ticket_id}/service-report/amend` (approver roles only, audited, idempotent): appends a `service_report_versions` row (version 1 backfilled from the issued snapshot on first amendment), deep-copies the current snapshot with corrected completion notes, keeps the **same report number**, resets PDF state to pending and regenerates best-effort. Original snapshot/version rows are never mutated. `GET .../versions` lists the version chain; PDF rendering now resolves the latest version's snapshot |
| Dashboard | Ticket detail shows the recorded job outcome in Visit details (label + follow-up + reason); service-report panel gains the amend form (reason required, optional corrected notes) |
| Contracts | +2 CMP operations (90 total, strict PASS after regeneration); table ownership + `service_report_versions` (CMP) |

**Verification 2026-12-06:** backend **269 passed** (265 prior + 4 new in `tests/test_close_job_outcomes.py`: parts-awaited reason gate + open-ticket recording with no report created, under-observation follow-up gate, incomplete reason gate + completed-ticket conflict, amendment versioning/number stability/PDF regeneration with engineer 403); `scripts/tests` **131 passed**; OpenAPI strict PASS 0/0; backend boundary unchanged (same 4 pre-existing); dashboard boundary PASS, production build PASS, vitest 15 passed, lint clean.

**Deviations / still open:** Android outcome-picker UI deferred at the time (API + dashboard landed, since implemented below; engineers currently record outcomes via API/dash­board managers); per-version PDF files are not retained (PDF always reflects the current version — original PDF bytes are superseded on amendment, snapshots/history retained) — **superseded 2026-12-13 by R-01** (per-version PDF key/SHA/template retained, migration `0017`); `ticket.completed` event-family publication remains D-03/D-07-gated as before.

## Android follow-on (2026-12-09)

Closes the Android deferrals from US-012 (report PDF viewer) and US-013 (outcome picker), with no backend or contract changes:

| Area | Change |
|---|---|
| Outcome picker | Completion screen gains a "Visit outcome" radio card (Job completed / Parts awaited / Under observation / Incomplete). Reason is required for parts_awaited/incomplete and a follow-up date (Material date picker, optional for parts_awaited) for under_observation — client validation mirrors the backend rules exactly. Evidence and owner-verification cards are hidden for non-complete outcomes (the server bypasses the gate and the ticket stays open); the primary action reads "Record outcome". `TicketCompleteRequest` sends `outcome`/`reason`/`follow_up_date` (nulls omitted); `TicketOut` decodes `job_outcome*`/`follow_up_date`/`outcome_recorded_at`, shown on ticket detail with a `ticket.outcome_recorded` history label |
| Service-report viewer | New report screen (from ticket detail on completed tickets): report metadata (number, version, PDF status/template, generated, signed-copy state), Generate PDF when not ready, and the PDF itself rendered in-app page-by-page via the framework `PdfRenderer` (no new dependency). PDF bytes download through the shared OkHttp client (endpoint/bearer/refresh interceptors, storage-redirect following, `%PDF` validation, problem+json detail surfaced on errors). "Open in PDF app" fallback via FileProvider (`cache/reports`) when rendering or the external viewer fails |

**Verification 2026-12-09:** Android `:app:testDebugUnitTest` **45 passed** (9 new: outcome validation matrix mirroring the backend gates, outcome request encoding incl. null omission for `complete`, recorded-outcome decoding, `ServiceReportOut` decoding, PDF header sniffing) and `:app:assembleDebug` **BUILD SUCCESSFUL**. Android lint shows only the 2 pre-existing `windowLightNavigationBar` errors in `themes.xml` (untouched by this change).

**Still open:** per-version PDF retention as above — **closed 2026-12-13 (R-01)**: superseded versions now keep their own PDF storage key/SHA/template/generated-at (migration `0017`), so each amendment leaves two retained artefacts. (Signed-copy upload on Android has since landed — see `29-us012-service-report-pdf.md` Android follow-on.)

## F-05 completion-gate refinement (2026-12-12)

- **SERVICE_REPORT is explicitly not a gate.** The report is generated by `_ensure_service_report()` as part of completion, so a "report missing" condition would always fail before the report exists (false positive).
- **REPLACEMENT_PHOTO is conditional:** every approved `REPLACED` inventory transaction on the ticket must carry an evidence attachment that is linked to that ticket (`replacement_photo` missing field).
- **Outcome consistency:** a `complete` request cannot carry `follow_up_date`; closing a ticket whose last outcome was `under_observation` requires a `reason`. The prior outcome/follow-up date is preserved in the `ticket.completed` event payload and the follow-up date is cleared.

Verification: `backend/tests/test_completion_gates.py` (4 tests: replacement blocked/allowed, under-observation reason, complete-with-follow-up refusal).
