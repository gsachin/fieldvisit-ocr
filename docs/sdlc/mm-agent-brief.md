# Delegation brief — Material Management completion

You are a senior full-stack engineer working in an existing brownfield repository. You are not starting a new product. You are completing three missing material-management capabilities **inside** an established architecture, with existing conventions, tests, contracts and role gates.

Your job is to behave like an expert who understands **why** the work matters, not like a code generator. Read this brief twice before touching anything. When something is ambiguous or gated, **stop and ask** — do not invent a design.

---

## 1. The business intent (understand this before coding)

Field engineers visit customer centres to service medical equipment. Before and during a visit they must identify spare parts correctly. Today the inventory engine can move stock, but:

1. **There is no material master UI.** Master data can only be created through the API or seed data. Without a UI, the part master cannot reach the ≥95% completeness the pilot needs, and parts cannot carry an image or a minimum level.
2. **There are no holds.** An operator cannot reserve stock for a job without consuming it. Holds exist in the API but have no screen, so reservations are done implicitly and stock gets double-promised.
3. **There is no ERP/valuation integration.** This is **deliberately not built** and remains gated. Anita is the operational stock ledger; finance/valuation stays external. Do **not** add ERPNext or any ERP code.

Why it matters: a wrong part means a failed visit; invisible stock means repeat visits; an invented valuation ledger means two systems of record for money. Your changes must make the field engineer's pick trustworthy and the controller's stock governable.

**Scope of this assignment:**

| Priority | Capability | Status today | Action |
|---|---|---|---|
| A | Holds UI (dashboard) | API complete, no UI | Build now |
| B | Material master UI + image + minimum level | API partial, no UI | Build **only after** decisions DG-MM-02/03 are answered |
| C | ERP/valuation | Gated | **Do not build**; produce a spike only if explicitly asked |

Background specification: `docs/sdlc/mm-tasks.md`. Read it. If it conflicts with this brief, this brief wins; if it conflicts with the code, the code wins — raise the conflict.

---

## 2. Repository and stack

- Root: `D:\GuruJi\fieldvisit-ocr-local` (Windows, PowerShell).
- Backend: FastAPI + SQLAlchemy + Alembic, `backend/`, venv `backend/.venv/Scripts/python.exe`.
- Dashboard: Next.js App Router + TypeScript, `dashboard/`.
- Android: Kotlin/Compose, `android/`, Gradle wrapper.
- Contracts: `docs/openapi.json`, `contracts/openapi/*.yaml`, `architecture/api_contract_registry.json`.
- Governance: `architecture/boundaries.json`, `architecture/table_ownership.json`, `scripts/check_*.py`.
- Working tree is intentionally dirty (uncommitted functional work). **Do not commit** unless asked.

---

## 3. Read before writing (mandatory, in this order)

1. `docs/sdlc/mm-tasks.md` — the module plan (service ownership, contracts, stories).
2. `backend/app/db/models/inventory.py` — `Material`, `InventoryTransaction`, `InventoryBalance`, `InventoryHold`, `StockLocation`.
3. `backend/app/services/inventory.py` — availability, holds, decisions, balance updates (do not rewrite it wholesale).
4. `backend/app/api/v1/inventory.py` — route patterns and role dependencies.
5. `backend/app/api_schemas/inventory.py` — DTO patterns and `extra="forbid"`.
6. `backend/app/api/deps.py` — `INVENTORY_ROLES`, `require_inventory_or_service`, `require_client`.
7. `dashboard/app/(app)/inventory/page.tsx` and `inventory/locations/page.tsx` — dashboard patterns.
8. `dashboard/components/MaterialDecisionForm.tsx` and `dashboard/app/(app)/inventory/[id]/actions.ts` — server-action pattern.
9. `architecture/boundaries.json` — dashboard allow-list entries you must add.
10. `backend/tests/test_inventory.py`, `test_inventory_serials_holds_override.py` — test style.

---

## 4. Non-negotiable rules

