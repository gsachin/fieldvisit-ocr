> **Lens:** BA (Part A) · TPO + Architect (Part B) · **Inputs:** BRD v2.2 §6.9.1/§7.9/§7.10/§9, `04-coverage-gap-analysis.md`, `05-modularization.md`, `09-microservices-architecture.md` · **Engagement:** Brownfield · **Defines:** TRD-21 … TRD-28

# Completion, Verification & Reports — MOD-05

## Part A — Module BRD [Lens: BA]

### A.1 Module objectives

Close a visit only when the evidence, approvals and customer verification are complete; issue a service report that matches Anita's format; keep a history of every visit against the equipment. The module owns the completion gate, verification code, service report and feedback; it does not own ticket assignment or material approvals (MOD-02/MOD-03).

### A.2 Scoped requirements

| BRD group | Requirement IDs | What this module must deliver |
|---|---|---|
| BRD-08 | FR-027 | Customer-held six-digit code; bound to ticket/centre/expiry; hashed; attempt-limited; never shown to the engineer before entry |
| BRD-08 | FR-028 | Completion gate: job status Complete, notes, service report, replacement photos, material approvals, manager approval, customer verification; explain each outstanding item |
| BRD-08 | FR-062 | Upload service report and replacement photos as completion evidence; separate from general visit photos |
| BRD-08 | FR-063 | Service Report PDF with Service Report No., Ticket ID, CRM IDs, customer/equipment/contract/SW details, problem, observations/checklist, action, parts/serials, job status/reason, start/end, signatures/stamp; stored and downloadable |
| BRD-08 | FR-064 | Explicit Close Job; run gate; require code; record outcome (Complete/Incomplete/Under Observation/Parts Awaited + reason); notify customer/manager; audit; no reversal without manager amendment |
| BRD-09 | FR-026 | Append each visit, purpose, work, materials, attachments, approval, completion to equipment history |
| BRD-09 | FR-029 | Feedback rating 1–5 + comment; thank-you/brochure to customer; visible to managers; never reopens the ticket |

Gaps addressed: `GAP-08` (service report), `GAP-15` (verification delivery/acknowledgement). Business rules: BR-07, BR-13, BR-18, BR-26, BR-27.

### A.3 Module business rules

- **BR-07** — customer verification is independent of manager and inventory approval; the code is hashed, attempt-limited and never shown to the engineer before entry.
- **BR-13** — Parts Awaited keeps the ticket open; Under Observation remains open until the follow-up date/outcome is recorded.
- **BR-18** — completion requires job status Complete, notes, service report, replacement photos, material decisions, required manager approval and customer verification; exceptions require a manager override with reason and audit.
- **BR-26** — Service Report No. is issued once per completed ticket; a reissue/correction keeps the number and adds a version.
- **BR-27** — Under Observation cannot close without an observation period, next check date and outcome.
- **Local rule CMP-01** — Close Job is idempotent per ticket; a replay returns the recorded outcome, never a second report.
- **Local rule CMP-02** — the service report is generated from the ticket snapshot at close; later ticket edits do not silently rewrite an issued report.
- **Local rule CMP-03** — verification codes are stored as HMAC hash only; raw codes never enter logs, events or audit payloads.

### A.4 Actors

| Actor | Interaction |
|---|---|
| Field engineer | Captures observations/photos, requests code, enters customer code, closes job, downloads report |
| Customer / service centre | Provides the six-digit code; signs/stamps the report |
| Reporting manager | Approves exceptions, amends a closed job with reason/audit |
| Service operations / QA | Reviews service-report compliance, feedback and history |
| Auditor | Reads gate decisions, code attempts, report versions and close audit |

### A.5 Module acceptance criteria

1. Close Job is blocked with a specific outstanding-item list until every gate condition is met.
2. A valid customer code completes; an invalid/expired/locked code returns the right result and allowed action without exposing the code.
3. A completed ticket produces exactly one Service Report No. and a downloadable PDF; a reissue adds a version without changing the number.
4. Closing is audited and not reversible without a manager amendment.
5. Equipment history shows every completed visit with materials, evidence and report link.

## Part B — Module TRD [Lens: TPO + Architect]

### TRD-21 — Completion gate evaluator

