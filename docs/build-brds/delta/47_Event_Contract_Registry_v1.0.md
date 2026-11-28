---
title: "Event Contract Registry and CloudEvents Schemas"
subtitle: "Anita Field Service Platform — 22 event families, 23 type names and PII-safe payloads"
author: "Backend lead / Architect"
date: "Version 1.1 · 27 November 2026"
subject: "P0-03 event catalogue registry, CloudEvents JSON Schemas and freeze blockers"
keywords: "events, CloudEvents, JSON Schema, registry, event catalogue, P0-03"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-47-EVT |
| Document version | 1.1 |
| Status | **Near-complete freeze — 21 of 22 event families frozen; catalogue.published deferred by D-06** |
| Date | 27 November 2026 |
| Owner | Backend lead / Architect |
| Registry | `architecture/event_contract_registry.json` |
| Schemas | `contracts/events/*.schema.json` (23 files) |
| Catalogue source | `docs/build-brds/delta/contracts/event_contract_matrix_v1.0.csv` — SHA-256 `4e9c1d86…ecdf5f56` |
| Checker | `scripts/check_event_contract_registry.py` |
| Generator | `scripts/generate_event_schemas.py` |
| Related | Doc 17 (event catalogue), Doc 46 (API registry), Doc 42 (Gate 0) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 27 Nov 2026 | Backend lead / Architect | P0-03 registry, 23 CloudEvents schemas, catalogue parity and CI checks |
| 1.1 | 27 Nov 2026 | Backend lead / Architect | Freeze 21 families; defer catalogue.published by D-06 |

---

# 1. Outcome

P0-03 now has a machine-readable event contract baseline:

```text
event_contract_matrix_v1.0.csv (22 rows)
        │
        ▼
architecture/event_contract_registry.json
        │  producer, consumers, ordering key, phase, status, blockers, data schema
        ▼
contracts/events/*.schema.json (23 CloudEvents 1.0 JSON Schemas)
        │
        ▼
generator --check + registry checker + 12 tests (CI)
```

| Measure | Result |
|---|---:|
| Catalogue rows | **22** |
| Event families | **22** |
| Concrete CloudEvents type names | **23** |
| Draft events | **9** |
| Blocked events | **13** |
| Schema files | **23** (1 envelope + 22 families) |
| Events frozen | **21** — all except catalogue.published |
| Events deferred | **1** — catalogue.published (D-06) |
| Registry tests | **15 passed** |

**Verdict:** the event catalogue and schema registry are complete at task scope. The registry is a faithful machine-readable copy of the committed CSV, and every family has a generated CloudEvents JSON Schema. Twenty-one families are frozen against signed decisions; `catalogue.published` is deferred because D-06 defers catalogue/billing to the R2 gate. The live broker schema registry does not exist until the event platform is deployed (ADR-005).

P0-03 is Done. Gate 0's `CONTRACT-FREEZE` critical item remains open on `catalogue.published` and the RPT API contract, plus the open conditions.

Doc 45 recorded 28 of 31 Phase 0 rows Done at `1d3e7f0`. With P0-02 and P0-03 complete, the current count is **30 Done and 1 todo (P0-01)**.

---

# 2. Deliverables

| Artifact | Purpose |
|---|---|
| `architecture/event_contract_registry.json` | Catalogue hash, policy, 22 event families, producer/consumer/ordering/phase/status/blockers and payload schemas |
| `contracts/events/_envelope.schema.json` | Shared CloudEvents 1.0 envelope |
| `contracts/events/<family>.schema.json` | One payload schema per event family |
| `scripts/event_contract_registry.py` | Shared validation and rendering model |
| `scripts/generate_event_schemas.py` | Deterministic writer and `--check` drift gate |
| `scripts/check_event_contract_registry.py` | Catalogue parity, ordering-key, PII and schema-file checker |
| `scripts/tests/test_event_contract_registry.py` | 12 tests for catalogue drift, duplicate types, PII, ordering and schema drift |
| `.github/workflows/architecture.yml` | CI steps for the event registry and generated schemas |

No event type or payload field is invented outside the catalogue semantics: each of the 22 rows is present exactly once, and the checker compares producer, consumers, ordering key, phase, status and blocking decisions against the CSV.

---

# 3. Registry model

## 3.1 Catalogue fidelity

The registry stores the SHA-256 of the event CSV and one entry per catalogue row. The checker compares:

- `producer` (normalising the CSV `All` to `All producers`),
- `consumers` as a set,
- `ordering_key`,
- `phase`,
- `status` (`Draft` → `draft`, `Blocked (…)` → `blocked`),
- `blocking_decisions` parsed from the parentheses.

