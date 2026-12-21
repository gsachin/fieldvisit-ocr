---
name: completion-service-reports
description: Use when working on or auditing ticket lifecycle decisions, completion/job outcome, verification codes, feedback, evidence, service report PDF generation/download, signed-copy upload/download, amendment and version history in Anita Field Service.
---

# Ticket Completion & Service Reports

Covers service ticket lifecycle, decisions, completion gates/outcomes, verification codes, feedback, evidence attachments, and service report generation/signed copy/amend/versions. Backend: `backend/app/api/v1/tickets.py`, `backend/app/services/tickets.py`, `backend/app/services/service_reports.py` (verify path), `backend/app/services/verification.py`, `backend/app/api_schemas/tickets.py`. Dashboard: `dashboard/app/(app)/tickets/**`, `dashboard/app/api/service-reports/[ticketId]/{pdf,signed-copy}/route.ts`, `dashboard/components/TicketDecisionForm.tsx`, `dashboard/domain/types.ts`.

## 1. Ticket route map (`backend/app/api/v1/tickets.py`, verified 2026-12-19)

| Route | Behaviour / gate |
|---|---|
| `POST /v1/tickets` | Create ticket; `pending_approval` unless service type doesn't require approval (then `approved`). `require_client`/actor-resolved role. |
| `GET /v1/tickets` | List: query `status`, `centre_id`, `limit` (max 200), `cursor`. Scoped for app users (own; approvers see team/assigned manager — verify `_ensure_view`/list scope); **unrestricted for `auth.kind == "service"`** (BFF). |
| `GET /v1/tickets/{id}` | Detail (events, materials, attachments, equipment, verification, service report summary). |
| `PATCH /v1/tickets/{id}/status` | Rejects direct `completed` and illegal transitions; assignment/reassignment endpoint does not exist. |
| `POST /v1/tickets/{id}/decision` | approve/reject/return. `TicketDecision.comment` optional; server does NOT require a comment on reject/return (dashboard action requires it client/action-side only for reject/return? verify `TicketDecisionForm.tsx` + `actions.ts`). |
| `GET/POST /v1/tickets/{id}/attachments` | Evidence upload/list (`TICKET_ATTACHMENT_KINDS`: material slip, completion evidence, other) |
| `GET/POST /v1/tickets/{id}/materials` | Ticket material usage |
| `GET /v1/tickets/{id}/verification`, `POST .../verification`, `POST .../verify-code` | Verification issue/verify; rate limits (`limiter.hit`, in-memory) → 429 `VERIFICATION_RATE_LIMITED` |
| `POST /v1/tickets/{id}/complete` | Completion with outcome (`complete`, `incomplete`, `under_observation`, `parts_awaited`), completion notes, optional reason/follow-up. Completion gates in `test_completion.py`/`test_completion_gates.py`. |
| `GET /v1/tickets/{id}/service-report` | `ServiceReportOut` — report number/version/pdf status/signed copy metadata. Contract has **no signatures, replacement photos or missing-evidence fields**. |
| `POST /v1/tickets/{id}/service-report/pdf` | Generate/regenerate PDF |
| `GET /v1/tickets/{id}/service-report/pdf` | Download PDF |
| `POST /v1/tickets/{id}/service-report/signed-copy` | Upload signed copy (201) |
| `GET /v1/tickets/{id}/service-report/signed-copy` | Download signed copy |
| `POST /v1/tickets/{id}/service-report/amend` | Amend service report (new version) |
| `GET /v1/tickets/{id}/service-report/versions` | `ServiceReportVersionOut` list |
| `POST /v1/tickets/{id}/feedback` | Engineer/user feedback |

Check exact service method names, idempotency usage and role checks before changes. Known defect register entries: #10 (ticket evidence upload after completed/cancelled/rejected allowed — check current status in `23-defect-register.md` §6–§8 before re-filing).

## 2. Dashboard surfaces (live)

- `/tickets` (gate `TICKET_APPROVER_ROLES` = reporting_manager, system_admin): tabs pending_approval/approved/in_progress/completed/all; parses `listQuerySchema` but **forwards only `status` and `limit`** (default 100) — drops `q`/`cursor`; no pagination controls. 
- `/tickets/[id]`: centre, equipment, nameplate photo, identifiers, timeline, materials/evidence/feedback read-only, history, Service Report panel (generate/regenerate/download PDF, upload signed copy, download signed copy, amend form, report number/version/PDF status) and `TicketDecisionForm` for `pending_approval`.
- Backend APIs with **no dashboard UI**: `PATCH /status`, `POST /materials`, `POST /attachments`, `POST /feedback`, `POST /verification`, `POST /verify-code`, `POST /complete` (job outcome not settable in dashboard; detail displays outcome if present only), `GET /service-report/versions` (no versions UI), no assignment.
- Attachment/service-report download proxies (`/api/attachments/[id]`, `/api/service-reports/[ticketId]/{pdf,signed-copy}`) check only `getSession()` and do not forward actor; backend sees service context and skips record-level ownership checks (DISC-032 / T-03 / audit AUD-02). Material image proxy checks session and forwards phone.

## 3. Business/audit questions

1. Is a reject/return comment required by product? Centre change-request return requires server-side comment; ticket decision does not — inconsistency to rectify (see PO addendum).
2. Who completes a ticket and sets job outcome? Is Android-only completion acceptable for dashboard operations, or should ops be able to record outcome/override?
3. Evidence immutability after completion: is upload-after-terminal state blocked? (Defect #10.)
4. Service report content: BRD/LLD expectations for signatures/photos/missing-evidence fields are absent from `ServiceReportOut`; confirm whether this is scope deferral or missing backend contract.
5. Version history: is `ServiceReportVersionOut` reachable? Does amendment require reason/role? Check `services` and tests `test_service_report_pdf.py`, `test_service_report_retention.py`.
6. Verification: rate limits are single-process in-memory (`verification_ticket_limiter` etc.) — production note in code says move to Redis/gateway. Check rate-limit config and `test_rate_limit.py`.
7. Role leakage: `master_data_admin` is in `APPROVER_ROLES` (queue/commercial/centres) but not `TICKET_APPROVER_ROLES`; commercial register links to `/tickets/[id]` dead-end for that role. Also defect #9 (ticket authorization master_data_admin/team scope) — verify against current code before reporting.

## 4. Tests

Backend from `backend/`: `pytest -q tests/test_tickets.py tests/test_completion.py tests/test_completion_gates.py tests/test_close_job_outcomes.py tests/test_service_report_pdf.py tests/test_service_report_retention.py tests/test_rate_limit.py`.

Dashboard from `dashboard/`: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

Contract checks: `python3 scripts/check_openapi_contract.py --strict`, `python3 scripts/check_api_contract_registry.py`.
