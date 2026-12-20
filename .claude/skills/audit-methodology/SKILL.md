---
name: audit-methodology
description: Use when running a repeatable as-built functional audit of the Anita Field Service dashboard/backend with independent second-pass verification, severity scoring, traceability mapping and PO rectification addendum.
---

# Audit Methodology (as-built dashboard & product audit)

Repeatable procedure used for `docs/audit/dashboard-functional-audit.md` and `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md`. Documentation-only; do not modify app code or BRD v1.0.

## 1. Evidence hierarchy

1. Approved BRD v1.0 (`docs/build-brds/01_Dashboard_BRD_v1.0.md`) — expected baseline; source of record.
2. Delta HLD/LLD (`docs/build-brds/delta/01_Dashboard_Delta_*.md`) — design intent; status columns often stale; never treat as evidence of implementation.
3. Live code (`dashboard/`, `backend/`) — only evidence for what exists.
4. SDLC records (`docs/sdlc/pending-functional-tasks.md`, `23-defect-register.md`, `brd-traceability-audit-2026-12-13.md`, `22-codebase-status-review.md`) — avoid duplicating existing defects/tasks; cite IDs.
5. Point-in-time checks: test suites, contract/boundary/PII scripts.

Record `(expected, design claim, live fact)` per row. When code contradicts design docs, mark the doc `STALE`.

## 2. Steps

1. **Inventory**: list every dashboard page/route/action/proxy (`find dashboard/app -name 'page.tsx' -o -name 'route.ts' -o -name 'actions.ts'`), every nav link (`components/NavLinks.tsx`), every component. List backend routers from `backend/app/api/v1/__init__.py` and route decorators per module.
2. **Role/gate matrix**: extract `requireRole` per page/action (`dashboard/infrastructure/auth.ts` sets) and backend deps (`backend/app/api/deps.py`). Compare to BRD §2.3 role matrix and DB rows.
3. **Per-route live trace**: for each page, record exact `apiGet` paths/params, forwarded filters, limit/cursor, validation in actions, idempotency key presence, error mapping and success signalling. For each mutation action, trace client form → server action → backend route → service → DB/audit.
4. **API availability**: classify each finding as UI-only gap (backend exists), backend dependency, or decision/absent.
5. **Behaviour classification**: Implemented / Partial / Wrong / Missing / Decision / Stale; severity Critical/High/Medium/Low with rationale; cross-module impact.
6. **Independent second pass**: for every finding, have a separate verification pass (independent subagent or fresh re-read) attempt to falsify it by reading the exact files/lines; record verdict (`CONFIRMED`, `CORRECTED`, `REMOVED`) and evidence. Never accept first-pass claims without code lines.
7. **Traceability map**: map findings to DB-01…DB-30, FR IDs, T1–T14, defect register IDs, DISC/T numbers and UAT sections. Do not duplicate an existing DB defect — mark `maps to DB #n` or `new`.
8. **PO addendum**: capture misleading/unintended behaviours, rectify target workflows `WF-*`, principles `MP-*`, decisions needed, acceptance/UAT changes, without editing BRD v1.0.
9. **Final check**: `git status --short` shows only intended docs; ensure every claimed file path exists; re-read written docs for internal consistency and count accuracy.

## 3. Finding format

Use stable IDs (`AUD-01`…). Each finding includes: Title; Status/severity; BRD/DB expectation; Design claim; Live evidence (file:line); User/product impact; Severity & priority rationale; Cross-module impact; Backend API availability; Recommended rectification (target workflow ID); Traceability (DB/FR/T/defect); Verification status (first pass / independent confirmation).

## 4. Known pitfalls

- Nav link visibility ≠ authorisation; check direct route guard and backend.
- Green tests are not coverage evidence for untouched paths; note what was/wasn't executed (static audit = no browser/DB runtime).
- BFF service/workload caller (`auth.kind == "service"`) bypasses user scope in read handlers — check read-side actor resolution.
- Proxies checking only `getSession()` and not forwarding actor (DISC-032).
- Client/server validation split: check both action and backend schema/service.
- Do not re-file fixed defect register items (#9, #14, #36, #38); read §6–§8 current state.
- Stale LLD status rows (e.g. "no service report/reports/exports UI") must be labelled stale, not repeated.

## 5. Outputs

- `docs/audit/dashboard-functional-audit.md` — full inventory, findings AUD-##, second-pass log, traceability map.
- `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md` — PO principles, rectified workflows WF-##, misleading-behaviour register, decisions, UAT changes.
- Cross-link both from each other and from `CLAUDE.md`.
