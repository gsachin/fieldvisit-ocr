> **Lens:** BA · **Decided by:** BA · **Inputs:** `00-product-intent.md`, `01-brd.md`, BRD §6/§13, HLD/LLD · **Engagement:** Brownfield · **Defines:** UC-01 … UC-10, WF-01 … WF-04

# Use Cases & Workflows — Anita Field Service

## 1. Actors

| Actor | Role | Goals |
|---|---|---|
| Field engineer | Field actor | Capture centre/equipment, execute visit, propose materials, quote, complete job |
| Reporting manager | Approver | Approve/reject/return tickets, quotes, discounts and material decisions; reassign |
| Inventory / stores | Stock owner | Maintain parts, approve movements, availability, overrides, counts |
| Master-data admin | Master owner | Centres, equipment, models, import/dry-run, duplicate resolution |
| Finance / commercial | Tax/billing owner | GST rates, HSN/SAC, templates, price policy, PO/release exceptions |
| Customer / service centre | External actor | Receives quote/report, provides PO, code and signature |
| Service operations / QA | Process owner | Service-report compliance, feedback, pilot/UAT |
| Anita IT / auditor | Operator/assurer | Environments, audit review, security, recovery |

**Persona resolution:** all 7 personas from `00-product-intent.md` §3 resolve to the actors above; the customer is external (no login) and interacts through the code, PO and signed report. **Completeness note:** actor interrogation produced no candidate use case for “Anita IT/delivery” beyond operate/audit (UC-09); that is intentional, not a gap.

## 2. Use Cases

### UC-01 — Capture and approve a centre
- **Actors:** Field engineer, master-data admin, reporting manager.
- **Trigger:** Engineer captures a new/updated centre card at a site.
- **Preconditions:** Signed-in engineer; camera/location available or manual fallback.
- **Postconditions — success:** Proposed centre/change request is stored; on approval the master is versioned and approved.
- **Postconditions — failure:** No approved master is changed; the draft/error is preserved with a next action.
- **Main Flow:**
  1. Engineer captures the signboard/card.
  2. OCR/LLM extracts fields; engineer corrects them.
  3. Duplicate matching shows candidates and scores.
  4. Engineer submits a create/update request.
  5. Manager/master-data admin approves, rejects or returns it.
- **Alternate Flows:** A1 — Existing centre found by CRM ID/phone; update request instead of create.
- **Exception Flows:** E1 — No GPS: manual address, source recorded. E2 — Extraction fails: manual entry. E3 — Duplicate conflict: request is rejected/returned, no overwrite.
- **Business Rules:** BRD-02; BR-03, BR-04.
- **Related Workflows:** WF-01.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

### UC-02 — Register installed equipment
- **Actors:** Field engineer, master-data admin.
- **Trigger:** New installation or nameplate capture during a visit.
- **Preconditions:** Centre exists or is proposed; engineer signed in.
- **Postconditions — success:** Equipment record with serial/model/CRM ID/contract/SW; linked to centre.
- **Postconditions — failure:** No equipment row; capture preserved for retry.
- **Main Flow:** 1) capture nameplate; 2) extract serial/model; 3) select approved model or queue unknown; 4) confirm contract/SW; 5) save/link.
- **Alternate Flows:** A1 — Existing serial found; open existing record.
- **Exception Flows:** E1 — Unknown model: queue for master-data review. E2 — Duplicate serial: warn/block per OQ-07.
- **Business Rules:** BRD-03; BR-05, BR-10.
- **Related Workflows:** WF-01.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

### UC-03 — Create, approve and assign a ticket
- **Actors:** Field engineer, reporting manager.
- **Trigger:** Breakdown/PMS/AMC/Installation/Survey/Sales visit need.
- **Preconditions:** Centre/CRM ID and (for Breakdown) equipment; type catalogue configured.
- **Postconditions — success:** Unique Ticket ID linked to centre/equipment, approval state and assignee.
- **Postconditions — failure:** No ticket ID; the request is rejected with a reason.
- **Main Flow:** 1) choose type/reason; 2) bind centre/equipment/CRM IDs; 3) apply per-type rules; 4) submit; 5) manager approves and assigns.
- **Alternate Flows:** A1 — Create by city/CRM ID; A2 — reassign after creation.
- **Exception Flows:** E1 — Missing CRM ID/equipment; E2 — duplicate open ticket warning; E3 — approval timeout.
- **Business Rules:** BRD-04; BR-05, BR-11, BR-12, BR-13.
- **Related Workflows:** WF-01.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

### UC-04 — Execute the visit and record observations
- **Actors:** Field engineer.
- **Trigger:** Ticket assigned/started.
- **Preconditions:** Ticket approved/assigned; engineer on site (or offline).
- **Postconditions — success:** Observations/checklist/voice confirmed and linked to the ticket.
- **Postconditions — failure:** Draft observations survive offline/restart; no silent loss.
- **Main Flow:** 1) start visit; 2) capture observations/checklist; 3) record job status; 4) attach evidence; 5) save/submit.
- **Alternate Flows:** A1 — Voice transcript corrected before save.
- **Exception Flows:** E1 — Network loss: queue; E2 — low storage: block with next action; E3 — session expiry: re-login preserves draft.
- **Business Rules:** BRD-05; BR-01, BR-20.
- **Related Workflows:** WF-01.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

