---
title: "Event Contract Freeze Record"
subtitle: "Anita Field Service Platform — all 22 event families frozen"
author: "Backend lead / Architect"
date: "Version 1.1 · 27 November 2026"
subject: "P0-03 event contract freeze against the signed decision log"
keywords: "event freeze, CloudEvents, JSON Schema, decision log, Gate 0"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-50-EVTFREEZE |
| Document version | 1.1 |
| Status | **Complete event freeze — 22 of 22 event families frozen; catalogue is catalogue-only** |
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
| 1.1 | 27 Nov 2026 | Backend lead / Architect | Freeze catalogue.published after D-06 catalogue-only re-decision |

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
| Frozen | **22** |
| Blocked/deferred | **0** |
| Concrete CloudEvents types | **23** |
| Schema files | **23** (1 envelope + 22 families) |
| Open decision blocker | None |
| Event registry tests | **15 passed** |
| Event checker | **PASSED** — 22 frozen |

**Verdict:** the event freeze is complete. All 22 families have every blocking decision signed and carry the signed decision IDs, freeze date/reference and any conditions. `catalogue.published` was frozen after D-06 was re-decided as catalogue-only; billing remains out of scope under ADR-014. Gate 0's `CONTRACT-FREEZE` item is closed; staging remains open.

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

**None.** `catalogue.published` was the last deferred family; D-06 was re-decided at R2 as catalogue-only and the event is now frozen with billing excluded under ADR-014.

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
| API service contracts | **12/12** | None | D-06 re-decided catalogue-only |
| Event families | **22/22** | None | D-06 re-decided catalogue-only |

Both freezes are complete. Billing remains out of scope under ADR-014.

---

# 6. Gate 0 effect

| Item | State |
|---|---|
| PD-SIGNOFF | Closed |
| BUSINESS-SIGNOFF | Closed |
| CONTRACT-FREEZE | **Closed** — 12/12 API and 22/22 events frozen |
| STAGING-DEPLOY | Open |
| Point-in-time score | 60% — NO-GO (retained) |
| Current open critical items | **1** — staging |

The event freeze is complete but does not close Gate 0:

1. The open legal/acceptance conditions on frozen contracts must be tracked to closure.
2. Staging deploy and managed restore remain external.
3. The scorecard must be re-run after staging.

---

# 7. Verification

| Check | Result |
|---|---|
| Event checker | **PASSED** — 22 families (22 frozen), 23 types, 22 rows |
| Generated schemas | **23 current** — `--check` passes |
| Event registry tests | **15 passed** |
| API registry checker | **PASSED** — 12 frozen |
| Decision log strict check | **PASSED** — 14/14 ADRs, 8/8 business decisions |
| Full script harness | **131 passed** |
| Backend tests | **147 passed** |
| PII scan | **0 findings** |

---

# 8. Limitations and residual risk

1. **Catalogue-only D-06.** `catalogue.published` is frozen for catalogue scope; billing remains out of scope under ADR-014.
2. **Conditional freeze.** D-01/D-02/D-03/D-04/D-06/D-07/D-08 conditions remain open; a condition can force a v2 event.
3. **Chat attestation.** The signatures are in-session owner attestations, not signed PDFs.
4. **Repository-level freeze only.** No live schema registry or broker enforcement exists; the schemas are the review baseline, not runtime policy.
5. **No producer/consumer runtime tests.** The schemas are not yet enforced on live messages.
6. **No live event platform.** All 22 schemas are frozen but not registered in a running broker.

---

# 9. Next actions

| # | Action | Owner | Depends on |
|---|---|---|---|
| 1 | Build only the funded catalogue scope; keep billing out under ADR-014 | Business / Backend | D-06 |
| 2 | Track the open event conditions to closure | Security / Legal | Counsel/ARB |
| 3 | Replace the chat attestations with formal signed records | PO / Architect | Owner/ARB |
| 4 | Staging deploy and managed restore | SRE / DBA | Client accounts |
| 5 | Re-score and re-run Gate 0 | PO / Architect | Actions 1–4 |

**Status:** all 22 event families are frozen. The event freeze is complete; staging and the re-entry score remain open.
