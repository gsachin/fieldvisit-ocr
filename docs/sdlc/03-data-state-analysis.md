> **Lens:** BA (Part A) / BA + TPO (Part B) · **Decided by:** BA, gated by TPO on workaround feasibility · **Inputs:** `00-product-intent.md`, `01-brd.md`, `02-use-cases-workflows.md`, LLD §3, BRD §9 · **Engagement:** Brownfield · **Defines:** DAT-01 … DAT-18, DG-01 … DG-10, SM-01 … SM-03

# Data & State Analysis — Anita Field Service (R1.2)

## Part A — Data Reality

### A.1 Data Inventory

| ID | Data | Source | Owner | Required? | Availability | Quality | Freshness | Trust |
|---|---|---|---|---|---|---|---|---|
| DAT-01 | Users/roles/teams | Code-observed: `users`, `roles`, `teams` | IAM | Yes | Complete for pilot | High | real-time | trusted |
| DAT-02 | Addresses | Code-observed: `addresses`; geocoder | MST | Yes | Partial for new centres | Medium | at capture | user-entered |
| DAT-03 | Centres/CRM IDs | Code-observed: `centres`; CRM extract | MST | Yes | Import required | Medium | import + change request | trusted after approval |
| DAT-04 | Models/product catalogue | Code-observed: `models` | MST | Yes | Partial | Medium | import | trusted |
| DAT-05 | Equipment/installed base | Code-observed: `equipment` | MST | Yes | Import required | Medium | import/visit | trusted |
| DAT-06 | Submissions/OCR | Code-observed: `submissions` | SUB | Yes | Complete | Medium | real-time | user-entered |
| DAT-07 | Attachments/evidence | Code-observed: `attachments`; DOC/S3 | DOC | Yes | Complete | High | real-time | trusted with AV |
| DAT-08 | Service types/approval rules | Code-observed: `service_types`, `approval_rules` | TKT | Yes | Partial (rules no CRUD) | Medium | config | trusted |
| DAT-09 | Tickets/events | Code-observed: `tickets`, `ticket_events` | TKT | Yes | Complete | High | real-time | trusted |
| DAT-10 | Materials/part master | Code-observed: `materials` | INV | Yes | Partial (price/GST/HSN missing) | Medium | import/change | user-entered |
| DAT-11 | Inventory ledger/holds | Code-observed: `inventory_transactions`; holds planned | INV | Yes | Partial | Medium | real-time | trusted on approval |
| DAT-12 | Verification codes | Code-observed: `verification_codes` | CMP | Yes | Complete | High | real-time | hashed |
| DAT-13 | Quotations/lines | Planned `COM` | COM | Yes | Missing | — | real-time | user-entered |
| DAT-14 | Customer POs/lines | Planned `COM` | COM | Yes | Missing | — | real-time | user-entered |
| DAT-15 | Service reports | Planned `CMP` | CMP | Yes | Missing | — | at close | trusted snapshot |
| DAT-16 | Audit/idempotency | Code-observed: `audit_log`, `idempotency_keys` | AUD | Yes | Complete | High | real-time | immutable |
| DAT-17 | Notifications/templates | Code-observed: `notifications_outbox` | NTF | Yes | Partial (no dispatcher) | Medium | real-time | queued |
| DAT-18 | Import/report/catalogue jobs | Planned `RPT`/import batch | RPT/MST | Yes | Missing | — | batch | audited |

### A.2 Load & Capacity Model

| Core flow (WF-xx) | Peak QPS | Peak : average | 12-month growth | Evidence |
|---|---:|---:|---:|---|
| WF-01 field visit writes | 0.05 | 10:1 | 2× | Derived: 2k tickets/month ÷ 22 days ÷ 8h; burst 10× |
| WF-02 quote/release writes | 0.02 | 10:1 | 3× | Derived from R1.2 quote share |
| WF-03 inventory writes | 0.05 | 10:1 | 2× | Derived from material lines per ticket |
| Dashboard/register reads | 5 | 5:1 | 2× | Derived: 500 users, peak browse |
| Notifications/events | 0.1 | 20:1 | 2× | Derived: 3k events/day; burst |
| Evidence uploads | 0.02 | 10:1 | 2× | Derived: 100k attachments/year |