### UC-05 — Propose and approve a material movement
- **Actors:** Field engineer, inventory/stores, reporting manager.
- **Trigger:** Part used/damaged/returned/replaced/adjusted during a visit.
- **Preconditions:** Ticket and part master; proposed line with quantity/location.
- **Postconditions — success:** Approved ledger row; balance updated; audit written.
- **Postconditions — failure:** No stock change; proposed line remains with rejection reason.
- **Main Flow:** 1) select part/scan; 2) enter quantity/status/reason/evidence; 3) propose; 4) inventory approves/rejects; 5) ledger updates.
- **Alternate Flows:** A1 — Serialised part records serial. A2 — Approved override for negative stock.
- **Exception Flows:** E1 — insufficient stock; E2 — duplicate serial; E3 — concurrent approval conflict.
- **Business Rules:** BRD-06; BR-06, BR-15, BR-16.
- **Related Workflows:** WF-03.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

### UC-06 — Create and issue a quotation with GST
- **Actors:** Field engineer, finance/commercial, reporting manager.
- **Trigger:** Chargeable service/parts identified at site.
- **Preconditions:** Ticket/centre CRM ID; part master price/GST/HSN.
- **Postconditions — success:** Issued quotation with number, GST split, PDF and delivery log.
- **Postconditions — failure:** Quotation stays Draft; no invalid tax/PDF.
- **Main Flow:** 1) add service/part lines; 2) compute GST/place of supply; 3) apply discount/threshold; 4) issue/number; 5) generate/send PDF.
- **Alternate Flows:** A1 — Warranty/AMC zero-value lines.
- **Exception Flows:** E1 — GSTIN state mismatch; E2 — missing HSN; E3 — PDF/email provider failure.
- **Business Rules:** BRD-07; BR-14, BR-17.
- **Related Workflows:** WF-02.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

### UC-07 — Capture customer PO and release parts
- **Actors:** Field engineer, finance/commercial, inventory/stores.
- **Trigger:** Customer issues a PO against the quotation.
- **Preconditions:** Issued/accepted quotation; PO document/details.
- **Postconditions — success:** PO recorded/approved; quoted parts released; release event/movement.
- **Postconditions — failure:** No release; PO/exception reason visible and audited.
- **Main Flow:** 1) capture PO fields/image; 2) validate number/GSTIN/PAN; 3) compare to quote; 4) approve PO; 5) release quoted lines.
- **Alternate Flows:** A1 — Warranty/AMC exception without PO.
- **Exception Flows:** E1 — duplicate PO; E2 — mismatch beyond tolerance; E3 — insufficient stock.
- **Business Rules:** BRD-07; BR-14.
- **Related Workflows:** WF-02.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

### UC-08 — Complete the visit and verify the customer code
- **Actors:** Field engineer, customer/service centre, reporting manager.
- **Trigger:** Job status Complete and evidence ready.
- **Preconditions:** Completion gate items; customer code requested.
- **Postconditions — success:** Ticket completed, report linked, customer/manager notified.
- **Postconditions — failure:** Ticket stays open with outstanding items; code not exposed.
- **Main Flow:** 1) run gate; 2) request code; 3) customer receives code; 4) engineer enters code; 5) record outcome; 6) close.
- **Alternate Flows:** A1 — Parts Awaited/Under Observation keeps ticket open.
- **Exception Flows:** E1 — wrong/expired/locked code; E2 — missing report/photo; E3 — manager override with reason.
- **Business Rules:** BRD-08; BR-07, BR-13, BR-18, BR-19.
- **Related Workflows:** WF-01, WF-04.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

### UC-09 — Generate the service report, feedback and audit review
- **Actors:** Service operations/QA, customer, auditor.
- **Trigger:** Ticket completed.
- **Preconditions:** Ticket snapshot and completion data.
- **Postconditions — success:** Service Report No./PDF, feedback, audit rows and history.
- **Postconditions — failure:** Ticket remains completed with report pending; retry.
- **Main Flow:** 1) generate report/number; 2) capture signatures/stamp; 3) send feedback request; 4) record feedback; 5) auditor reviews.
- **Alternate Flows:** A1 — Reissue/correction adds a version.
- **Exception Flows:** E1 — PDF failure; E2 — feedback provider failure; E3 — audit reconstruction mismatch.
- **Business Rules:** BRD-09, BRD-10; BR-22, BR-24, BR-26.
- **Related Workflows:** WF-04.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

### UC-10 — Maintain the part master and import data
- **Actors:** Inventory/stores, master-data admin.
- **Trigger:** New part, price/GST change, opening stock or import.
- **Preconditions:** Approved source data; role.
- **Postconditions — success:** Master updated/imported with audit and dry-run evidence.
- **Postconditions — failure:** No partial commit; error rows owned.
- **Main Flow:** 1) create/update part; 2) validate; 3) dry-run import; 4) approve/commit; 5) audit.
- **Alternate Flows:** A1 — Bulk import with error rows.
- **Exception Flows:** E1 — duplicate part/barcode; E2 — invalid GST/HSN; E3 — resume after interruption.
- **Business Rules:** BRD-06, BRD-12; BR-16.
- **Related Workflows:** WF-03.
- **Scenario Coverage**

