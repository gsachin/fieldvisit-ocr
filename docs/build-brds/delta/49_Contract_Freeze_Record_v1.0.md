---
title: "Contract Freeze Record"
subtitle: "Anita Field Service Platform — eleven frozen service contracts and one deferred decision"
author: "Architect / Backend lead"
date: "Version 1.1 · 27 November 2026"
subject: "P0-02 contract freeze against the signed decision log"
keywords: "contract freeze, OpenAPI, decision log, Gate 0, service contracts"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-49-FREEZE |
| Document version | 1.1 |
| Status | **Near-complete freeze — 11 of 12 service contracts frozen; RPT deferred by D-06** |
| Date | 27 November 2026 |
| Owner | Architect / Backend lead |
| Registry | `architecture/api_contract_registry.json` |
| Contracts | `contracts/openapi/*.yaml` |
| Governance | `architecture/decision_log.json`, Doc 48 |
| Checker | `scripts/check_api_contract_registry.py` |
| Related | Doc 17 (freeze order), Doc 46 (API registry), Doc 47 (events), Doc 42 (Gate 0) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 27 Nov 2026 | Architect / Backend lead | Freeze IAM/DOC/AUD/GW/SUB/MST/TKT; record five blockers and open conditions |
| 1.1 | 27 Nov 2026 | Architect / Backend lead | Freeze INV/COM/CMP/NTF after D-03/D-05/D-08; RPT deferred by D-06 |

---

# 1. Outcome

Eleven service contracts are frozen against the signed decision log:

```text
decision_log.json (14 ADRs, 7/8 business decisions signed, D-06 deferred)
        │
        ▼
api_contract_registry.json (11 frozen, 1 deferred)
        │
        ▼
contracts/openapi/*.yaml (frozen metadata + signed decision IDs)
        │
        ▼
checker: every frozen blocker must be signed
```

| Measure | Result |
|---|---:|
| Service contracts | **12** |
| Frozen | **11** — IAM, DOC, AUD, GW, SUB, MST, TKT, INV, COM, CMP, NTF |
| Deferred | **1** — RPT (D-06 to R2) |
| Frozen operations | **49** of 49 implemented operations |
| Open decision blockers | D-06 (deferred) |
| Registry tests | **12 passed** |
| API registry checker | **PASSED** — 11 frozen |

**Verdict:** the API freeze is near-complete. Eleven contracts have every blocking decision signed and carry the signed decision IDs, freeze date/reference and any open conditions. RPT remains deferred because D-06 defers catalogue and billing to the R2 gate. The event contracts are not frozen. Gate 0's `CONTRACT-FREEZE` item remains open on RPT and events.

---

# 2. Frozen contracts

| Service | Blocking decisions (all signed) | Open conditions | Contract |
|---|---|---|---|
| IAM | ADR-003/004/008/009/010 | PD-08 counsel; ADR-003 token exchange/actor claim | `iam.yaml` |
| DOC | ADR-007/012, PD-12 | PD-12 counsel; ADR-012 retention alignment | `doc.yaml` |
| AUD | ADR-008/009 | PD-08 counsel | `aud.yaml` |
| GW | ADR-004/006 | None beyond recorded review conditions | `gw.yaml` |
| SUB | ADR-011, PD-11 | PD-11 counsel | `sub.yaml` |
| MST | D-02, ADR-007 | None beyond recorded review conditions | `mst.yaml` |
| TKT | D-01/D-02/D-07, ADR-007/010 | None beyond recorded review conditions | `tkt.yaml` |
| INV | D-05, ADR-007 | D-05 item-master/barcode/opening-stock criteria | `inv.yaml` |
| COM | D-03, ADR-010/014 | D-03 finance/legal GST and template sign-off | `com.yaml` |
| CMP | D-03/D-04/D-07, ADR-012/013 | D-03 finance/legal; PD-12 counsel; D-04 delivery receipt/fraud test | `cmp.yaml` |
| NTF | ADR-011/013, PD-11, D-08 | PD-11 counsel; D-08 opt-in/template/DPA/delivery log | `ntf.yaml` |

Each frozen contract records:

- `contract_state: frozen` and `freeze_state: frozen`;
- `signed_decisions` — the decision IDs that unblocked it;
- `frozen_at: 2026-11-27`;
- `freeze_reference: chat-attestation-2026-11-27 + architecture/decision_log.json`;
- `freeze_conditions` — any condition that remains open.

The generated OpenAPI info block carries the same values as `x-anita-*` extensions, so a consumer can see the freeze state without reading the registry.

---

# 3. Blocked contracts

| Service | Disposition | Why it is not frozen | Contract |
|---|---|---|---|
| RPT | D-06 deferred to R2 | Catalogue and billing are out of committed scope; a deferral is not an approval to freeze them | `rpt.yaml` |