**Per-asset scale profile**

| Asset | Volume | Velocity | Access pattern | Consistency needed |
|---|---|---|---|---|
| Tickets | 2k/month, 5-year retention | 0.05 writes/s peak | write + queue reads | strong on status |
| Inventory ledger | 20k rows/year | 0.05 writes/s peak | append + balance reads | strong per material/location |
| Materials | 1.5k parts | low | read-heavy, cached | strong on price/GST |
| Quotations/POs | 1k/year | 0.02 writes/s peak | write + register reads | strong within COM |
| Attachments | 100k/year, 10 MiB cap | 0.02/s | object storage | eventual metadata |
| Audit | 500k rows/year | 0.1/s | append/read | immutable |

### A.3 Completeness Classification

- **Partially available:** DAT-02 (address quality), DAT-03/05 (import required), DAT-08 (approval rules), DAT-10 (commercial fields), DAT-11 (serials/holds), DAT-17 (dispatcher).
- **Missing:** DAT-13/14/15/18 (R1.2 net-new).
- **Complete/trusted:** DAT-01/06/07/09/12/16.
- **Consequence:** quotations cannot be issued without DAT-03 GSTIN and DAT-10 HSN/price; PO/release cannot be safe without DAT-13/14; completion cannot be compliant without DAT-15.

### A.4 Data Gap Decisions

| ID | Gap | Impact | Workaround | Decision |
|---|---|---|---|---|
| DG-01 | Customer GSTIN missing (DAT-03/13) | Cannot split tax/issue quote | Capture at quote; Draft until present | block (quote issue) |
| DG-02 | HSN/SAC missing on part (DAT-10) | Taxable line invalid | Import/require on master | block (taxable line) |
| DG-03 | Part serial missing (DAT-11) | Untraceable serialised part | Require serial for serialised parts | block (movement) |
| DG-04 | Free-text stock location (DAT-10/11) | Availability/reporting wrong | Backfill `legacy` location; master cleanup | derive + user-entered |
| DG-05 | Verification delivery channel unknown (DAT-12) | Code cannot reach customer | Service-desk fallback; D-04 | continue-without (fallback) |
| DG-06 | Customer PO document missing (DAT-14) | Release not commercially backed | Capture image; exception path | block (release) |
| DG-07 | Equipment CRM ID missing (DAT-05) | Weak asset identity | Import/user-entered; flag for cleanup | continue-without (flagged) |
| DG-08 | Service report signature/stamp missing (DAT-15) | Report non-compliant | Approved exception per D-03 | block (close) |
| DG-09 | Opening stock/price missing (DAT-10/18) | Pilot cannot start | Import dry-run + approval | block (pilot data) |
| DG-10 | Finance/ERP status unavailable (DAT-16) | Invoice/payment visibility | Manual status; D-06 | continue-without (pending) |

### A.5 Data Lineage

- Centre extract → change request → approved `centres`/`addresses` → tickets/quotations.
- Part extract → `materials` (price/GST/HSN) → quotation lines → release → `inventory_transactions`.
- Ticket → completion snapshot → `service_reports` → DOC/S3.
- Every governed write → `audit_log`; every write request → `idempotency_keys`.
- Notification request → `notifications_outbox` → NTF provider (dispatcher pending).

## Part B — Entity Lifecycle & State Analysis

### B.1 Key Entities

| Entity | Owned by | States | SM |
|---|---|---|---|
| Ticket | MOD-02 | draft, submitted, pending_approval, approved, in_progress, awaiting_information, completed, rejected, cancelled | SM-01 |
| Quotation | MOD-04 | Draft, Issued, Accepted, Rejected, Expired | SM-02 |
| Inventory transaction | MOD-03 | proposed, approved, rejected, reversed | SM-03 |