A CSV change without a registry change fails CI. A registry entry without a CSV row also fails.

## 3.2 Families and types

The catalogue has 22 rows. The `notification.delivered / failed` row is one family with two concrete CloudEvents `type` names:

| Family | Concrete types |
|---|---|
| `notification.delivery_result` | `notification.delivered`, `notification.failed` |

That is why the registry reports **22 families and 23 concrete type names**. Every other family maps one-to-one to its catalogue event.

## 3.3 Event entry

| Field | Meaning |
|---|---|
| `catalogue_event` | Exact CSV event label |
| `types` | One or two CloudEvents type names |
| `producer` | Publishing service, or `All producers` |
| `consumers` | Services and client projections |
| `ordering_key` | Aggregate partition key from the CSV |
| `phase` | Producer phase 1–5 |
| `status` | `draft` or `blocked` |
| `blocking_decisions` | Decision IDs while blocked |
| `schema_file` | Generated schema under `contracts/events/` |
| `schema_version` | Semantic version |
| `data` | Required payload fields and JSON Schema properties |

## 3.4 Envelope

Every schema uses CloudEvents 1.0 and requires:

`specversion`, `id`, `source`, `type`, `time`, `datacontenttype`, `data`.

The envelope also allows `dataschema`, `subject` and `traceparent`. `additionalProperties` is false at both envelope and payload level, so unknown fields fail validation instead of leaking silently.

## 3.5 PII and ordering rules

- The checker rejects payload property names that look like contact or secret data (`phone`, `email`, `token`, `secret`, `password`, `signature`, `verification_code`, `code_hash`).
- The ordering key must exist in the payload properties and must be required.
- Producer cannot consume its own event.
- Type names and schema versions are validated.
- Blocked events must name their blocking decisions; draft events must not carry blockers.

---

# 4. Event coverage

| Family / type | Producer → consumers | Ordering key | Phase | Status | Schema |
|---|---|---|---:|---|---|
| `submission.created` | SUB → MST, AUD | submission_id | 2 | draft | `submission.created` |
| `extraction.completed` | SUB → MST, Dashboard | submission_id | 2 | draft | `extraction.completed` |
| `centre.proposed` | MST → NTF, Dashboard | centre_id | 2 | blocked D-02 | `centre.proposed` |
| `centre.approved` | MST → TKT, NTF, RPT | centre_id | 2 | blocked D-02 | `centre.approved` |
| `equipment.created` | MST → TKT, CMP, RPT | equipment_id | 2 | blocked D-02 | `equipment.created` |
| `ticket.created` | TKT → NTF, RPT | ticket_id | 3 | blocked D-01/02 | `ticket.created` |
| `ticket.approved` | TKT → NTF, RPT | ticket_id | 3 | blocked D-01 | `ticket.approved` |
| `ticket.assigned` | TKT → NTF | ticket_id | 3 | draft | `ticket.assigned` |
| `ticket.status_changed` | TKT → NTF, RPT | ticket_id | 3 | blocked D-07 | `ticket.status_changed` |
| `material.proposed` | INV → NTF, Dashboard | ticket_id | 3 | draft | `material.proposed` |
| `material.decided` | INV → TKT, NTF, RPT | ticket_id | 3 | draft | `material.decided` |
| `quotation.issued` | COM → NTF, TKT, RPT | ticket_id | 4 | blocked D-03 | `quotation.issued` |
| `quotation.approved` | COM → NTF, RPT | ticket_id | 4 | blocked D-03 | `quotation.approved` |
| `po.received` | COM → INV, NTF, RPT | ticket_id | 4 | blocked D-03 | `po.received` |
| `parts.released` | COM → INV, TKT, RPT | ticket_id | 4 | blocked D-03 | `parts.released` |
| `report.generated` | CMP → DOC, Dashboard, RPT | ticket_id | 4 | blocked D-03 | `report.generated` |
| `ticket.completed` | CMP → NTF, RPT, TKT | ticket_id | 4 | blocked D-03/04/07 | `ticket.completed` |
| `feedback.recorded` | CMP → NTF, RPT | ticket_id | 4 | draft | `feedback.recorded` |
| `notification.requested` | All producers → NTF | notification_id | 1 | draft | `notification.requested` |
| `notification.delivered` / `failed` | NTF → AUD, Dashboard | notification_id | 1 | draft | `notification.delivery_result` |
| `audit.recorded` | All producers → AUD | audit_id | 1 | draft | `audit.recorded` |
| `catalogue.published` | RPT → Website, Dashboard | product_code | 5 | blocked D-06 | `catalogue.published` |