Serve FR-028/BR-18. A pure evaluator takes the ticket aggregate (status, notes, job_status, service_report_id, replacement photo attachment IDs, material transaction states, approval state, verification state, manager override) and returns `ready` plus an ordered `outstanding[]` with code, message and next action. The API never just says "not ready"; every item is actionable. Manager override requires a reason and role, writes an audit row, and is visible in the report. The evaluator is unit-tested for each missing item and combinations.

### TRD-22 — Service report model, numbering and versioning

Serve FR-063/BR-26. Add `service_reports` (id, report_number unique, ticket_id unique, version, status, ticket_snapshot JSONB, generated_at, pdf_attachment_id, signed_upload_id, customer_ack, signatures metadata). Numbering is a sequence (`SR-YYYY-######` or the D-03 approved format) issued once per completed ticket; a correction/reissue keeps the number and increments version, with a link to the prior version. The snapshot includes the Appendix I fields: customer, equipment, contract/SW, problem, observations, action, parts/serials, job status/reason, start/end, signatures/stamp. Sensitive data is not exposed in public catalogue output.

### TRD-23 — Service report PDF generation

Serve FR-063. Generate the report from the approved template and the ticket snapshot; store the PDF via DOC/S3; return a signed download URL. Replacements photos are separate attachments. If the customer provides a signed paper copy, upload it as `signed_upload_id` and keep the generated PDF as the system record. PDF p95 ≤ 5 s; queue for bursts; a failed PDF leaves the ticket completed with `report_pending` and a retry, never a lost completion.

### TRD-24 — Close Job state machine and outcomes

Serve FR-064/BR-13/BR-27/CMP-01. Close Job runs the gate, requires the customer code, records outcome (`Complete`, `Incomplete`, `Under Observation`, `Parts Awaited`) with the applicable reason, start/end times and actor, emits notifications and writes audit. Invalid transitions return 409 with current state. Parts Awaited/Under Observation keep the ticket open; a follow-up date is mandatory for Under Observation. A manager amendment after close creates an audit row and a report version, never an in-place rewrite. Close is idempotent per ticket.

### TRD-25 — Verification delivery, attempts and reissue

Serve FR-027/FR-067/GAP-15. Keep `verification_codes` as HMAC hash only with expiry and attempts. The code is delivered to the customer contact via a channel the engineer cannot see (SMS/WhatsApp/phone-to-service-desk per D-04); the API returns only a masked delivery status to the engineer, never the code. Attempt policy follows **signed ADR-013: 5 attempts**, expiry default 15 minutes; lock after max attempts; reissue resets attempts and invalidates the previous code; every issue/attempt/verify/reissue is audited without the raw code. The BR-19 3-vs-5 conflict is closed (`DR-20`): bridge BR-19, README, LLD, OpenAPI and contracts are aligned to 5. Rate-limit per ticket/IP; return `429` with `Retry-After`.

### TRD-26 — Feedback and equipment history

Serve FR-026/FR-029. Feedback is recorded once per completed ticket (rating 1–5, comment, channel, timestamp); it never changes ticket status. History is a projection over tickets, materials, reports and attachments by equipment; it is read-only and role-scoped. Thank-you/brochure delivery goes to the customer contact only via NTF; no internal recipient. Feedback visibility is manager/service-ops; no PII in events/logs.

### TRD-27 — CMP events, audit and contracts

Serve FR-033/FR-067 and the frozen registry. Publish `ticket.completed`, `report.generated`, `feedback.recorded` (already in the registry) with CloudEvents envelope; consumers NTF/TKT/RPT/DOC. `report.generated` includes the report ID/number, not the PDF bytes. Audit covers gate decisions, code issue/attempts/verify/reissue, close/amend, report generation/version and feedback. No verification code/token/signature in events. Contract changes are additive and pass the registry/snapshot/consumer tests.

### TRD-28 — NFRs, scale and degradation

| NFR | Target |
|---|---|
| Close/verify | p95 ≤ 500 ms; gate evaluation ≤ 100 ms |
| Report PDF | p95 ≤ 5 s; async retry on failure |
| Scale | 2,000 tickets/month, 500 users, 100k attachments/year, 5-year reports |
| Availability | 99.5% (NFR-06); close must not depend on NTF/provider availability |
| Consistency | strong within CMP; report snapshot immutable after issue |
| Degradation | if PDF/NTF down, ticket stays completed with `report_pending`/`delivery_pending`; code verification continues; operator alert |
| Observability | gate failures by reason, code lock/expiry, report latency, delivery failures, feedback rate |
| Security | HMAC code, role-gated close/amend, no raw code in logs/events, signature images access-controlled |