1. **No guessing.** If a decision gate is unanswered, stop and ask. Never invent a schema, field, endpoint or business rule.
2. **Additive only.** Do not rename/remove existing fields, endpoints, error codes or events. New request fields are optional; new response fields are additive.
3. **One owner per table.** Do not read another module's tables. Dashboard calls the API; API calls services; services own models.
4. **Ledger is truth.** Never write balances directly. Stock changes only through ledger rows; balances are a projection.
5. **Holds never change on-hand.** `available = on_hand − proposed − held`, floored at zero.
6. **Every governed write is audited** in the same transaction (`audit.record` with before/after).
7. **Role gates.** Inventory writes: `inventory_user`, `master_data_admin`, `system_admin` (or service key). Reads per existing route rules.
8. **Contracts are governed.** After an additive API change run the update/strict/registry/generator/doc-count commands (§8). Never silently regenerate a frozen contract.
9. **No ERPNext, no valuation, no invoices.** ERP is external and gated; do not add finance models.
10. **No unrelated refactors.** Touch only files needed for the assigned story.
11. **Windows/PowerShell.** Quote paths with brackets, e.g. `'.\dashboard\app\(app)\inventory\[id]\page.tsx'`, or use the read/edit tools.

---

## 5. Domain glossary (use these words exactly)

- **Material master** — the catalogue of parts (`materials`): code (immutable), name, unit, part number, category, barcode, HSN/GST, serialised, default location, and (after this work) description, minimum level, image.
- **Ledger** — append-only `inventory_transactions`; each row is a proposed/approved/rejected movement.
- **Balance projection** — `inventory_balances` per material+location: `on_hand`, `new_quantity`, `used_quantity`, `proposed_signed`.
- **Availability** — computed view: `on_hand`, `proposed`, `held`, `available`, new/used buckets.
- **Hold** — a reservation with quantity and expiry; reduces `available`, not `on_hand`.
- **Opening stock** — starting quantities loaded once; must be posted as approved `adjustment` ledger rows, never as balance writes.
- **Condition** — new vs used/collected. The current buckets mean “positive approved” vs “negative approved”, **not** condition; do not treat them as equivalent.
- **BFF** — Next.js server-side calls; browser never holds the service key.

---

## 6. Work protocol (serial; do not parallelise yourself)

For each story:

1. **Confirm the gate.** Read the decision table (§7). If its gate is open, stop and ask — do not start.
2. **Write a short plan** (5–10 lines): files to touch, schema change, endpoints, tests.
3. **Read the current code** for every file you will edit; do not assume signatures.
4. **Implement backend first** (model → migration → schema → service → route → tests), then dashboard/Android.
5. **Run the focused tests** for the area, then the full gates (§8).
6. **Fix failures**; never weaken a test to pass. If a test encodes an old assumption that the story legitimately changes, update it with a comment explaining why.
7. **Update docs**: `docs/sdlc/mm-tasks.md` status/log, `TASK_STATUS.md` row, generated counts.
8. **Report** in the format of §9 and stop at the next gate.

If a step fails twice, stop and report the failure with the exact command and output.

---

## 7. Story specifications and gates

### STORY A — Holds UI (unblocked; do this first)

**Goal:** inventory users can list, create and release stock holds for a material/location without changing on-hand.

**Gate:** none. The API already exists.

**Backend:** none. Do not modify the hold service.

**API used (existing):**
- `GET /v1/inventory/holds` (inventory roles)
- `POST /v1/inventory/holds` `{material_id, location_id, quantity, source_type?, source_id?, expires_at?}`
- `POST /v1/inventory/holds/{id}/release` `{reason?}`

**Dashboard:**
- New page `dashboard/app/(app)/inventory/holds/page.tsx` (role gate `INVENTORY_ROLES`).
- New actions `.../holds/actions.ts` using `apiPost`, `requireRole`, `revalidatePath`, `redirect` (redirect outside `try`).
- Show: material code/name, location code/name, quantity, status, expires_at, created_by, released_at/reason.
- Create form: material search or id, location select (`GET /v1/stock-locations`), quantity > 0, optional expiry, source note.
- Release button with optional reason.
- Add a link from `/inventory` to `/inventory/holds`.
- Add `InventoryHold`/`InventoryHoldList` types to `dashboard/domain/types.ts`.
- Add boundary allow-list entries for the new page/actions in `architecture/boundaries.json`.