RPT remains `contract_state: baseline`, `freeze_state: blocked`. It is the only service contract not frozen.

**NTF note:** NTF was blocked by D-08 while WhatsApp delivery was undecided. D-08 is now signed with opt-in, template, DPA, delivery-log and email-fallback controls, so NTF is frozen with those controls as open conditions.

---

# 4. Freeze mechanics

The registry checker now loads `architecture/decision_log.json` and verifies that every decision in a frozen service's `blocking_decisions` has status `signed`. A frozen contract whose blocker is merely proposed fails CI.

| Check | Rule |
|---|---|
| Frozen state | `contract_state` and `freeze_state` must both be `frozen` |
| Signed decisions | Every blocker must appear in `signed_decisions` |
| Decision log | Every blocker must be `signed` in the decision log |
| Freeze metadata | `frozen_at` and `freeze_reference` are required |
| Conditions | `freeze_conditions` must be a list; open conditions are allowed and recorded |
| Generated contract | `x-anita-*` freeze metadata must match the registry |
| Blocked state | A blocked service cannot claim `contract_state: frozen` |

Commands:

```bash
backend/.venv/bin/python scripts/check_api_contract_registry.py
backend/.venv/bin/python scripts/generate_service_openapi.py --check
backend/.venv/bin/python scripts/check_decision_log.py --require-dispositioned
```

---

# 5. Event contracts

The event registry is **not frozen**. Its 22 families carry draft/blocked status; the 13 blocked events depend on D-01/D-02/D-03/D-04/D-06/D-07. With D-01/D-02/D-03/D-04/D-07 signed, the commercial and report events are unblocked in principle, but D-06 still defers catalogue publication. Event freeze will be recorded separately so the API and event states are not conflated.

---

# 6. Gate 0 effect

| Item | State |
|---|---|
| PD-SIGNOFF | Closed |
| BUSINESS-SIGNOFF | Closed |
| CONTRACT-FREEZE | **Open** — 11/12 API contracts frozen; RPT deferred; events not frozen; conditions open |
| STAGING-DEPLOY | Open |
| Point-in-time score | 60% — NO-GO (retained) |
| Current open critical items | **2** — contract freeze, staging |

The freeze reduces the contract risk but does not close Gate 0. The remaining blockers are explicit:

1. D-06 must be re-decided at the R2 gate before RPT can freeze.
2. The event contracts must be frozen.
3. The open legal/review conditions on frozen contracts must be tracked to closure.
4. Staging deploy and managed restore remain external.

---

# 7. Verification

| Check | Result |
|---|---|
| API registry checker | **PASSED** — 12 services (11 frozen), 49 implemented, 56 total |
| Generated contracts | **12 current** — `--check` passes |
| API registry tests | **12 passed** |
| Decision log strict check | **PASSED** — 14/14 ADRs, 7/8 business decisions, D-06 deferred |
| Full script harness | **116 passed** |
| Backend tests | **147 passed** |
| PII scan | **0 findings** |

---

# 8. Limitations and residual risk

1. **RPT remains deferred.** D-06 defers catalogue/billing to R2; the API freeze is 11/12, not complete.
2. **Conditional freeze.** IAM/DOC/AUD/SUB/INV/COM/CMP/NTF carry open legal or acceptance conditions; a condition can force a v2 field change.
3. **Chat attestation.** The signatures are in-session owner attestations, not signed PDFs; replace them with formal records before audit reliance.
4. **Repository-level freeze only.** No live schema registry or gateway enforcement exists; the frozen documents are the review baseline, not runtime policy.
5. **Event contracts remain unfrozen.** The Gate 0 contract item includes events.
6. **No consumer signature.** The dashboard consumer manifest exists; Android/Website consumers have not signed the freeze.
7. **D-06 is deferred, not approved.** No catalogue or billing build is authorized by the freeze.

---

# 9. Next actions

| # | Action | Owner | Depends on |
|---|---|---|---|
| 1 | Re-decide D-06 at the R2 gate; no catalogue/billing build before then | Business owner | R2 gate |
| 2 | Freeze RPT after D-06; freeze the event families | Architect / Backend lead | Action 1 |
| 3 | Track the open conditions on IAM/DOC/AUD/SUB/INV/COM/CMP/NTF to closure | Security / Legal | Counsel/ARB |
| 4 | Replace the chat attestations with formal signed records | PO / Architect | Owner/ARB |
| 5 | Staging deploy and managed restore, then re-run Gate 0 | SRE / PO | Actions 1–4 |

**Status:** 11 of 12 service contracts are frozen; RPT is deferred by D-06 and the event contracts are not frozen. The contract freeze is near-complete but not closed.
