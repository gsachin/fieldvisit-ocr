# MW-06 — Role Mismatch, Truthful Navigation & Canonical Materials Route

**Type:** Implementation record + updated workflow · **Date:** 2026-12-20 · **Issue:** MW-06 (Gate 0)  
**Decisions:** DEC-02 · **Depends on:** MW-13 actor resolution · **Companion:** [MW-13 UX revalidation](mw-13-ux-revalidation.md)  
**Sign-off:** Gate 0 Security Lead sign-off recorded 2026-12-20 (see [`architecture/route_authorization_matrix.json`](../../../architecture/route_authorization_matrix.json)).

---

## 1. Resolved role & route matrix

`INVENTORY_ROLES = inventory_user, master_data_admin, system_admin`  
`MASTER_DATA_ROLES = master_data_admin, system_admin`  
`INTERNAL_ROLES = reporting_manager, master_data_admin, system_admin, inventory_user, website_admin`

| Route | Allowed roles |
|---|---|
| `/inventory/materials`, `/inventory/materials/new`, `/inventory/materials/[id]`, `/inventory/materials/[id]/edit` | `INVENTORY_ROLES` |
| `/inventory`, `/inventory/locations`, `/inventory/holds` | `INVENTORY_ROLES` |
| `/queue` | `APPROVER_ROLES` |
| `/tickets` | `TICKET_APPROVER_ROLES` |
| `/commercial` (+ approvals, finance export) | `APPROVER_ROLES` |
| `/centres`, `/submissions` | `INTERNAL_ROLES` |
| `/reports` | `REPORT_VIEW_ROLES` |
| `/equipment/review` | `MODEL_REVIEW_ROLES` |
| `/admin/models`, `/admin/service-types` | `MASTER_DATA_ROLES` |
| `/admin/users`, `/admin/teams`, `/admin/config` | `SYSTEM_ADMIN_ROLES` |
| `/audit` (planned MW-14) | `master_data_admin`, `system_admin` |
| `/admin/import` (planned MW-12) | `MASTER_DATA_ROLES` |

The map lives in `dashboard/domain/access.ts` (`ROUTE_ACCESS`, `NAV_LINKS`, `visibleNavLinks`, `canAccessPath`,
`homeRouteForRoles`) and is shared by navigation (`components/NavLinks.tsx`), page/action guards
(`infrastructure/auth.ts` re-exports the same role constants), login/root/OIDC landing and `/no-access`.

## 2. Updated navigation & landing workflow

```mermaid
flowchart TD
    A[Sign in: password or OIDC callback] --> B[homeRouteForRoles(user.roles)]
    B --> C{first visible nav link?}
    C -->|none| D[/no-access? clear role explanation/]
    C -->|yes| E[role workspace e.g. /queue, /inventory, /centres]
    E --> F[Sidebar NavLinks]
    F --> G[visibleNavLinks roles -> only links the role can open]
    G --> H[User clicks link]
    H --> I[Page guard requireRole same role set]
    I -->|allowed| J[API call with MW-13 actor headers<br/>role/record-scoped data]
    I -->|denied| K[redirect /no-access?required=...]
    K --> L[Shows required role + current role +<br/>safe link to permitted home]
```

### Active-link selection (one highlighted item)

```mermaid
flowchart LR
    P[pathname /inventory/materials/new] --> M{links matching exact or prefix}
    M --> L1["/inventory"]
    M --> L2["/inventory/materials"]
    L1 --> S[choose longest href]
    L2 --> S
    S --> A[Materials is aria-current=page;<br/>Inventory not double-highlighted]
```

## 3. Canonical Materials route + legacy redirect

```mermaid
flowchart TD
    A[GET /admin/materials?q=MAT] --> B[next.config redirects<br/>permanent: true]
    B -->|308 Permanent Redirect| C[/inventory/materials?q=MAT]
    D[GET /admin/materials/abc/edit?x=1] --> B
    B -->|308| E[/inventory/materials/abc/edit?x=1]

    C --> F[requireRole INVENTORY_ROLES]
    F -->|inventory_user/MDA/system_admin| G[S1 list: search, Add material,<br/>edit/detail links, deactivate, image actions]
    F -->|other role| H[/no-access?required=inventory_user,.../]
    G --> I[S2 /inventory/materials/new<br/>requireRole INVENTORY_ROLES]
    G --> J[S2 /inventory/materials/id/edit<br/>requireRole INVENTORY_ROLES]
    G --> K[S3 /inventory/materials/id<br/>requireRole INVENTORY_ROLES]
    I --> L[Action createMaterialAction<br/>requireRole INVENTORY_ROLES]
    J --> M[Action updateMaterialAction<br/>requireRole INVENTORY_ROLES]
    L --> N[Backend POST /v1/materials<br/>require_inventory resolved actor]
    M --> O[Backend PATCH /v1/materials/id<br/>require_inventory resolved actor]
    N --> P{Mutated commercial field?}
    O --> P
    P -->|actor MDA/system_admin| Q[200/201 + MW-05 masking flags]
    P -->|inventory_user supplying price/GST/HSN| R[403 COMMERCIAL_FIELD_FORBIDDEN<br/>with field list]
    P -->|stock fields only| Q
```