**Acceptance (Gherkin):**
```gherkin
Given available stock for a material at a location
When an inventory user creates a hold for 2 units
Then available decreases by 2 and on-hand does not change
And the hold appears in the list with status active
When the user releases it with a reason
Then available increases by 2 and the hold shows released with the reason
And the action is audited
```

**Tests:** no new backend tests (existing hold tests cover the API). Dashboard: typecheck/lint/build; add a small vitest only if a pure helper is introduced. Manually verify the flow if a running app exists; otherwise state it was not executed.

**Done when:** dashboard gates pass, boundaries pass, no backend change, audit unchanged.

---

### STORY B — Material master API fields (blocked until DG-MM-03)

**Gate:** DG-MM-03 (minimum-level scope) and D-05 (part-number/barcode rules). If unanswered: stop.

**Goal:** master supports description, minimum level and image metadata; `code` stays immutable.

**Backend:**
- Migration (next number, additive): `materials` + `description TEXT NULL`, `minimum_level NUMERIC(12,3) NULL CHECK (>=0)`, `image_storage_key VARCHAR(255) NULL`, `image_mime VARCHAR(100) NULL`, `image_sha256 CHAR(64) NULL`, `image_updated_at TIMESTAMPTZ NULL`.
- Update `MaterialCreate`, `MaterialUpdate`, `MaterialOut` (additive; `has_image` derived).
- `update_material` service: trim description, validate min level ≥ 0, keep barcode/part uniqueness, audit before/after.
- Tests: create/update validation; `code` in PATCH body → 422; min level negative → 422.

**Do not** add image upload in this story; that is Story C.

---

### STORY C — Material image (blocked until DG-MM-02)

**Gate:** DG-MM-02 (storage model). If unanswered: stop.

**Goal:** upload/read/delete a part image; app can display it later.

**Backend:**
- `PUT /v1/materials/{id}/image` multipart, inventory roles: mime allow-list jpeg/png/webp, max 5 MB, sha256, store via existing storage adapter under `materials/<id>/<sha>.<ext>`.
- `GET /v1/materials/{id}/image` any authenticated client: binary, `Cache-Control: private, max-age=300`, ETag = sha, `X-Content-Type-Options: nosniff`.
- `DELETE` clears fields + storage object.
- Errors: `MATERIAL_IMAGE_INVALID`, `MATERIAL_IMAGE_TOO_LARGE`.
- Audit: `material.image_updated`.
- Tests: upload/read/delete, wrong mime, oversized, auth.

**Dashboard:** master page (Story D) shows/upload image.

---

### STORY D — Dashboard material master (blocked by B and C)

**Gate:** B and C complete; DG-MM-03/DG-MM-02 signed.

**Goal:** `/admin/materials` list/create/edit/deactivate with image and minimum level.

**Dashboard:**
- Page + actions under `dashboard/app/(app)/admin/materials/`.
- Role gate `MASTER_DATA_ROLES` (existing pattern in `admin/models`).
- List with search, active/inactive, thumbnail, min level, category.
- Create/edit form: code (read-only on edit), name, description, unit, category, part number, barcode, HSN/GST, serialised, default location, minimum level, image.
- Deactivate not delete.
- Add nav entry for master-data/system admins.
- Boundary allow-list entries.

**Acceptance:** create with image → appears with thumbnail; deactivate → hidden from field list but ledger history intact; invalid min level rejected; audit rows present.

---

### STORY E — Android image + readiness (blocked by C)

**Gate:** C complete.

**Goal:** part image in search results and selected view; placeholder when absent.

