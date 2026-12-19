---
title: "Contract Freeze Record"
subtitle: "Anita Field Service Platform — eleven frozen service contracts and one deferred decision"
author: "Architect / Backend lead"
date: "Version 1.2 · 27 November 2026"
subject: "P0-02 contract freeze against the signed decision log"
keywords: "contract freeze, OpenAPI, decision log, Gate 0, service contracts"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-49-FREEZE |
| Document version | 1.2 |
| Status | **Complete API freeze — 12 of 12 service contracts frozen; RPT catalogue-only** |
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
| 1.2 | 27 Nov 2026 | Architect / Backend lead | Freeze RPT after D-06 re-decision (catalogue only; billing excluded) |
| 1.3 | 13 Dec 2026 | Architect / Backend lead | RPT 1.1.0: two additive operational report operations for R1.2 (`/v1/reports/visits`, `/v1/reports/materials`); catalogue condition unchanged for the catalogue surface |
| 1.4 | 13 Dec 2026 | Architect / Backend lead | RPT 1.2.0: CSV/JSON export of the same report rows (`/v1/exports/visits`, `/v1/exports/materials`); catalogue projection remains the only planned RPT surface |

> **Amendment v1.3 (13 Dec 2026).** RPT moves to contract 1.1.0 with `GET /v1/reports/visits` and `GET /v1/reports/materials`. These are internal, role-scoped, audited (`report.viewed`) and read-only; they expose no catalogue data and do not change the catalogue-only condition. Exports (`/v1/exports`) and the catalogue projection remain planned and gated by D-06/ADR-007.

> **Amendment v1.4 (13 Dec 2026).** RPT moves to contract 1.2.0 with `GET /v1/exports/visits` and `GET /v1/exports/materials`: CSV (default) or JSON export of exactly the report rows, capped at 10,000 and audited as `report.exported`. The catalogue projection (`/v1/catalogue/*`) remains the only planned RPT surface and stays gated by D-06/ADR-007.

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
| Frozen | **12** — all services |
| Deferred | **0** |
| Frozen operations | **49** of 49 implemented operations |
| Open decision blockers | None |
| Registry tests | **12 passed** |
| API registry checker | **PASSED** — 12 frozen |

**Verdict:** the API freeze is complete. All 12 contracts have every blocking decision signed and carry the signed decision IDs, freeze date/reference and any open conditions. RPT was frozen after D-06 was re-decided as catalogue-only; billing remains out of scope under ADR-014. The event freeze is also complete (Doc 50), so Gate 0's `CONTRACT-FREEZE` item is closed; staging remains open.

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
| RPT | D-06, ADR-007 | Catalogue-only approval; projection/no operational data; billing excluded | `rpt.yaml` |

Each frozen contract records:

- `contract_state: frozen` and `freeze_state: frozen`;
- `signed_decisions` — the decision IDs that unblocked it;
- `frozen_at: 2026-11-27`;
- `freeze_reference: chat-attestation-2026-11-27 + architecture/decision_log.json` (RPT uses `-r2`);
- `freeze_conditions` — any condition that remains open.

The generated OpenAPI info block carries the same values as `x-anita-*` extensions, so a consumer can see the freeze state without reading the registry.

---

# 3. Blocked contracts

**None.** RPT was the last blocked contract; D-06 was re-decided at R2 as catalogue-only and RPT is now frozen with billing excluded under ADR-014.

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
| CONTRACT-FREEZE | **Closed** — 12/12 API and 22/22 event contracts frozen |
| STAGING-DEPLOY | Open |
| Point-in-time score | 60% — NO-GO (retained) |
| Current open critical items | **1** — staging |

The API and event freezes are complete. Gate 0 still does not pass: staging/managed restore and the re-entry score remain open. The remaining conditions are:

1. Legal/review conditions on the frozen contracts must be tracked to closure.
2. Formal signed records must replace the chat attestations.
3. Staging deploy and managed restore remain external.
4. The Gate 0 scorecard must be re-run after staging.

---

# 7. Verification

| Check | Result |
|---|---|
| API registry checker | **PASSED** — 12 services (12 frozen), 49 implemented, 56 total |
| Generated contracts | **12 current** — `--check` passes |
| API registry tests | **12 passed** |
| Event registry checker | **PASSED** — 22 families (22 frozen) |
| Decision log strict check | **PASSED** — 14/14 ADRs, 8/8 business decisions |
| Full script harness | **131 passed** |
| Backend tests | **147 passed** |
| PII scan | **0 findings** |

---

# 8. Limitations and residual risk

1. **Catalogue-only D-06.** RPT is frozen for catalogue/reporting scope; billing remains out of scope under ADR-014.
2. **Conditional freeze.** IAM/DOC/AUD/SUB/INV/COM/CMP/NTF/RPT carry open legal or acceptance conditions; a condition can force a v2 field change.
3. **Chat attestation.** The signatures are in-session owner attestations, not signed PDFs; replace them with formal records before audit reliance.
4. **Repository-level freeze only.** No live schema registry or gateway enforcement exists; the frozen documents are the review baseline, not runtime policy.
5. **No live event platform.** All 22 event schemas are frozen but not registered in a running broker.
6. **No consumer signature.** The dashboard consumer manifest exists; Android/Website consumers have not signed the freeze.
7. **Billing is not authorized.** The catalogue freeze does not add invoice or payment fields.

---

# 9. Next actions

| # | Action | Owner | Depends on |
|---|---|---|---|
| 1 | Build only the funded catalogue scope; keep billing out under ADR-014 | Business / Backend | D-06 |
| 2 | Track the open conditions on the frozen contracts to closure | Security / Legal | Counsel/ARB |
| 3 | Replace the chat attestations with formal signed records | PO / Architect | Owner/ARB |
| 4 | Staging deploy and managed restore | SRE / DBA | Client accounts |
| 5 | Re-score and re-run Gate 0 | PO / Architect | Actions 1–4 |

**Status:** all 12 service contracts and all 22 event families are frozen. The contract freeze is closed; staging and the re-entry score remain open.
