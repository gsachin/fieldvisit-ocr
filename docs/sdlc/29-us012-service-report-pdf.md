> **Lens:** Architect + Backend · **Inputs:** US-012, MOD-05 TRD-22/23, `23-defect-register.md` #12, MOD-04 Slice B PDF patterns · **Status:** IMPLEMENTED + TESTED · **Date:** 2026-12-06

# US-012 — Service Report PDF (implementation record)

## What landed

| Area | Change |
|---|---|
| Snapshot | `_ensure_service_report` (tickets service) now enriches the immutable snapshot at completion: problem (`ticket.summary`), job status, started/completed times, engineer name, checklist from the service type, equipment make/model/serial/asset/warranty, centre code/GSTIN/address lines, and materials enriched with code+name. Legacy snapshots render via fallbacks (live centre lookup only for address/GSTIN when absent) |
| Renderer | `integrations/pdf/service_report.py` (reportlab, pattern shared with quotations): Appendix-I layout — seller header, report meta, customer, equipment, problem, observations/checklist, action, parts table, customer verification, signature/stamp block; template `service-report-v1-2026-12-06` stamped in metadata, footer and DB. Signature note states verification-code acceptance is evidence, not a legally valid e-signature (TAC-4) |
| Lifecycle | Migration `0012`: `pdf_status` (not_generated/pending/ready), storage key, SHA-256, template version, error code, generated-at; signed-copy columns (`signed_storage_key/sha256/uploaded_by/uploaded_at`). Generation is best-effort at completion (`try_generate_service_report_pdf`): failure leaves the report `pending` with an error code and never fails completion (US-012 degradation); `POST /v1/tickets/{id}/service-report/pdf` regenerates strictly (`502 PDF_FAILED`), idempotent, audited |
| Download | `GET /v1/tickets/{ticket_id}/service-report/pdf`: view-scoped; 307 to signed URL (S3) or streamed bytes (local adapter), `409 PDF_NOT_READY` until ready |
| Signed copy | `POST /v1/tickets/{ticket_id}/service-report/signed-copy` reuses the attachment evidence pipeline (size cap, AV/CDR, dedupe) via `add_attachment(..., allow_completed_ticket=True)` — the bypass is explicit and scoped to this endpoint because signed copies are inherently post-completion; link recorded with audit. `GET .../signed-copy` streams/redirects the stored bytes (post-pipeline SHA is the integrity reference) |
| Dashboard | Ticket detail gains a Service report panel: number/template/generated/signed-copy metadata, Download PDF (BFF proxy route `/api/service-reports/[ticketId]/pdf`), Regenerate action, signed-copy download proxy + multipart upload action. Android viewer deferred (recorded deviation; API is ready for it) |
| Contracts | +5 CMP operations (88 total, snapshot/contracts/registry regenerated; strict PASS 0/0) |

**Verification 2026-12-06:** backend **265 passed** (261 prior + 4 new in `tests/test_service_report_pdf.py`: completion auto-generation + streamed download + snapshot enrichment, pre-completion 404, renderer-failure pending→regenerate recovery, signed-copy upload/download with pipeline SHA); `scripts/tests` **131 passed**; OpenAPI strict PASS after regeneration; backend boundary unchanged (same 4 pre-existing — PDF lifecycle lives in `tickets.py` on its existing audit edge); dashboard boundary PASS; dashboard production build PASS, vitest 15 passed, lint clean.

**Still open:** D-03 approved Appendix-I template sign-off (layout swap = template version bump, issued PDFs keep their stamped version), report reissue/versioning workflow beyond regeneration (manager amendments are US-013 scope), Android in-app PDF viewing (landed in the Android follow-ons below).

## Android follow-on (2026-12-09)

Closes the Android deferrals for US-012 — first the in-app viewer (recorded with US-013 in `30-us013-close-job-outcomes.md`), then signed-copy upload:

- **Viewer:** `ServiceReportScreen` (ticket detail → View service report): report/PDF metadata, Generate PDF when not ready, PDF bytes downloaded via the shared OkHttp client and rendered page-by-page with the framework `PdfRenderer`, "Open in PDF app" FileProvider fallback.
- **Signed-copy upload:** document picker (`OpenDocument`, images + PDF) → cache copy preserving extension → `POST /v1/tickets/{id}/service-report/signed-copy` multipart through the same evidence pipeline (AV/CDR/dedupe, `allow_completed_ticket` server-side). Replace semantics match the dashboard. Backend problem detail (scanner/CDR refusals) surfaces verbatim.

**Verification 2026-12-09:** Android `:app:testDebugUnitTest` **54 passed** (upload MIME-by-extension cases) and `:app:assembleDebug` **BUILD SUCCESSFUL**; no backend/contract changes.
