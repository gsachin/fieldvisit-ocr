> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `05-modularization.md`, `09-microservices-architecture.md` §5/§8, `15-r1.2-backlog.md` R12-15

# US-015 — Dashboard and Android surfaces [Lens: PO]

- **Story:** As a field engineer or operations user, I want the quote, barcode, availability, PO and register screens in the app/dashboard, so that R1.2 is usable without a desk.
- **Business value:** Makes the R1.2 backend usable in the field and gives managers the register/inventory view.
- **Priority:** Must — depends on US-002/003/005/006/009.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Dashboard register and inventory
  Given I am a manager or inventory user
  When I open the commercial register or inventory view
  Then I see the filtered records and availability allowed by my role

Scenario: Android quote and barcode
  Given I am an engineer at a site
  When I scan a barcode and create a quote
  Then the part details/price/GST populate from the master and the quote is saved

Scenario: Offline replay
  Given the device loses connectivity after a quote/PO/material action
  When connectivity returns
  Then the action syncs idempotently and a conflict is surfaced, never silently discarded
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** dashboard pages are role-gated server-side; no client-only authorization.
- **TAC-2:** Android quote creation works offline and replays idempotently; no lost drafts across restart.
- **TAC-3:** list/detail p95 ≤ 2 s; barcode ≤1 s; quote save ≤500 ms server-side.
- **TAC-4:** contract/Android model parity check passes.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  subgraph Clients
    AND[Android :app]
    DASH[Next.js app/(app)]
  end
  AND -->|/v1| API[FastAPI]
  DASH -->|BFF| API
  AND --> QUEUE[Offline action queue]
```

- **Components touched:** dashboard pages (`commercial`, `inventory`), `infrastructure/api.ts`, Android `:app` screens + offline queue, API models.
- **Interaction summary:** 1) role gate; 2) fetch register/availability; 3) Android scan/search; 4) create quote/PO; 5) queue offline; 6) sync/replay/conflict.

## LLD — Implementation Detail [Lens: Architect]

- **Dashboard:** `app/(app)/commercial/page.tsx`, `app/(app)/inventory/page.tsx`; `apiGet/apiPost`; `requireRole`; filters/pagination.
- **Android:** quote screen, barcode scanner, material availability, PO capture; `OfflineActionQueue` actions CREATE_TICKET/OBSERVATION/MATERIAL_MOVEMENT/ATTACHMENT/COMPLETE; idempotency keys.
- **Conflict policy:** server wins for master data; manual for draft conflicts; show diff; never drop.
- **Edge cases:** expired session; 401 re-login; low storage; camera permission denied; duplicate offline action; stale price.
- **Test scenarios:** dashboard role/browser smoke; Android offline replay/restart/conflict; contract parity; UAT-21/22/23/29.

## Traceability

- Parent modules: `MOD-03`, `MOD-04`
- Technical requirements: `TRD-03`, `TRD-04`, `TRD-13`, `TRD-17`
- Business requirement: `BRD-06`, `BRD-07` (FR-030/053/054/055/066)
- Backlog: `R12-15`; work packages `WP-30/31`; UAT-21/22/23/29
- Reconciliation: `REC-10` (Android feature modules)

## Definition of Done

- [ ] AC-1…AC-3 and TAC-1…TAC-4 pass
- [ ] Dashboard role/browser smoke passes
- [ ] Offline replay/conflict device test passes
- [ ] Android model parity passes