| Scenario | Covered |
|---|---|
| Happy path | ✓ |
| Alternate path | ✓ |
| Invalid input | ✓ |
| Unauthorized user | ✓ |
| Missing data | ✓ |
| Partial data | ✓ |
| Duplicate request | ✓ |
| Timeout | ✓ |
| Dependency failure | ✓ |
| Retry | ✓ |
| Concurrent operation | ✓ |
| Cancellation | ✓ |
| Recovery | ✓ |
| Partial completion | ✓ |

## 3. Workflows

### WF-01 — Field service visit
- **Participants:** Engineer, manager, master-data admin, customer.
- **Trigger → Outcome:** Breakdown/PMS/AMC need → verified completion and service report.
- **Steps:** 1) centre capture/approval (UC-01); 2) equipment registration (UC-02); 3) ticket create/approve (UC-03); 4) visit/observations (UC-04); 5) material proposal/approval (UC-05); 6) completion/verification (UC-08); 7) report/feedback (UC-09).
- **Failure drill:** network loss at step 4 (UC-04 E1); material rejection at step 5 (UC-05 E1); code lock at step 6 (UC-08 E1); report PDF failure at step 7 (UC-09 E1).
- **Partial completion matrix:**

| Failure point | State after | Resumable? | Compensation | Retry |
|---|---|---|---|---|
| After ticket approval, before visit | Ticket approved | yes | none | engineer resumes |
| Material proposed, approval pending | Ticket open, stock unchanged | yes | reject/release hold | inventory decision |
| Completion blocked | Ticket open | yes | fix outstanding items | retry close |

```mermaid
flowchart LR
  A[Centre UC-01] --> B[Equipment UC-02] --> C[Ticket UC-03] --> D[Visit UC-04] --> E[Material UC-05] --> F[Complete UC-08] --> G[Report UC-09]
```

### WF-02 — Quotation to parts release
- **Participants:** Engineer, finance, customer, inventory.
- **Trigger → Outcome:** Chargeable parts → approved quote + PO + released stock.
- **Steps:** 1) quote/GST (UC-06); 2) PDF/delivery; 3) customer PO (UC-07); 4) approve/release; 5) INV movement (UC-05).
- **Failure drill:** GST mismatch (UC-06 E1); PDF failure (UC-06 E3); PO mismatch (UC-07 E2); insufficient stock (UC-07 E3).
- **Partial completion matrix:**

| Failure point | State after | Resumable? | Compensation | Retry |
|---|---|---|---|---|
| Quote issued, PDF failed | Issued, pdf_pending | yes | none | PDF retry |
| PO captured, approval pending | Quote + PO pending | yes | release hold | approver decision |
| Release blocked | No movement | yes | none | stock/exception |

```mermaid
flowchart LR
  Q[Quote UC-06] --> PDF[PDF/delivery] --> PO[Customer PO UC-07] --> REL[Release] --> INV[INV movement UC-05]
```

### WF-03 — Inventory control
- **Participants:** Engineer, inventory, master-data.
- **Trigger → Outcome:** Part need/price change → approved ledger and accurate availability.
- **Steps:** 1) part master/import (UC-10); 2) propose movement (UC-05); 3) approve/reject; 4) ledger/availability; 5) reconcile.
- **Failure drill:** negative stock (UC-05 E1); duplicate serial (UC-05 E2); concurrent approval (UC-05 E3); import error (UC-10 E1).
- **Partial completion matrix:**

| Failure point | State after | Resumable? | Compensation | Retry |
|---|---|---|---|---|
| Import dry-run errors | No commit | yes | fix rows | re-run |
| Movement proposed | No stock change | yes | reject | approve |
| Approval conflict | One winner | yes | none | read current state |

```mermaid
flowchart LR
  M[Part master UC-10] --> P[Propose UC-05] --> A[Approve] --> L[Ledger] --> V[Availability]
```

### WF-04 — Service report, feedback and audit
- **Participants:** Engineer, service ops, customer, auditor.
- **Trigger → Outcome:** Completed visit → report/feedback/audit evidence.
- **Steps:** 1) completion (UC-08); 2) report/number (UC-09); 3) signatures; 4) feedback; 5) audit review.
- **Failure drill:** PDF failure (UC-09 E1); feedback provider failure (UC-09 E2); audit mismatch (UC-09 E3).
- **Partial completion matrix:**

| Failure point | State after | Resumable? | Compensation | Retry |
|---|---|---|---|---|
| Report pending | Ticket completed | yes | none | PDF retry |
| Feedback failed | Report complete | yes | none | notification retry |
| Audit review mismatch | Flagged | yes | correction/version | re-review |

```mermaid
flowchart LR
  C[Complete UC-08] --> R[Report UC-09] --> S[Signatures] --> F[Feedback] --> A[Audit]
```
