---
title: "Decision Log and ADR Sign-off Pack"
subtitle: "Anita Field Service Platform — 14 production ADRs, 8 business decisions and signature control"
author: "PO / Architect"
date: "Version 1.4 · 27 November 2026"
subject: "P0-01 decision log, sign-off rules and Gate 0 decision blockers"
keywords: "decision log, ADR, sign-off, Gate 0, P0-01, governance"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-48-DEC |
| Document version | 1.4 |
| Status | **All decisions signed — 14/14 ADRs and 8/8 business decisions conditionally accepted** |
| Date | 27 November 2026 |
| Owner | PO / Architect |
| Log | `architecture/decision_log.json` |
| Checker | `scripts/check_decision_log.py` |
| Source ADRs | Doc 08 (PD-01–PD-14 / ADR-001–ADR-014) |
| Source briefs | Doc 09 (D-01–D-08) |
| Related | Doc 12 (technical review), Doc 13 (security/legal review), Doc 42 (Gate 0) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 27 Nov 2026 | PO / Architect | Decision log, signature rules, 14 ADR and 8 business-decision tracking, 12 tests |
| 1.1 | 27 Nov 2026 | Anita business owner | All 14 production ADRs conditionally accepted; chat attestation recorded |
| 1.2 | 27 Nov 2026 | Anita business owner | D-01/D-02/D-04/D-07 conditionally accepted; BUSINESS-SIGNOFF closed |
| 1.3 | 27 Nov 2026 | Anita business owner | D-03/D-05/D-08 conditionally accepted; D-06 deferred to R2 |
| 1.4 | 27 Nov 2026 | Anita business owner | D-06 re-decided: catalogue only; billing out of scope under ADR-014 |

---

# 1. Outcome

P0-01 is not an engineering task; it is a signature task. This pack opens the decision log and makes the signature state explicit instead of leaving it in blank tables:

```text
Doc 08 ADRs + Doc 09 briefs
        │
        ▼
architecture/decision_log.json
        │  owner, gate, recommended decision, review conditions, signature fields
        ▼
check → 14/14 ADRs, 4/8 business decisions signed, P0-01 complete
```

| Measure | Result |
|---|---:|
| Production ADRs tracked | **14** |
| Production ADRs dispositioned | **14** |
| Production ADRs signed | **14** |
| Business decisions tracked | **8** |
| Business decisions signed | **8** |
| Business decisions deferred | **0** |
| Legal reviews pending counsel | **4** (PD-02, PD-08, PD-11, PD-12) |
| Decision-log tests | **12 passed** |
| P0-01 complete | **Yes** — 14/14 dispositioned |
| Gate 0 decision blockers signed | **Yes** — D-01/D-02/D-04/D-07 signed |

**Verdict:** P0-01 is complete. All 14 production ADRs and all eight business decisions are conditionally accepted by the Anita business owner on 27 November 2026. D-06 was re-decided at R2 as catalogue-only; billing remains out of scope under ADR-014. PD-SIGNOFF and BUSINESS-SIGNOFF are closed, and both the API and event contracts are fully frozen. Staging evidence is absent, so Gate 0 is still NO-GO.

---

# 2. Deliverables

| Artifact | Purpose |
|---|---|
| `architecture/decision_log.json` | 14 PD/ADR entries and 8 D entries with owners, gates, recommendations, review conditions, signature fields and contract references |
| `scripts/decision_log.py` | Shared validation model and summary calculation |
| `scripts/check_decision_log.py` | Structural check (default) and P0-01 completion check (`--require-dispositioned`) |
| `scripts/tests/test_decision_log.py` | 12 tests for signature state, dependencies, references and summary drift |
| This document | Sign-off procedure, decision tables and Gate 0 effect |

The log does not replace Docs 08 and 09. It is the operational record that points at their signed outcomes.

---

# 3. Signature model

## 3.1 States

| State | Meaning | Required fields |
|---|---|---|
| `proposed` | No decision; recommendation only | `decision`, `outcome`, `decided_by`, `decision_date`, `signature_ref` all null |
| `signed` | Owner accepted, rejected or conditionally accepted | decision text, owner, date, signed-record reference and outcome |
| `deferred` | Owner deferred with a named date | decision text, owner, date, signed-record reference, `deferred_until` |
| `superseded` | Replaced by another decision | `superseded_by` |

A conditional acceptance (`outcome: condition`) must list at least one condition. A signed decision cannot remain in `proposed`.

## 3.2 Quorum and owners

- **Quorum:** Product Owner, Architect, Security lead and Anita IT representative.
- **ADR owner:** Architecture Review Board records the outcome.
- **Business owner:** the named client decision owner signs D-01–D-08.
- **Finance/legal:** attend PD-02, PD-08, PD-11 and PD-12.

