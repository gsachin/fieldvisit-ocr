# MW-13 — UX Revalidation & Updated Fix Workflow

**Type:** UX revalidation of a security/correctness fix · **Date:** 2026-12-20 · **Issue:** MW-13 (Gate 0)  
**Scope:** Actor-aware authorization fix (MW-13.1–13.4), dashboard BFF/proxy UX, role-aware scope and error states.  
**Companion:** [MW-05 pricing masking implementation](mw-05-pricing-masking.md) · **Matrix:** `architecture/route_authorization_matrix.json`  
**Checklist source:** master spec §2 (`UX-03`, `UX-07`), MW-13 expected workflow items 1–7 and validation steps 1–9.

---

## 0. Security Lead sign-off (Gate 0)

Recorded **2026-12-20**: Security Lead signed off the Gate 0 security foundation (MW-13 actor-aware
authorization + route/audience matrix, MW-05 pricing/GST/cost masking, MW-06 role/navigation/route
alignment). Sign-off metadata is stored in `architecture/route_authorization_matrix.json`
(`sign_off.status = "signed_off"`). Gate 0 exit criteria are met: route/role/scope matrix tests are green,
no service-context bypass remains, and price/GST/cost are blocked for unauthorised roles.

## 1. Revalidation verdict (UX lens)

MW-13 is **implemented and revalidated** against its UX acceptance criteria. The same signed-in user now sees the
same role/record-scoped data whether they call through a user JWT (Android) or through the dashboard BFF
(service key/workload identity), with no silent empty/global fallback and clear error states.

| # | UX check | Result | Evidence |
|---|---|---|---|
| UX-13-01 | Lists show only permitted rows per role (tickets, commercial register, change requests, centres, reports/exports, inventory) | **Pass** | `backend/tests/test_mw13_security.py::test_same_user_sees_identical_scope_across_identity_modes` |
| UX-13-02 | Binary proxies (attachment, service report PDF/signed copy, material image, exports, finance export) gate role + forward actor + set `private, no-store`, `nosniff` | **Pass** | proxy routes under `dashboard/app/api/**`; `test_download_routes_enforce_record_scope_and_headers`; `infrastructure/api.test.ts` |
| UX-13-03 | `UX-03` plain-language auth errors: session expired / inactive account / role-denied messages explain what happened and what to do; error codes preserved for action handlers | **Pass (fixed in revalidation)** | `dashboard/infrastructure/api.ts` (`friendlyErrorMessage`); `infrastructure/api.test.ts` |
| UX-13-04 | Partial page-section failures no longer silently render as empty arrays/nulls | **Pass (fixed in revalidation)** | warning banner + Retry on `tickets/[id]`, `queue/[id]`, `submissions/[id]`; `.banner-warn` style |
| UX-13-05 | Invalid/inactive session/actor denied server-side; UI shows a clear banner (no silent global list) | **Pass** | `require_actor`/`resolve_actor` fail closed with `ACTOR_REQUIRED`/`FORBIDDEN`; pages display error banner |
| UX-13-06 | Material pickers show identity only (no price/GST/cost); price visible only via `price_visible`/`cost_visible` flags | **Pass (MW-05 follow-through)** | Android quotation picker removed price; dashboard holds picker code/name only; `test_mw05_pricing_visibility.py` |
| UX-13-07 | Role/nav truthfulness (`/admin/materials` route, dead links, RM ticket links) | **Residual — MW-06** | Tracked in `MW-06_role_mismatch_dead_navigation_v1.0.md` / AUD-03/AUD-04; not part of MW-13 scope |
| UX-13-08 | Idle timeout / revocation / CSRF origin allow-list | **Residual — spec 25/27** | Existing named follow-up; unchanged by MW-13 |

### Revalidation fixes applied

