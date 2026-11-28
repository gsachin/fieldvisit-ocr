---
title: "Event Contract Freeze Record"
subtitle: "Anita Field Service Platform — 21 frozen event families and one deferred catalogue event"
author: "Backend lead / Architect"
date: "Version 1.0 · 27 November 2026"
subject: "P0-03 event contract freeze against the signed decision log"
keywords: "event freeze, CloudEvents, JSON Schema, decision log, Gate 0"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-50-EVTFREEZE |
| Document version | 1.0 |
| Status | **Near-complete freeze — 21 of 22 event families frozen; catalogue.published deferred by D-06** |
| Date | 27 November 2026 |
| Owner | Backend lead / Architect |
| Registry | `architecture/event_contract_registry.json` |
| Schemas | `contracts/events/*.schema.json` (23 files) |
| Governance | `architecture/decision_log.json`, Doc 48 |
| Checker | `scripts/check_event_contract_registry.py` |
| Related | Doc 17 (event catalogue), Doc 47 (event registry), Doc 49 (API freeze), Doc 42 (Gate 0) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 27 Nov 2026 | Backend lead / Architect | Freeze 21 families against signed decisions; defer catalogue.published by D-06 |

---

# 1. Outcome

The event catalogue is frozen except for the catalogue publication event:

```text
decision_log.json (14 ADRs, 7/8 business decisions signed, D-06 deferred)
        │
        ▼
event_contract_registry.json (21 frozen, 1 blocked)
        │
        ▼
contracts/events/*.schema.json (freeze metadata + signed decisions)
        │
        ▼
checker: every frozen blocker must be signed
```

| Measure | Result |
|---|---:|
| Event families | **22** |
| Frozen | **21** |
| Blocked/deferred | **1** — `catalogue.published` (D-06) |
| Concrete CloudEvents types | **23** |
| Schema files | **23** (1 envelope + 22 families) |
| Open decision blocker | D-06 (deferred to R2) |
| Event registry tests | **15 passed** |
| Event checker | **PASSED** — 21 frozen |

**Verdict:** the event freeze is near-complete. Twenty-one families have every blocking decision signed and carry the signed decision IDs, freeze date/reference and any conditions. `catalogue.published` remains blocked because D-06 defers catalogue/billing to the R2 gate. Gate 0's `CONTRACT-FREEZE` item remains open on RPT (API) and `catalogue.published` (event), plus the open conditions.

---

# 2. Frozen families

| Group | Families | Signed decisions | Conditions |
|---|---|---|---|
| Submission/extraction | `submission.created`, `extraction.completed` | none required | None |
| Centre/equipment | `centre.proposed`, `centre.approved`, `equipment.created` | D-02 | D-02 identifier dictionary conditions |
| Tickets | `ticket.created`, `ticket.approved`, `ticket.assigned`, `ticket.status_changed` | D-01/D-02/D-07 (as applicable) | D-01/D-02/D-07 conditions |
| Inventory | `material.proposed`, `material.decided` | none required | None |
| Commercial | `quotation.issued`, `quotation.approved`, `po.received`, `parts.released` | D-03 | D-03 finance/legal GST/template conditions |
| Reporting/completion | `report.generated`, `ticket.completed`, `feedback.recorded` | D-03/D-04/D-07 (as applicable) | D-03/D-04/D-07 conditions |
| Notification/audit | `notification.requested`, `notification.delivered`/`failed`, `audit.recorded` | D-08 where WhatsApp is used | D-08 opt-in/template/DPA/delivery-log conditions |

Each frozen family records:

- `freeze_state: frozen`;
- `signed_decisions` — the decision IDs that unblocked it (may be empty for draft events with no decision dependency);
- `frozen_at: 2026-11-27`;
- `freeze_reference: chat-attestation-2026-11-27 + architecture/decision_log.json`;
- `freeze_conditions` — any condition that remains open.

The generated schema carries the same values as `x-anita-*` extensions.

---

# 3. Deferred family

| Family | Blocker | Why it is not frozen |
|---|---|---|
| `catalogue.published` | D-06 deferred to R2 | Catalogue and billing are out of committed scope; a deferral is not an approval |

