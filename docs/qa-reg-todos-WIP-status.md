# QA regression TODO WIP status

**Last updated:** 2026-12-23  
**Tracker:** Session TODO database; stable IDs and work breakdown are recorded in [qa-reg-todos.md](./qa-reg-todos.md).  
**Application-code changes:** None in this WIP snapshot.

## Status summary

| Measure | Current |
|---|---:|
| Total TODOs | 151 |
| Done | 2 |
| In progress | 0 |
| Pending | 149 |
| Dependency edges | 275 |
| Broken dependencies / cycles | 0 / 0 |

`qa-baseline-564` is done for **source indexing only**. It confirms 564 unique IDs, all mapped to 12 solution groups, with the priority/D/V totals and source acceptance/validation fields recorded. The separate current-HEAD review of AUD-01/02/03/04/07/17 is also complete; it does not close any of the 564 source items or authorize implementation.

## Current-HEAD audit — `55cb443`

The audit snapshot was based on `e7bd264`; the following findings were rechecked against current code. Severity labels for remaining findings are the prior audit's provisional ratings and still need Product Owner release-scope triage.

| Finding | Current disposition | Evidence and QA impact |
|---|---|---|
| AUD-01 | **Corrected at current HEAD** | The BFF defaults to workload identity and forwards the acting user; backend `require_actor` fails closed without an actor. `test_mw13_security.py` verifies identical record scope across user JWT, service-key actor, and workload actor for tickets, change requests, centres, reports/exports, and commercial register. See [bff-identity.ts](../dashboard/infrastructure/bff-identity.ts), [deps.py](../backend/app/api/deps.py), and [test_mw13_security.py](../backend/tests/test_mw13_security.py). Do not re-file fixed defect-register #9/#36/#38. |
| AUD-02 | **Corrected at current HEAD** | Attachment and service-report proxies now check session/role, forward the actor, and return private/no-store/nosniff headers. The backend regression test checks attachment owner vs. other-user access and headers, plus service-report record scope; dashboard API tests check actor forwarding. See [attachment proxy](<../dashboard/app/api/attachments/[id]/route.ts>), [service-report PDF proxy](<../dashboard/app/api/service-reports/[ticketId]/pdf/route.ts>), [api.ts](../dashboard/infrastructure/api.ts), [test_mw13_security.py](../backend/tests/test_mw13_security.py), and [api.test.ts](../dashboard/infrastructure/api.test.ts). |
| AUD-03 | **Corrected at current HEAD** | Navigation is role-filtered through `visibleNavLinks`; direct page role guards remain in place. The targeted dashboard role/navigation tests passed. See [access.ts](../dashboard/domain/access.ts), [NavLinks.tsx](../dashboard/components/NavLinks.tsx), and [access.test.ts](../dashboard/domain/access.test.ts). |
| AUD-04 | **Still partial — High (prior rating; scope triage pending)** | The commercial register and approvals views link rows to `/tickets/{id}`. `master_data_admin` can open Commercial (`APPROVER_ROLES`) but cannot open ticket detail (`TICKET_APPROVER_ROLES` excludes that role), so those row links still dead-end. See [commercial register](<../dashboard/app/(app)/commercial/page.tsx>), [commercial approvals](<../dashboard/app/(app)/commercial/approvals/page.tsx>), [access.ts](../dashboard/domain/access.ts), and [ticket detail](<../dashboard/app/(app)/tickets/[id]/page.tsx>). |
| AUD-07 | **Still partial — Medium (prior rating)** | Ticket decision `comment` is optional in the API schema and the service accepts blank reject/return comments. Commercial approval `reason` is also optional and blank values are stored as `None`. Centre returns and inventory transaction rejects do enforce a reason, so enforcement remains inconsistent. See [tickets.py schema](../backend/app/api_schemas/tickets.py), [ticket decision service](../backend/app/services/tickets.py), [commercial.py schema](../backend/app/api_schemas/commercial.py), [commercial approval service](../backend/app/services/commercial.py), [centres.py service](../backend/app/services/centres.py), and [inventory.py service](../backend/app/services/inventory.py). This remains a PO addendum release blocker for in-scope reject/return operations until the server-side rule and audit reason are fixed or formally dispositioned. |
| AUD-17 | **Partially corrected — High (prior rating)** | The audit viewer/export now exist in the dashboard and backend. The 30-minute idle timeout still is not enforced: `SESSION_IDLE_SECONDS` is only defined in session policy, while `getSession` verifies the token without tracking last activity or idle expiry. See [audit page](<../dashboard/app/(app)/audit/page.tsx>), [audit API](../backend/app/api/v1/audit.py), [session-policy.ts](../dashboard/infrastructure/session-policy.ts), and [auth.ts](../dashboard/infrastructure/auth.ts). Idle expiry remains a PO addendum release blocker. |

### Focused verification

