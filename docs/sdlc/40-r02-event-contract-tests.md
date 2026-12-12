> **Lens:** Backend + Finance + Architect · **Inputs:** R-02 (`pending-issue-dec12.md` §R-02), `architecture/event_contract_registry.json`, `contracts/events/*.schema.json`, MOD-04 Slice C · **Status:** SCHEMA GATE DONE — publication still D-03 gated · **Date:** 2026-12-13

# R-02 — commercial outbox schema contract

## What was missing

Commercial outbox rows are written while publication is off (`commercial_events_enabled=False`). The registry validator already checked the **registry and schema files**, but nothing checked that the **payloads producers actually write** match the frozen schemas. When D-03 opens the gate, a malformed row would reach consumers.

## What landed

`backend/tests/test_event_contract_payloads.py` (2 tests):

1. **Producer coverage** — an AST scan of `backend/app/services/commercial.py` collects every literal `_record_event(...)` event type and asserts the set is exactly `{quotation.issued, quotation.approved, po.received, parts.released}`, each with a registry entry (`producer == COM`) and a schema file on disk.
2. **Payload validation** — real business flows are driven through the API (quote issue → accept → PO capture/approval → stock → parts release), then every outbox row for those types is validated against `contracts/events/<type>.schema.json`:
   - quote issue/accept cover `quotation.issued` / `quotation.approved`;
   - PO capture covers `po.received`;
   - release covers `parts.released`.

The validator implements the JSON-Schema subset the contracts use (`type`, `required`, `properties`, `additionalProperties: false`, `const`, `enum`, arrays), so it adds **no dependency**. It also asserts `payload["type"] == row.event_type` and that rows stay `pending`/`published`.

## Deliberately unchanged

- **Publication stays gated** on D-03 (`commercial_events_enabled`); this slice does not flip it. The exit wording "events published with schema validation; lag SLO green" still requires the D-03 decision and a running consumer/SLO.
- Ticket event families remain outbox-free by design (they are timeline rows, not published facts).

## Verification (2026-12-13)

- `test_event_contract_payloads.py` — 2 passed.
- Full backend **343 passed**; scripts **158 passed**; OpenAPI unchanged 85/105/145; doc counts regenerated.
- Registry check (`scripts/check_event_contract_registry.py`) remains green — no registry/schema change was needed.