### SM-01 — Ticket lifecycle

1. **Created by:** UC-03, actors engineer/manager.
2. **States:** draft → submitted → pending_approval → approved → in_progress → completed; awaiting_information/rejected/cancelled as branches.
3. **Who transitions:** engineer (submit/start), manager (approve/reject/return), system (complete gate).
4. **Legal:** as drawn; **illegal:** completed → in_progress without manager amendment; cancelled → any.
5. **Repeatable:** submit/approve idempotent by request key.
6. **Concurrent:** reject vs approve → first decision wins; second gets 409.
7. **Halfway stop:** in_progress persists; draft survives offline restart.
8. **Resume:** from draft/awaiting_information/approved.
9. **Cancel:** before completion by manager, with reason/audit.
10. **Timeout:** approval ageing alerts; no silent auto-approve.

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> submitted: submit
  submitted --> pending_approval: route
  pending_approval --> approved: approve
  pending_approval --> rejected: reject
  pending_approval --> awaiting_information: return
  awaiting_information --> submitted: resubmit
  approved --> in_progress: start
  in_progress --> completed: close gate
  in_progress --> awaiting_information: parts/info
  draft --> cancelled: cancel
  approved --> cancelled: cancel
  completed --> [*]
  rejected --> [*]
  cancelled --> [*]
```

### SM-02 — Quotation lifecycle

1. **Created by:** UC-06, engineer.
2. **States:** Draft → Issued → Accepted/Rejected/Expired.
3. **Who transitions:** engineer (Draft/Issue), customer/manager (Accept/Reject), system (Expire).
4. **Legal:** as drawn; **illegal:** Draft → Accepted; Expired → Issued without new version.
5. **Repeatable:** issue idempotent; accept/reject once.
6. **Concurrent:** accept vs reject → first wins; second 409.
7. **Halfway stop:** Draft persists; Issued PDF may be pending.
8. **Resume:** Draft edit; Issued resend/PDF retry.
9. **Cancel:** not applicable after issue; Expired is system/customer action.
10. **Timeout:** validity date → Expired; no auto-accept.

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Issued: issue
  Issued --> Accepted: accept
  Issued --> Rejected: reject
  Issued --> Expired: validity
  Draft --> [*]
  Accepted --> [*]
  Rejected --> [*]
  Expired --> [*]
```

### SM-03 — Inventory transaction lifecycle

1. **Created by:** UC-05, engineer propose.
2. **States:** proposed → approved/rejected; approved → reversed (compensating row).
3. **Who transitions:** inventory user approves/rejects; system creates reversal.
4. **Legal:** as drawn; **illegal:** proposed → reversed; approved edit/delete.
5. **Repeatable:** approval idempotent by transaction ID.
6. **Concurrent:** two approvals → one wins; negative stock check under lock.
7. **Halfway stop:** proposed remains; ledger unchanged.
8. **Resume:** proposed can be re-approved/rejected; approved reversal creates new row.
9. **Cancel:** reject proposed; approved reversal with reason.
10. **Timeout:** proposed lines age; hold expiry releases quantity.

```mermaid
stateDiagram-v2
  [*] --> proposed
  proposed --> approved: approve
  proposed --> rejected: reject
  approved --> reversed: reverse/compensate
  rejected --> [*]
  reversed --> [*]
  approved --> [*]
```

### B.3 Partial Completion Matrix

| Failure point | State after | Resumable? | Compensation | Retry |
|---|---|---|---|---|
| Ticket submitted, approval pending | pending_approval (SM-01) | yes | none | manager decision |
| Material proposed, approval pending | proposed (SM-03), stock unchanged | yes | reject/release hold | inventory decision |
| Quote issued, PDF/email failed | Issued (SM-02), pdf/delivery pending | yes | none | retry |
| Completion recorded, report PDF failed | completed, report_pending | yes | none | report retry |
| Attachment upload failed | prior state unchanged | yes | none | re-upload with SHA |