1. **Plain-language auth errors** (`dashboard/infrastructure/api.ts`)  
   - `SESSION_INVALID`, `ACTOR_REQUIRED`, `UNAUTHORIZED` → “Your session has expired or could not be verified. Sign in again to continue.”  
   - `FORBIDDEN` with an inactive actor → “Your account is no longer active. Contact an administrator.”  
   - Generic role-required details → “Your role does not allow this action. Ask an administrator if you need access.”  
   - `ApiError.code` and `status` are preserved so server actions (e.g. `ERROR_MESSAGES[error.code]`) still branch correctly. Login’s `INVALID_CREDENTIALS` message is untouched.
2. **Non-silent partial loads** (`tickets/[id]`, `queue/[id]`, `submissions/[id]`)  
   - Previously `.catch(() => []/null)` made a failed evidence/report/submission request look like “no data”.  
   - Now a 404 on an optional record (e.g. report not generated yet) still renders the normal empty state, while auth/network/server errors raise an amber warning banner naming the affected sections with a Retry link.
3. **Material picker surface** — Android quotation picker no longer renders `unit_price_minor`; the material list model is nullable and carries `price_visible`/`cost_visible` (`MW-05`).

---

## 2. Updated authorization workflow

### 2.1 End-to-end actor-aware authorization flow

```mermaid
flowchart TD
    A[Client request] --> B{Transport credential}
    B -->|User JWT| C[require_client: user_from_token<br/>verify signature + active user]
    B -->|X-Service-Key local dev| D[require_client: transport=service_key<br/>kind=service, no actor yet]
    B -->|Workload JWT BFF| E[require_client: verify workload token<br/>transport=workload, kind=service]

    C --> F[require_actor / require_roles<br/>body-phone routes: resolve_actor(request, db, phone)]
    D --> G{Actor supplied?<br/>X-User-Token / X-Actor-Id / X-Actor-Phone / body phone}
    E --> G
    G -->|No| H[401 ACTOR_REQUIRED<br/>fail closed]
    G -->|Identifiers disagree| I[400 ACTOR_MISMATCH]
    G -->|Unknown actor| J[404 ACTOR_NOT_FOUND]
    G -->|Inactive actor| K[403 FORBIDDEN]
    G -->|Valid active user| F

    F --> L[Load roles from DB every request<br/>pricing/role/scope helpers]
    L --> M{Route dependency model}
    M -->|require_actor| N[Any active user<br/>record scope helper]
    M -->|require_roles| O[DB role intersection<br/>403 FORBIDDEN if missing]
    M -->|require_service_only| P[Service credential only<br/>workload needs scope=service:machine]
    M -->|public / public_bearer| Q[login, health, ready, metrics, auth/me]
    M -->|legacy_pilot_token| R[legacy pilot bearer; disabled in production]

    N --> S[Record-level authorization<br/>owner / manager / team / internal / inventory evidence]
    O --> S
    S --> T[Route returns scoped data]
    T --> U[Dashboard toApiError / page render:<br/>200 data or empty state, 401/403/404 banner, no silent global fallback]
```