### B.1 Technical constraints

FastAPI/Python, SQLAlchemy/PostgreSQL, Alembic; existing verification service, completion gate and feedback fields; PDF via the approved template; DOC/S3 for reports/photos; NTF for delivery. `REC-08` (notification stub) applies. No legally valid e-signature; a signature image/stamp may be attached (BRD §4.2).

### B.2 APIs / interfaces

| Name | Direction | Style | Contract | AuthN/Z |
|---|---|---|---|---|
| `GET/POST /v1/tickets/{id}/verification` | exposed | REST | issue/status (masked) | `cmp:verify` |
| `POST /v1/tickets/{id}/verify-code` | exposed | REST | verify code | `cmp:verify` |
| `GET /v1/tickets/{id}/completion` | exposed | REST | gate/outstanding items | `tkt:read`/`cmp:verify` |
| `POST /v1/tickets/{id}/close` | exposed | REST | close outcome | `cmp:complete` |
| `GET /v1/tickets/{id}/service-report` | exposed | REST | report metadata/download | `cmp:read` |
| `GET /v1/service-reports/{id}` | exposed | REST | report/version | `cmp:read` |
| `POST /v1/tickets/{id}/feedback` | exposed | REST | feedback once | `tkt:write` |
| `GET /v1/equipment/{id}/history` | exposed | REST | history projection | `tkt:read` |
| `ticket.completed`/`report.generated`/`feedback.recorded` | published | event | CloudEvents v1 | producer CMP |

### B.3 Data model

```mermaid
erDiagram
  TICKETS ||--o| VERIFICATION_CODES : verifies
  TICKETS ||--o| SERVICE_REPORTS : closes_with
  SERVICE_REPORTS ||--o{ SERVICE_REPORT_VERSIONS : versions
  TICKETS ||--o{ FEEDBACK : receives
  SERVICE_REPORTS {
    uuid id PK
    string report_number UK
    uuid ticket_id FK
    int version
    string status
    jsonb ticket_snapshot
  }
  VERIFICATION_CODES {
    uuid ticket_id PK
    string code_hash
    int attempts
    int max_attempts
    datetime expires_at
    string result
  }
```

### B.4 Edge cases and error handling

| Case | Behaviour |
|---|---|
| Missing service report/photo/approval | Gate returns ordered `outstanding[]` with next action; close blocked |
| Job status not Complete | 409 `JOB_NOT_COMPLETE`; no code prompt |
| Code expired | `expired` + `issue_new_code`; no close |
| Code locked | `locked` + `issue_new_code`; reissue resets attempts |
| Code reissue race | One active code per ticket; previous invalidated atomically |
| Under Observation without follow-up | 409 `FOLLOW_UP_REQUIRED`; next check date mandatory |
| Parts Awaited | Ticket stays open; completion blocked until resolved/converted |
| PDF failure | Completed + `report_pending`; retry; no duplicate report number |
| Close replay | Returns recorded outcome; no duplicate report/event |
| Manager amendment | New report version + audit; original retained |
| Signature/stamp missing | Gate warns/blocks per D-03/template; uploaded signed copy accepted |

### B.5 Tech stack choices

Reuse the existing verification service (HMAC, expiry, attempts) and ticket completion gate; add service-report tables/API/PDF as net-new. PDF generation in CMP behind a queue; file storage in DOC/S3; delivery in NTF. Runner-up was generating the report in the dashboard (rejected: the report must be the system record at close, not a client rendering).

### B.6 Tech debt accepted

- PDF generation synchronous behind a queue for the first release; revisit at 2× load.
- Signature image/stamp is evidence, not a legally valid e-signature (BRD §4.2).
- No report template editor in R1.2; templates are versioned files approved by D-03.
- Feedback delivery uses the same NTF stub until notification delivery lands; the data is captured regardless.

## TPO Buildability Sign-off [Lens: TPO]

**TPO sign-off: buildable against Part A.** Risks: the completion gate is the last line of defence — mitigate with a pure evaluator and exhaustive tests; verification delivery depends on D-04/provider (GAP-15) — mitigate with a masked status and service-desk fallback; report snapshot/versioning is a correctness risk — mitigate with immutable snapshots and version links. No blocker for R1.2.
