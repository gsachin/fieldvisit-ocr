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

**Deviations / still open:** Android outcome-picker UI deferred (API + dashboard landed; engineers currently record outcomes via API/dash­board managers); per-version PDF files are not retained (PDF always reflects the current version — original PDF bytes are superseded on amendment, snapshots/history retained); `ticket.completed` event-family publication remains D-03/D-07-gated as before.