## 4. Commercial field permission (DEC-02) sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as inventory_user (Dashboard)
    participant P as /inventory/materials form + action
    participant API as Backend route (require_inventory)
    participant S as inventory service
    participant DB as Database

    U->>P: Edit stock fields (name, min level, barcode, image)
    P->>P: hasRole(MASTER_DATA_ROLES)? false -> commercial inputs disabled/omitted
    P->>API: PATCH /v1/materials/{id} (stock fields only)
    API->>S: ensure_commercial_fields_allowed(actor, model_fields_set)
    S->>DB: load actor roles
    S-->>API: no commercial field supplied -> allowed
    API->>S: update_material(...)
    S-->>API: masked MaterialOut (price_visible=true, cost_visible=false)
    API-->>P: 200
    P-->>U: redirect /inventory/materials?updated=1

    U->>API: crafted PATCH with unit_price_minor/gst_rate_bp/hsn_sac
    API->>S: ensure_commercial_fields_allowed(actor, fields_set)
    S-->>API: 403 COMMERCIAL_FIELD_FORBIDDEN
    Note over S: fields: each restricted field<br/>(unit_price_minor, gst_rate_bp, hsn_sac;<br/>future cost_price_minor/chargeable)
    API-->>U: 403 with field-level explanation
```

## 5. Implementation summary

### Dashboard
- `domain/access.ts` — shared role constants, `NAV_LINKS`, `ROUTE_ACCESS`, `visibleNavLinks`, `activeNavHref`,
  `canAccessPath`, `homeRouteForRoles`, `roleLabel`.
- `components/NavLinks.tsx` — renders only permitted links, longest-prefix active state, no `/admin/materials`.
- `components/MaterialFormFields.tsx` — shared material form; HSN/SAC + GST disabled read-only for
  `inventory_user` with a plain-language explanation.
- New canonical routes:
  - `app/(app)/inventory/materials/page.tsx` (S1 list; `INVENTORY_ROLES`)
  - `app/(app)/inventory/materials/new/page.tsx` (S2 create)
  - `app/(app)/inventory/materials/[id]/page.tsx` (S3 detail, role-aware pricing display via `price_visible`)
  - `app/(app)/inventory/materials/[id]/edit/page.tsx` (S2 edit)
  - `app/(app)/inventory/materials/actions.ts` — all actions repeat `requireRole(INVENTORY_ROLES)`, omit
    commercial fields for non-MDA actors, map `COMMERCIAL_FIELD_FORBIDDEN` to plain language.
- `next.config.ts` — 308 redirects `/admin/materials` → `/inventory/materials` and `/admin/materials/:path*` →
  `/inventory/materials/:path*`; Next preserves the query string (verified live with `next start`: `?q=MAT`
  and nested `?x=1` both preserved).
- `/api/materials/[id]/image` proxy gate changed to `INVENTORY_ROLES` so `inventory_user` thumbnails work.
- Login, OIDC callback and `/` land on `homeRouteForRoles`; `/no-access` names required and current roles and
  links to the user's permitted home; `requireRole` passes the required role list to `/no-access`.
- `lib/format.ts` — `formatInrFromPaise` (en-IN currency) and `formatGstPercent` for role-aware display.

### Backend
- `services/inventory.py` — `COMMERCIAL_FIELDS` (unit price, GST, HSN/SAC + future cost/chargeable) and
  `ensure_commercial_fields_allowed(db, actor, fields_set)`; editors are `COST_ROLES` (master_data_admin,
  system_admin). Raises 403 `COMMERCIAL_FIELD_FORBIDDEN` with field-level details.
- `api/v1/inventory.py` — create/update routes call the guard before idempotency handling; services with
  resolved inventory actor still enforce `require_inventory` and MW-05 masking.

## 6. Tests & verification

- Backend: `tests/test_mw06_commercial_fields.py` (inventory_user denied on POST/PATCH commercial fields across
  user/service/workload modes; stock fields allowed; MDA/system admin allowed; non-inventory roles 403;
  missing actor 401); `test_material_update.py` and `test_mw05_pricing_visibility.py` updated for DEC-02.
  Full backend: **427 passed**.
- Dashboard: `domain/access.test.ts` (route × role matrix, nav per role, no dead links, longest active,
  role landing); `infrastructure/dashboard-guards.test.ts` (25 page guards + 12 action files match the shared
  map); `infrastructure/route-config.test.ts` (legacy redirect config); full **93 tests passed**,
  `typecheck`, `lint`, `build` passed.
- Live redirect verification (built app): `308` `location: /inventory/materials?q=MAT` and
  `/inventory/materials/abc/edit?x=1`.
- Repo checks: route matrix, OpenAPI strict, API contract registry, service contracts, contract parity,
  architecture boundaries, PII, doc counts, scripts tests **170 passed**.

## 7. Legacy cleanup

The former `dashboard/app/(app)/admin/materials/` directory (`page.tsx`, `actions.ts`) has been removed, and
its two dashboard boundary baseline entries were dropped from `architecture/boundaries.json`. The 308
redirects in `next.config.ts` remain the compatibility path for bookmarks and old links.