- Backend: `backend\.venv\Scripts\python.exe -m pytest tests/test_mw13_security.py tests/test_tickets.py tests/test_mw14_audit_viewer_export.py tests/test_mw17_reject_reasons.py -q` — **28 passed**.
- Dashboard (from `dashboard/`): `npm test -- infrastructure/bff-identity.test.ts infrastructure/api.test.ts infrastructure/session-policy.test.ts domain/access.test.ts` — **36 passed**.
- The fresh second pass re-read the cited routes, schemas, services, role sets, and tests to try to falsify each disposition. No application code was changed. These are focused tests/static traces, not a full-suite, browser/UAT, production identity-provider, or PostgreSQL concurrency certification.

## Next executable work

The following 12 TODOs are ready. Group verification can proceed in parallel; the current-HEAD release review is complete.

| TODO | Status | Accountable role | Immediate deliverable |
|---|---|---|---|
| `g01-verify` | pending | QA lead | Current-code evidence for every G01 item and independent second pass. |
| `g04-verify` | pending | QA lead | Current-code evidence for every G04 item and independent second pass. |
| `g05-verify` | pending | QA lead | Current-code evidence for every G05 item and independent second pass. |
| `g06-verify` | pending | QA lead | Current-code evidence for every G06 item and independent second pass. |
| `g07-verify` | pending | QA lead | Current-code evidence for every G07 item and independent second pass. |
| `g08-verify` | pending | QA lead | Current-code evidence for every G08 item and independent second pass. |
| `g09-verify` | pending | QA lead | Current-code evidence for every G09 item, especially the PostgreSQL locking report, and independent second pass. |
| `g10-verify` | pending | QA lead | Current-code evidence for every G10 item, including equipment API scope, and independent second pass. |
| `g11-verify` | pending | QA lead | Current-code evidence for every G11 item and independent second pass. |
| `g12-verify` | pending | QA lead | Current-code evidence for every G12 item and independent second pass. |
| `g13-verify` | pending | QA lead | Current-code evidence for every G13 item and independent second pass. |
| `g14-verify` | pending | QA lead | Current-code evidence for every G14 item and independent second pass. |

No P0 triage, product decision, design approval, implementation, UAT, or release sign-off is complete.

## Release status

- **R1.1:** Not approved or release-ready. The BRD scope is DB-01/02/07–13/20/21; `r1-scope-signoff` must record the committed item IDs and exclusions.
- **Known release blockers:** Current-HEAD review clears AUD-01/02 and AUD-03 for the traced routes; AUD-07 and the idle-expiry portion of AUD-17 remain open. AUD-04 also remains a dead-link/role mismatch; Product Owner scope sign-off must determine whether it blocks R1.1 or a later train. The audit-viewer portion of AUD-17 is implemented.
- **R1.1 decisions:** DEC-02, DEC-03 and DEC-05 plus the centre-approval decisions RM-007/RM-013 must be recorded before the integrated design gate.
- **R1.2/R2/R3:** Remain separate. Their open tasks do not automatically block R1.1.
- **P0:** All 74 source P0s await reproduction and Product Owner/QA disposition. The source mixes QA-written, consolidator-proposed, and cross-report-retained priority provenance.
- **Full QA closure:** All 564 findings, 41 `[D]` decisions, 45 `[V]` verification-only items, group validations and cross-role regression remain open.

## Dependency and quality controls

- Group Gate 1 verification precedes each group's decisions/design.
- D items wait for source verification; dependent implementation waits for recorded decisions and Gate 4 approval.
- V items are regression-only unless reproduction fails.
- `qa-p0-triage` waits for verification in G04–G12. R1.1 scope does not wait for global P0 triage; it waits for its own signed-scope evidence.
- `r1-go-no-go` depends on R1.1 scope, UAT and deploy readiness—not completion of the full multi-release backlog.
- A database check found no missing dependency references or cycles.

## Work log

| Date | TODO / activity | Result |
|---|---|---|
| 2026-12-23 | `qa-baseline-564` source inventory | Done: 564 unique IDs; all source records mapped to 12 groups and include draft TRD/LLD, Acceptance, Validation and Record fields. |
| 2026-12-23 | Review of initial TODO hierarchy | Expanded to 151 tasks; added individual D tasks, P0 provenance/re-triage, R1.1 scope/design/UAT/go-no-go gates, and explicit item-level crosswalk/independent-review requirements. |
| 2026-12-23 | `r1-current-head-audit` at `55cb443` | Done: AUD-01/02/03 corrected; AUD-04 remains partial; AUD-07 remains partial; AUD-17 audit-viewer portion corrected but idle expiry remains. Reconciled fixed defects #9/#36/#38; focused backend 28/28 and dashboard 36/36 passed; fresh second pass completed. No app code changed. |

Update this file whenever a TODO status or release decision changes. Record evidence links and exact test commands in the relevant work-log row; do not mark a finding closed based only on a source-document claim.
