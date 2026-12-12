> **Lens:** Backend + NTF · **Inputs:** BR-22, R-06, D-04 delivery scope · **Status:** IMPLEMENTED + TESTED · **Date:** 2026-12-12

# R-06 — Notification template coverage

## What landed

| Area | Change |
|---|---|
| Registry | `backend/app/integrations/notifications/templates.py` holds the reviewed SMS copy for every enqueued key: verification (customer/ready), ticket status/approval/completion/outcome, material pending/approved/rejected, centre proposal approved/rejected/returned/pending, feedback thanks and brochure |
| Provider support | Both the log provider and the HTTP SMS adapter advertise `supported_templates = set(MESSAGE_TEMPLATES)` |
| Dispatcher | Verification rows keep the decrypt/expiry/purge path; generic rows skip the code/verification checks and render from the outbox payload. Failures keep the bounded retry/backoff and terminal-failure behaviour |
| Enqueue guard | `notifications.enqueue` raises for an unknown template key, so a new call site cannot silently create a row no dispatcher can render |
| Stuck-row report | `notifications.unsupported_pending(db, provider)` groups pending rows whose template the provider cannot dispatch |
| Rendering | Missing/None placeholders render blank instead of failing the send; the HTTP adapter sends the full payload as variables |

## Legacy stuck rows — policy

Rows written before this change with an unsupported key are **not deleted automatically**. They are surfaced by `unsupported_pending`; an operator closes them as `failed` with `TEMPLATE_UNSUPPORTED` once the copy/decision is confirmed. No purge job is added in this slice.

## Verification (2026-12-12)

- `backend/tests/test_notification_coverage.py` — 6 tests: every registered generic template dispatches; every `TicketStatus`/`ChangeRequestStatus` dynamic key exists; unknown enqueue rejected; legacy rows reported not deleted; HTTP adapter renders both code and generic templates; missing optional values render blank.
- Existing verification-delivery and SMS-provider tests updated only where the old assertion assumed the provider supported **one** template (now it sends the other queued ticket notifications too); the verification message, code, purge and delivery-status assertions are unchanged and still specific.
- Full backend suite **309 passed**; `scripts/tests` **131 passed**; OpenAPI strict PASS (81/99/138, 0/0).
- Real provider/DLT registration remains PD-11 operational work; dispatchability is proven with the log provider and the HTTP adapter contract.