## 3.3 Recording rule

An accepted ADR updates the Control Book, Doc 08, the WIP tracker and this log on the same day. A rejection names the replacement decision. A deferral names an owner and date. A decision may not be resolved inside a build BRD or a code comment.

---

# 4. Production decisions

| ID | ADR | Decision | Owner | Gate | Status | Review condition |
|---|---|---|---|---|---|---|
| PD-01 | ADR-001 | Tenancy model | Business owner / architect | Before R1.1 | Signed (condition) | No `tenant_id` in v1; document tenant boundary |
| PD-02 | ADR-002 | Data residency | Anita IT / legal | Before R1.1 | Signed (condition) | Data-flow/subprocessor map; counsel condition |
| PD-03 | ADR-003 | Identity provider and tokens | Anita IT | R1.1 | Signed (condition) | Token exchange, actor claim, Android refresh |
| PD-04 | ADR-004 | Service identity and trust | Architect / IT | R1.1 | Signed (condition) | Mesh dependency, local certs and rotation |
| PD-05 | ADR-005 | Event platform | Architect | R1.1 | Signed (condition) | Schema registry, 7-day replay, India, PII limit |
| PD-06 | ADR-006 | Orchestration | Anita IT | R1.1 | Signed (condition) | Non-mesh fallback reopens ADR-004 |
| PD-07 | ADR-007 | Data stores | Architect | R1.1 | Signed (condition) | No cross-service joins or shared credentials |
| PD-08 | ADR-008 | Secrets and keys | Security / IT | R1.1 | Signed (condition) | Old key only for code TTL; counsel condition |
| PD-09 | ADR-009 | Observability | IT / SRE | R1.1 | Signed (condition) | PII redaction, cardinality, outbox/DLQ |
| PD-10 | ADR-010 | Service count | Architect / delivery | R1.1 | Signed (condition) | Functional ownership before extraction |
| PD-11 | ADR-011 | External providers | Anita IT / legal | R1.1–R1.2 | Signed (condition) | DPA/residency/SLA/exit; counsel condition |
| PD-12 | ADR-012 | Retention | Legal / service head | Before pilot | Signed (condition) | Event retention/deletion; counsel condition |
| PD-13 | ADR-013 | Verification policy | Service head / security | R1.1 | Signed (condition) | Delivery receipt; no code in events |
| PD-14 | ADR-014 | Billing scope | Business owner | R3 | Signed (condition) | No stealth billing fields |

**Production count:** 14 signed conditionally, 0 proposed, 0 rejected, 0 deferred.

**Signature record:** accepted by the Anita business owner on 2026-11-27, reference `chat-attestation-2026-11-27`; each entry carries the Doc 12 review conditions, and PD-02/08/11/12 additionally carry a client counsel/DPO condition. A formal signed record may replace the chat attestation without changing the decision state.

---

# 5. Business decisions

| ID | Decision | Owner | Needed by | Status | Affected contracts |
|---|---|---|---|---|---|
| D-01 | Ticket-type catalogue | Service head | Before R1.1 build | Signed (condition) | TKT; `ticket.created`, `ticket.approved` |
| D-02 | Identifier hierarchy | Service head / IT | Before R1.1 build | Signed (condition) | MST/TKT/CMP; centre/equipment/ticket events |
| D-03 | GST quotation/PO/report templates | Finance / service head | Before R1.1 report | Signed (condition) | COM/CMP/DOC; commercial and report events (depends on D-02) |
| D-04 | Customer code delivery | Service operations | Before R1.1 completion | Signed (condition) | CMP/NTF; `ticket.completed`, `notification.requested` |
| D-05 | Part master/prices/barcode | Stores / finance | Before R1.2 inventory | Signed (condition) | INV/COM; material and release events |
| D-06 | Catalogue/billing funding | Business owner | Before R3 | Signed (condition) | RPT/COM; `catalogue.published` (catalogue only; billing excluded) |
| D-07 | Job-status labels | Service head | Before R1.1 completion | Signed (condition) | TKT/CMP; status and completion events |
| D-08 | WhatsApp delivery | Business owner / IT | Before R1.2 delivery | Signed (condition) | NTF/COM; notification events |

**Business count:** 8 signed conditionally (D-01–D-08); 0 deferred.

**Signature record:** all eight business decisions were conditionally accepted by the Anita business owner on 2026-11-27. D-06 was re-decided at R2 as catalogue-only, reference `chat-attestation-2026-11-27-r2`; billing remains out of committed scope under ADR-014. The accepted decisions carry the Doc 09 acceptance criteria.

## 5.1 Dependency rules