### 2.2 BFF binary proxy sequence (updated fix)

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant P as Next proxy route<br/>(app/api/**)
    participant I as api.ts BFF client
    participant API as FastAPI backend
    participant DB as Database

    B->>P: GET /api/attachments/{id} (or service-report / export / finance)
    P->>P: getSession() + hasRole(page role set)
    alt no session / wrong role
        P-->>B: 401/403 with private,no-store + nosniff
    else authorised role
        P->>I: fetchAttachmentContent(id, session.phone)
        I->>API: Authorization: Bearer workload JWT<br/>X-Actor-Id + X-Actor-Phone (+ X-User-Token)
        API->>API: require_client (transport) -> require_actor
        API->>DB: load active actor + roles
        alt missing/invalid actor
            API-->>I: 401 ACTOR_REQUIRED / 403 / 404
            I-->>P: ApiError(status, code, message)
            P-->>B: mapped status + plain message + private,no-store + nosniff
        else actor resolved
            API->>DB: record scope check (owner / team / internal / inventory evidence)
            alt out of scope
                API-->>P: 403 FORBIDDEN
            else in scope
                API-->>P: 200 content + private,no-store + nosniff
                P-->>B: 200 stream + headers
            end
        end
    end
```

### 2.3 UX error-state decision flow

```mermaid
stateDiagram-v2
    [*] --> PageGate: navigate to dashboard page
    PageGate --> NoAccess: no matching role claim
    PageGate --> Load: requireRole passes (claims gate)
    Load --> Data: apiGet succeeds (200)
    Load --> Login: 401 SESSION_INVALID / ACTOR_REQUIRED
    Load --> Banner: 403 inactive / role denied
    Load --> NotFound: 404 detail
    Load --> SectionWarn: main 200, secondary request fails (non-404)

    Data --> Empty: zero rows
    Data --> Render: scoped rows
    Login --> [*]: plain message: session expired, sign in again
    Banner --> [*]: plain message + Retry link
    NotFound --> [*]: friendly not-found state
    SectionWarn --> [*]: warning banner naming failed sections + Retry
    Empty --> [*]: explicit EmptyState (never a fake global empty on error)
    Render --> [*]: role/record-scoped data only

    note right of PageGate
        Page gate is UX only.
        Backend require_actor/require_roles + record scope
        are the authoritative control (UX-07).
    end note
```

### 2.4 Transport vs authorization (state model)

```mermaid
flowchart LR
    subgraph Transport identity
        J[User JWT]
        K[Service key local dev]
        W[Workload JWT BFF]
    end
    subgraph Effective actor (resolved per request)
        U[Active DB user + DB roles]
    end
    subgraph Authorization
        AR[require_actor / require_roles]
        SC[Record scope helpers]
        MO[require_service_only + scope]
    end
    J --> U
    K -->|X-Actor-Phone / X-Actor-Id / X-User-Token| U
    W -->|X-Actor-Id / X-Actor-Phone / X-User-Token| U
    U --> AR --> SC
    K --> MO
    W -->|scope=service:machine| MO
    K -.->|missing actor| X[401 ACTOR_REQUIRED]
    W -.->|missing actor| X
```

---

## 3. Files changed by the revalidation pass

| Area | Files |
|---|---|
| Plain-language auth errors | `dashboard/infrastructure/api.ts`, `dashboard/infrastructure/api.test.ts` |
| Non-silent partial loads + warning style | `dashboard/app/(app)/tickets/[id]/page.tsx`, `dashboard/app/(app)/queue/[id]/page.tsx`, `dashboard/app/(app)/submissions/[id]/page.tsx`, `dashboard/app/globals.css` |
| Material picker UX (MW-05 follow-through) | `android/.../ui/commercial/QuotationFormScreen.kt`, `CommercialForms.kt`, `data/ServiceModels.kt`, `CommercialFormsTest.kt` |

## 4. Verification evidence

- Backend: `pytest tests -q` → **423 passed** (includes `test_mw13_security.py`, `test_route_authorization_matrix.py`, `test_mw05_pricing_visibility.py`).
- Dashboard: `npm run test` → **38 passed**; `npm run typecheck`, `npm run lint`, `npm run build` → pass.
- Android: `./gradlew :app:testDebugUnitTest` → pass.
- Contract/architecture: OpenAPI strict pass, API contract registry pass, service contracts current, architecture boundaries pass, PII scan pass, contract parity pass, route authorization matrix pass (124 routes), scripts tests 170 pass.

## 5. Residual UX items (not MW-13)

- **MW-06**: role mismatch/dead navigation (`/admin/materials` → `/inventory/materials`, truthful nav, RM ticket-link dead end).
- **MW-04**: Materials S1–S3 pricing/cost/chargeability form and `inventory_user` read-only commercial fields using `price_visible`/`cost_visible`.
- **T13 / MW-10**: notification routing/pending badge; **MW-11/MW-14**: audit read endpoints must reuse `mask_material_pricing` (DEC-07).
- **Session policy**: idle timeout, revocation and explicit CSRF origin allow-list remain named follow-ups from spec 25/27.
