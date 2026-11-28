---
title: "Contract Freeze Record"
subtitle: "Anita Field Service Platform — seven frozen service contracts and five decision blockers"
author: "Architect / Backend lead"
date: "Version 1.0 · 27 November 2026"
subject: "P0-02 contract freeze against the signed decision log"
keywords: "contract freeze, OpenAPI, decision log, Gate 0, service contracts"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-49-FREEZE |
| Document version | 1.0 |
| Status | **Partial freeze — 7 of 12 service contracts frozen; 5 blocked by open decisions** |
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

---

# 1. Outcome

Seven service contracts are frozen against the signed decision log:

```text
decision_log.json (14 ADRs + D-01/D-02/D-04/D-07 signed)
        │
        ▼
api_contract_registry.json (7 frozen, 5 blocked)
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
| Frozen | **7** — IAM, DOC, AUD, GW, SUB, MST, TKT |
| Blocked | **5** — NTF, INV, COM, CMP, RPT |
| Frozen operations | **35** of 49 implemented operations |
| Open decision blockers | D-03, D-05, D-06, D-08 |
| Registry tests | **12 passed** |
| API registry checker | **PASSED** — 7 frozen |

**Verdict:** the freeze is real but partial. The seven frozen contracts have every blocking decision signed and carry the signed decision IDs, freeze date/reference and any open conditions. Five services remain blocked by open business decisions, and the event contracts are not frozen. Gate 0's `CONTRACT-FREEZE` item therefore remains open.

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

Each frozen contract records:

- `contract_state: frozen` and `freeze_state: frozen`;
- `signed_decisions` — the decision IDs that unblocked it;
- `frozen_at: 2026-11-27`;
- `freeze_reference: chat-attestation-2026-11-27 + architecture/decision_log.json`;
- `freeze_conditions` — any condition that remains open.

The generated OpenAPI info block carries the same values as `x-anita-*` extensions, so a consumer can see the freeze state without reading the registry.

---

# 3. Blocked contracts

| Service | Missing decision | Why it blocks | Contract |
|---|---|---|---|
| NTF | D-08 | Provider delivery covers WhatsApp outbound; D-08 is unsigned | `ntf.yaml` |
| INV | D-05 | Part master, prices, barcode and image source are undecided | `inv.yaml` |
| COM | D-03 | GST quotation, PO and service-report templates are undecided | `com.yaml` |
| CMP | D-03 | Service report/template and completion documents depend on D-03 | `cmp.yaml` |
| RPT | D-06 | Catalogue/billing funding and scope are undecided | `rpt.yaml` |

These five remain `contract_state: baseline`, `freeze_state: blocked` with their blocking decisions unchanged. They are not partly frozen: a generated contract is either frozen against all blockers or remains a baseline.

**NTF note:** D-08 was added to NTF's blockers because the provider contract covers WhatsApp delivery. Without that dependency, NTF could have been frozen on ADR-011/013/PD-11 alone; the provider surface would then have been frozen ahead of a business decision that can change it.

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

The event registry is **not frozen**. Its 22 families carry draft/blocked status; the 13 blocked events depend on D-01/D-02/D-03/D-04/D-06/D-07. With D-01/D-02/D-04/D-07 signed, several families can be frozen, but D-03 and D-06 still block commercial, report and catalogue events. Event freeze will be recorded separately so the API and event states are not conflated.

---

# 6. Gate 0 effect

| Item | State |
|---|---|
| PD-SIGNOFF | Closed |
| BUSINESS-SIGNOFF | Closed |
| CONTRACT-FREEZE | **Open** — 7/12 API contracts frozen; events not frozen; conditions open |
| STAGING-DEPLOY | Open |
| Point-in-time score | 60% — NO-GO (retained) |
| Current open critical items | **2** — contract freeze, staging |

The freeze reduces the contract risk but does not close Gate 0. The remaining blockers are explicit:

1. D-03/D-05/D-06/D-08 must be signed to freeze the other five services.
2. The event contracts must be frozen.
3. The open legal/review conditions on frozen contracts must be tracked to closure.
4. Staging deploy and managed restore remain external.

---

# 7. Verification

| Check | Result |
|---|---|
| API registry checker | **PASSED** — 12 services (7 frozen), 49 implemented, 56 total |
| Generated contracts | **12 current** — `--check` passes |
| API registry tests | **12 passed** |
| Decision log strict check | **PASSED** — 14/14 ADRs, 4/8 business decisions |
| Full script harness | **116 passed** |
| Backend tests | **147 passed** |
| PII scan | **0 findings** |

---

# 8. Limitations and residual risk

1. **Partial freeze.** Five services are still baselines; the full API freeze is not complete.
2. **Conditional freeze.** IAM/DOC/AUD/SUB carry open legal/review conditions; a condition can force a v2 field change.
3. **Chat attestation.** The signatures are in-session owner attestations, not signed PDFs; replace them with formal records before audit reliance.
4. **Repository-level freeze only.** No live schema registry or gateway enforcement exists; the frozen documents are the review baseline, not runtime policy.
5. **Event contracts remain unfrozen.** The Gate 0 contract item includes events.
6. **No consumer signature.** The dashboard consumer manifest exists; Android/Website consumers have not signed the freeze.

---

# 9. Next actions

| # | Action | Owner | Depends on |
|---|---|---|---|
| 1 | Sign D-03/D-05/D-06/D-08 | Client decision owners | Their release gates |
| 2 | Freeze INV/COM/CMP/NTF/RPT | Architect / Backend lead | Action 1 |
| 3 | Freeze the event families unblocked by D-01/02/04/07, then the D-03/D-06 families | Backend / Architect | Action 1 |
| 4 | Track the open conditions on IAM/DOC/AUD/SUB to closure | Security / Legal | Counsel/ARB |
| 5 | Staging deploy and managed restore, then re-run Gate 0 | SRE / PO | Actions 1–4 |

**Status:** 7 of 12 service contracts are frozen; the remaining five and the event contracts are blocked by D-03/D-05/D-06/D-08. The contract freeze is partial, not complete.