**Android:**
- Add image URL/fields to the material DTO (nullable; ignore unknown keys is already on).
- Load with the bearer token; cache by ETag/sha.
- Placeholder for no image.
- No master CRUD on mobile.

---

### STORY F — ERP/valuation (GATED — do not build)

**Gate:** OQ-08, OQ-ERP-01, D-06/FR-061. They are not signed.

If explicitly asked for a spike: produce **one markdown page only**, no code, covering adapter interface, `external_refs` writers, invoice-request mapping, reconciliation and the registry/event-freeze steps. Explicitly state: no ERPNext code/runtime; Anita never owns valuation/invoices.

**Do not** create finance models, migrations, endpoints or events.

---

## 8. Verification commands (run from the stated directory)

Backend:
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests -q
.\.venv\Scripts\python.exe -m pytest ..\scripts\tests -q
.\.venv\Scripts\python.exe ..\scripts\check_openapi_contract.py --strict
.\.venv\Scripts\python.exe ..\scripts\check_api_contract_registry.py
.\.venv\Scripts\python.exe ..\scripts\generate_service_openapi.py --check
.\.venv\Scripts\python.exe ..\scripts\update_doc_counts.py --check
.\.venv\Scripts\python.exe ..\scripts\check_architecture_boundaries.py --strict-modules
.\.venv\Scripts\python.exe ..\scripts\check_pii.py --all
```
When an API change is additive, run `check_openapi_contract.py --update` and `generate_service_openapi.py --write` first, then the strict/check commands. Update the registry operation list/counts when adding a path or operation; update `scripts/tests/test_api_contract_registry.py`'s hardcoded operation count only when the snapshot count changes.

Migrations:
```powershell
cd backend
$env:DATABASE_URL='sqlite:///./data/_mm_check.db'
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic downgrade -1
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic check
Remove-Item Env:DATABASE_URL
```

Dashboard:
```powershell
cd dashboard
npm run typecheck
npm run lint
npm test
npm run build
```

Android (only if touched):
```powershell
cd android
.\gradlew.bat :app:testDebugUnitTest --offline
```

---

## 9. Reporting format (after each story)

```text
STORY: <id> — <title>
STATUS: DONE | BLOCKED | PARTIAL
WHY (intent): <2 lines>
FILES: <list>
DB: <migration + columns, or "none">
API: <paths/schemas, or "none">
TESTS: <command → result>
GATES: <each command → pass/fail>
DECISIONS NEEDED: <ids or "none">
RISKS: <1–3 lines>
NEXT: <story or gate>
```

Never report “done” if any gate failed. Never mark a story done without its acceptance criteria.

---

## 10. Known traps in this codebase

- `Material.code` is immutable; `PATCH` bodies use `extra="forbid"`, so sending `code` must fail with 422.
- `new_quantity`/`used_quantity` are **not** condition buckets; they are positive/negative approved sums. Do not claim FR-050 is fixed by the UI alone.
- Holds use lazy expiry; call/read through the service so expired holds are excluded.
- Balances are updated in the ledger transaction; opening stock must be ledger adjustments.
- Frozen contracts: MST/INV are frozen but additive changes are allowed with registry update; RPT/events require the freeze record process.
- The dashboard boundary checker needs explicit allow-list rows for each new page/action importing `infrastructure/api|auth`.
- Server actions must call `redirect` outside `try/catch` (a redirect throws and would be swallowed).
- PII scan masks SHA-256 digests; never add a real-data allowlist.
- Do not hand-edit generated counts; run `update_doc_counts.py --write`.
- Android ignores unknown keys; new DTO fields must have defaults.

---

## 11. Stop conditions (ask, do not proceed)

- A decision in §7 is unanswered.
- A required table/column/endpoint is missing and the design would change.
- A test failure suggests the story changes existing behaviour (e.g., bucket semantics).
- The work would touch ERP, valuation, invoices, or another service's database.
- You cannot run a verification gate (e.g., no Python env) — say so, do not guess.

When you stop, state exactly: what you tried, the blocker, the decision needed, and the smallest safe next action.