The family remains `status: blocked`, `freeze_state: blocked`, with `signed_decisions: []`. The schema file remains generated and valid, but it is not a frozen contract.

---

# 4. Freeze mechanics

The event checker now loads `architecture/decision_log.json` and verifies that every decision in a frozen family's `blocking_decisions` has status `signed`. A frozen family whose blocker is proposed or deferred fails CI.

| Check | Rule |
|---|---|
| Top-level freeze | `freeze_state` is `blocked`, `partial` or `frozen`; partial requires blockers |
| Event freeze | Every family is `frozen` or `blocked` |
| Signed decisions | Every blocker must appear in `signed_decisions` |
| Decision log | Every blocker must be `signed` in the decision log |
| Freeze metadata | `frozen_at` and `freeze_reference` are required |
| Conditions | `freeze_conditions` must be a list; open conditions are allowed |
| Counts | `catalogue.frozen_family_count` and `blocked_family_count` must match |
| Generated schema | `x-anita-*` freeze metadata must match the registry |

Commands:

```bash
backend/.venv/bin/python scripts/check_event_contract_registry.py
backend/.venv/bin/python scripts/generate_event_schemas.py --check
backend/.venv/bin/python scripts/check_decision_log.py --require-dispositioned
```

---

# 5. API and event freeze state

| Surface | Frozen | Deferred/blocked | Reason |
|---|---:|---|---|
| API service contracts | **11/12** | RPT | D-06 deferred |
| Event families | **21/22** | `catalogue.published` | D-06 deferred |

Both freezes converge on the same open decision. Re-deciding D-06 at R2 is the single action that unblocks RPT and `catalogue.published`.

---

# 6. Gate 0 effect

| Item | State |
|---|---|
| PD-SIGNOFF | Closed |
| BUSINESS-SIGNOFF | Closed |
| CONTRACT-FREEZE | **Open** — 11/12 API, 21/22 events; D-06 defers RPT and catalogue.published; conditions open |
| STAGING-DEPLOY | Open |
| Point-in-time score | 60% — NO-GO (retained) |
| Current open critical items | **2** — contract freeze, staging |

The freeze reduces contract risk but does not close Gate 0:

1. D-06 must be re-decided at R2 before RPT and `catalogue.published` can freeze.
2. The open legal/acceptance conditions on frozen contracts must be tracked to closure.
3. Staging deploy and managed restore remain external.

---

# 7. Verification

| Check | Result |
|---|---|
| Event checker | **PASSED** — 22 families (21 frozen), 23 types, 22 rows |
| Generated schemas | **23 current** — `--check` passes |
| Event registry tests | **15 passed** |
| API registry checker | **PASSED** — 11 frozen |
| Decision log strict check | **PASSED** — 14/14 ADRs, 7/8 business decisions, D-06 deferred |
| Full script harness | **119 passed** |
| Backend tests | **147 passed** |
| PII scan | **0 findings** |

---

# 8. Limitations and residual risk

1. **One deferred family.** `catalogue.published` is not frozen until D-06 is re-decided at R2.
2. **Conditional freeze.** D-01/D-02/D-03/D-04/D-07/D-08 conditions remain open; a condition can force a v2 event.
3. **Chat attestation.** The signatures are in-session owner attestations, not signed PDFs.
4. **Repository-level freeze only.** No live schema registry or broker enforcement exists; the schemas are the review baseline, not runtime policy.
5. **No producer/consumer runtime tests.** The schemas are not yet enforced on live messages.
6. **API RPT also deferred.** Both contract surfaces wait on D-06.

---

# 9. Next actions

| # | Action | Owner | Depends on |
|---|---|---|---|
| 1 | Re-decide D-06 at the R2 gate; no catalogue/billing build before then | Business owner | R2 gate |
| 2 | Freeze `catalogue.published` and the RPT API contract after D-06 | Backend / Architect | Action 1 |
| 3 | Track the open event conditions to closure | Security / Legal | Counsel/ARB |
| 4 | Replace the chat attestations with formal signed records | PO / Architect | Owner/ARB |
| 5 | Staging deploy and managed restore, then re-run Gate 0 | SRE / PO | Actions 1–4 |

**Status:** 21 of 22 event families are frozen; `catalogue.published` is deferred by D-06. The event freeze is near-complete but not closed.