---

# 5. Delivery and compatibility policy

| Rule | Standard |
|---|---|
| Delivery | At-least-once; consumers idempotent by `(consumer, event.id)` |
| Ordering | Partition by the aggregate ordering key; no cross-key ordering |
| Inbox retention | 30 days |
| Replay | At least 7 days |
| Compatibility | Backward-transitive |
| Breaking change | New `.v2` type with dual publish; no silent payload break |
| PII | No verification code, token, full contact data or signature |
| Envelope | CloudEvents 1.0 |
| Payload dialect | JSON Schema 2020-12 |

The repository registry is the review baseline. A live Kafka/Apicurio/Confluent schema registry is not deployed; registration and runtime enforcement follow the event-platform decision (ADR-005 proposed) and cloud activation.

---

# 6. Drift control and CI

```bash
backend/.venv/bin/python scripts/check_event_contract_registry.py
backend/.venv/bin/python scripts/generate_event_schemas.py --check
```

- The checker validates catalogue parity, type uniqueness, producer/consumer references, ordering-key presence, PII names, blocked-state evidence and every schema file.
- The generator writes the envelope and 22 family schemas deterministically; `--check` fails on any difference.
- The CSV hash in the registry is a ratchet: editing the catalogue without updating the registry and schemas fails CI.
- CI runs both commands in the contract-parity job after the API contract checks.

---

# 7. Freeze status

The registry is `freeze_state: blocked` with `blocking_decisions` D-01, D-02, D-03, D-04, D-06 and D-07.

| Status | Count | Meaning |
|---|---:|---|
| Draft, frozen | 9 | No decision blocker; frozen at schema v1.0.0 |
| Blocked, frozen | 12 | Decision blocker signed; conditions recorded |
| Blocked, deferred | 1 | `catalogue.published`; D-06 deferred to R2 |
| **Frozen total** | **21** | Event freeze near-complete |

The top-level registry is `freeze_state: partial` with D-06 as the only remaining blocker. P0-03 completes the technical catalogue and registry; the freeze is recorded in [Doc 50](50_Event_Contract_Freeze_Record_v1.0.md). Gate 0 is still **NO-GO** because `catalogue.published` and the RPT API contract wait on D-06, and staging is absent.

---

# 8. Verification

| Check | Result |
|---|---|
| Event registry checker | **PASSED** — 22 families (21 frozen), 23 types, 22 rows |
| Generated schemas | **23 current** — `--check` passes |
| Event registry tests | **15 passed** |
| Full script harness | **119 passed** |
| Backend tests | **147 passed** |
| API contract registry | **PASSED** |
| OpenAPI/consumer/parity checks | **PASSED** |
| PII scan | **0 findings** |

---

# 9. Limitations and residual risk

1. **Repository registry, not a running schema registry.** No Kafka/Apicurio/Confluent registry is deployed; runtime compatibility enforcement is pending the event platform (ADR-005).
2. **No event bus or producer/consumer runtime.** Schemas are not yet enforced on live messages.
3. **Conditions remain open.** Frozen families carry D-01/D-02/D-03/D-04/D-07/D-08 acceptance/legal conditions; a condition can force a v2 event.
4. **`notification.delivered / failed` is one family with two type names.** This is a deliberate reading of the catalogue row; consumers must handle both types.
5. **One family is deferred.** `catalogue.published` cannot freeze until D-06 is re-decided at R2.
6. **Payload schemas are v1.** They describe identifiers and status fields, not full business documents; later releases may add optional fields compatibility-safely.

---

# 10. Next actions

| # | Action | Owner | Depends on |
|---|---|---|---|
| 1 | Re-decide D-06 at the R2 gate; no catalogue/billing build before then | Business owner | R2 gate |
| 2 | Freeze `catalogue.published` and the RPT API contract after D-06 | Backend lead / Architect | Action 1 |
| 3 | Register the schemas in the live event platform when ADR-005 is signed | Backend / SRE | Event platform |
| 4 | Add producer/consumer contract tests against the schemas | QA / Backend | Schema freeze |
| 5 | Re-run Gate 0 with the full API/event freeze and staging evidence | PO / Architect | Actions 1–4 |

**Status:** P0-03 is complete and 21 of 22 event families are frozen. `catalogue.published` is deferred by D-06; the live schema-registry registration remains event-platform work.