- D-03 cannot be signed before D-02; the checker rejects a signed D-03 while D-02 is proposed.
- D-04 and D-07 must be signed before the completion gate is built.
- D-01 and D-02 must be signed before the Android creation paths.
- D-03 and D-05 must be signed before commercial and inventory build.
- Gate 0 needs D-01, D-02, D-04 and D-07 signed; all eight are needed before the releases they gate.

---

# 6. How to record a signature

1. Obtain the signed decision record from the named owner. Do not infer a signature from a meeting note or a verbal approval.
2. Update the entry in `architecture/decision_log.json`:
   - `status`: `signed`, `deferred` or `superseded`;
   - `outcome`: `accept`, `reject`, `condition` or `defer`;
   - `decision`: the single-sentence outcome;
   - `decided_by`, `decision_date`, `signature_ref`;
   - `decision_conditions` for a conditional outcome;
   - `deferred_until` or `superseded_by` where applicable.
3. Update the summary counts and `p0_01_complete` / `gate0_decision_blockers_signed`.
4. Update Doc 08 or Doc 09 sign-off, the Control Book if the decision changes it, the tracker and the backlog.
5. Run:

```bash
backend/.venv/bin/python scripts/check_decision_log.py
backend/.venv/bin/python scripts/check_decision_log.py --require-dispositioned
```

The first command must stay green in CI. The second fails until all 14 production ADRs are dispositioned; use it at Gate 0 re-entry.

---

# 7. Gate 0 effect

| Gate 0 item | Current state |
|---|---|
| PD-SIGNOFF | Closed — 14/14 ADRs conditionally accepted on 27 Nov 2026 |
| BUSINESS-SIGNOFF | Closed — D-01/D-02/D-04/D-07 conditionally accepted on 27 Nov 2026 |
| CONTRACT-FREEZE | Closed — 12/12 service contracts and 22/22 event families frozen |
| STAGING-DEPLOY | Open — no live staging or managed restore |
| Decision area score | Point-in-time 0 of 15; re-score at Gate 0 re-entry |

Recording the signatures completes P0-01 and closes PD-SIGNOFF, BUSINESS-SIGNOFF and the contract freeze. It does not pass Gate 0: the point-in-time scorecard remains 60% until re-scored, and staging evidence is absent.

---

# 8. Verification

| Check | Result |
|---|---|
| Decision-log tests | **12 passed** |
| Structural checker | **PASSED** — log complete, 14/14 ADRs and 8/8 business decisions signed |
| P0-01 completion check | **PASSED** — 14/14 ADRs dispositioned |
| Gate 0 decision blockers | **PASSED** — D-01/D-02/D-04/D-07 signed |
| Full script harness | **119 passed** |
| Backend tests | **147 passed** |
| Gate 0 scorecard | **60% — NO-GO** |
| PII scan | **0 findings** |

---

# 9. Limitations and residual risk

1. **The current references are chat attestations, not signed PDFs.** `chat-attestation-2026-11-27` and `chat-attestation-2026-11-27-r2` record in-session approvals; replace them with formal signed records before audit reliance.
2. **Legal review is still a condition.** PD-02, PD-08, PD-11 and PD-12 were accepted subject to client counsel/DPO sign-off; the condition remains open.
3. **Gate 0 remains NO-GO.** PD-SIGNOFF, BUSINESS-SIGNOFF and the contract freeze are closed, but staging/managed restore and the re-entry score remain open.
4. **The log is only as good as its evidence.** A later formal signature must replace, not merely supplement, the chat references.
5. **Decisions may change the contracts.** Signed outcomes may add/remove fields in Docs 46 and 47; the registries must be regenerated and rechecked after a change.
6. **No live decision workflow.** The JSON log and checker are repository controls, not an e-signature system.
7. **D-06 is catalogue-only.** Billing remains out of committed scope under ADR-014; no invoice or payment fields are authorized.

---

# 10. Next actions

| # | Action | Owner | Depends on |
|---|---|---|---|
| 1 | Replace the chat attestations with formal signed records for the ADRs and business decisions | PO / Architect | Owner/ARB availability |
| 2 | Obtain client counsel/DPO sign-off for the PD-02/08/11/12 conditions | Legal / DPO | Client counsel |
| 3 | Build only the funded catalogue scope; keep billing out under ADR-014 | Business / Backend | D-06 |
| 4 | Demonstrate staging deploy and managed-cloud restore | SRE / DBA | Client accounts |
| 5 | Re-score and re-run Gate 0 after Actions 1–4 | PO / Architect | Actions 1–4 |

**Status:** P0-01 is complete: all 14 production ADRs and all eight business decisions are conditionally accepted, and PD-SIGNOFF/BUSINESS-SIGNOFF are closed. The API and event contracts are fully frozen. Formal signature evidence, the open legal conditions and staging evidence remain; Gate 0 is still NO-GO.
