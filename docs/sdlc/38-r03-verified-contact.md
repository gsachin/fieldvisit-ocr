> **Lens:** Product Owner + Security + Backend · **Inputs:** R-03 (`pending-issue-dec12.md` §R-03), BR-07/BR-22 trust rules, D-04 delivery (`24`), US-013 verification, T-14/SIM-swap risk · **Status:** IMPLEMENTED + TESTED (review refinements in §6) · **Date:** 2026-12-13

# R-03 — verified primary customer contact (design proposal)

## 1. Problem

`centres.phones` is a free-text JSON list (`backend/app/db/models/master.py:87`) with no verification state. Both outbound customer channels pick the **first value that normalises**:

- owner verification code at completion — `verification.issue` → `centres.resolve_customer_contact_phone` (`backend/app/services/verification.py:121`), failing with `409 NO_CUSTOMER_CONTACT` if none;
- feedback link after completion — `tickets.py:316` via the same helper (`backend/app/services/centres.py:413`).

D-04 phased the risk down (masked echo, delivery state, bounded reissue), but the recipient is still trusted because it was typed. A wrong or stale number sends a one-time code / customer feedback to the wrong person (T-14, SIM-swap).

## 2. Design

### 2.1 Data model (additive, migration `0021`)

**`centre_contact_verifications`** — append-only attempt history, one row per issued code:

| Column | Notes |
|---|---|
| `id` | UUID PK |
| `centre_id` | FK centres, indexed with status |
| `phone` | normalised E.164; **not** returned in full by the API (masked) |
| `code_hash`, `hmac_key_id` | same HMAC policy as `verification_codes` (never plaintext) |
| `expires_at`, `attempts`, `max_attempts` | reuse `VERIFICATION_TTL_MINUTES` / `VERIFICATION_MAX_ATTEMPTS` |
| `status` | `pending` / `verified` / `expired` / `locked` / `superseded` |
| `verified_at`, `verified_by` | FK users; who confirmed it |
| `created_by`, `request_id` | actor + trace |
| timestamps | mixin |

**`centres`** gains a read-path cache so delivery does not join history:
`primary_contact_phone` (normalised, nullable), `primary_contact_verified_at`, `primary_contact_verified_by` (FK users). Editing `phones` or setting a different primary clears the cache and requires re-verification.

A partial unique index keeps at most one `pending` row per centre.

### 2.2 Service (`centre_contact_verification.py`)

| Function | Behaviour |
|---|---|
| `issue(db, centre, phone, actor, settings)` | rate-limit per centre + actor (reuse the sliding window from `verification.py`), generate a 6-digit code, store only HMAC, `expires_in = VERIFICATION_TTL_MINUTES`, enqueue `centre_contact_code` via the R-06 registry (log provider today), audit `centre.contact_verification_issued`, supersede older pending rows |
| `verify(db, centre, code, actor)` | constant-time compare, attempt counter, `locked` at max attempts, `expired` past TTL; on success set the centre cache columns, mark row `verified`, audit `centre.contact_verification_verified` |
| `status(db, centre)` | masked phone (last 3), state, expiry, attempts left, `allowed_actions` |
| `clear(db, centre, actor, reason)` | revoke the verified contact (audited) — e.g. after a centre reports a change |

Recipient policy: the code is sent **only** to the phone being verified (never the engineer's device); the masked echo + `delivery_status` mirror D-04.

### 2.3 API (3 operations, audited)

| Route | Who | Notes |
|---|---|---|
| `POST /v1/centres/{id}/contact-verification` | centre/master-data/admin roles + service | body `{phone}`; issues (or re-issues) the code; 429 on the rate limit; 409 `CONTACT_VERIFICATION_LOCKED` |
| `POST /v1/centres/{id}/contact-verification/verify` | same, plus the field user for their assigned centre | body `{code}`; 422 wrong code with `attempts_remaining`, 409 expired/locked |
| `GET /v1/centres/{id}/contact-verification` | centre visibility | masked status only, never the full number |

No `PATCH /v1/centres` exists today; changing the primary contact is done through the verification issue call (the phone being verified becomes primary on success).

### 2.4 Delivery gating (the point of R-03)

`resolve_customer_contact_phone` becomes:

1. return `primary_contact_phone` **only if** it has `primary_contact_verified_at`;
2. otherwise raise `409 CONTACT_UNVERIFIED` with `allowed_actions=["verify_contact", "send_with_override"]` — replacing the generic `NO_CUSTOMER_CONTACT` at the verification and feedback call sites;
3. an explicit override (`override_reason`, role-gated to reporting manager / service, audited `centre.contact_delivery_override`) allows the old behaviour for the pilot, recorded on the delivery row.

This keeps the pilot operable while making an unverified recipient a visible, audited exception instead of the default.

### 2.5 Notification copy

Two templates in the existing registry: `centre_contact_code` ("`{code}` is your Anita contact verification code — valid for `{minutes}` minutes. Do not share it.") and `centre_contact_verified`. No provider change; dispatchability is proven with the log provider (real DLT remains I-01/PD-11).

## 3. Acceptance criteria

| ID | Criterion |
|---|---|
| AC-1 | A centre with no verified contact cannot deliver a code/feedback link; it gets `409 CONTACT_UNVERIFIED` with `verify_contact` + `send_with_override` actions |
| AC-2 | Correct code marks the contact verified and delivery then uses exactly that number |
| AC-3 | Wrong code decrements attempts; 5th failure locks; expiry requires a new issue; reissue supersedes the old pending row |
| AC-4 | Full phone never appears in API responses, audit rows or the outbox payload; only last 3 digits |
| AC-5 | Editing `phones` or clearing the contact revokes verification; next delivery needs re-verification or an audited override |
| AC-6 | Override requires a reason, is role-gated, and is recorded on the delivery row + audit |
| AC-7 | Rate limits: per centre and per actor, same window semantics as the ticket code |
| AC-8 | Migration `0021` up/down/up; contract regenerated (3 new ops); 10+ tests; existing 323 backend tests stay green |

## 4. Out of scope

- Real SMS/DLT delivery (I-01/PD-11) — this proves the flow with the log provider.
- Verifying **every** number in `phones`; one verified primary per centre is the exit criterion wording.
- Contact verification for **users** (ADR-003 identity) — separate concern.
- Retroactive verification of existing centres; they start unverified and use the audited override until verified (pilot path).

## 5. Open decisions (need approval)

1. **Scope of "verified":** one primary contact per centre (recommended) vs every number in the list.
2. **Who may issue/verify:** centre/master-data/admin + service (recommended), or field users too for their assigned centre? (Issue from the field is convenient but widens the wrong-recipient surface.)
3. **Delivery gating:** hard block unverified with a role-gated reason override (recommended) vs warn-and-send recorded as an exception.
4. **Contact-change flow:** verification call sets the primary (recommended) vs a new centre-contact change-request type needing approval.
5. **Default for existing centres:** unverified + audited override during the pilot (recommended) vs block immediately (stops feedback/verification delivery on existing data).

## 6. Review refinements and implementation (2026-12-13)

All five recommendations were approved; a pre-implementation review changed three details:

| Review finding | Refinement |
|---|---|
| A hard gate would break the pilot and the customer-mode tests | Gating is **config-driven** (`CONTACT_VERIFICATION_REQUIRED`, default `false`; set `true` in production). Tests/pilot keep the legacy resolver; the override path is audited |
| `centres._apply_update` is where `phones` actually changes (via change requests), not a centre `PATCH` | Added cache invalidation there: if the verified number is removed, verification is cleared, pending codes are superseded and `centre.contact_verification_cleared` is audited |
| The dispatcher only knew ticket codes (`VerificationCode` lookup + ticket AAD) | Outbox rows now carry `code_scope` + `code_reference`; the dispatcher resolves the scope, decrypts with the matching AES-GCM reference, and updates the contact row's delivery status |
| No centre-admin role / no engineer→centre assignment exists | Issuers/verifiers are `require_approver_or_service` (manager, master-data, system, service). No field-user path |
| Feedback delivery must not raise | Feedback skips customer messages when gating is on and the contact is unverified (feedback itself is still recorded); the verification-code path returns `409 CONTACT_UNVERIFIED` |

**Implemented:** migration `0021` (centre cache columns, `centre_contact_verifications`, outbox `code_scope`/`code_reference`); `services/centre_contact.py`; 3 operations on the centres router; `resolve_customer_contact_phone(require_verified=…)`; `verification.issue(allow_unverified, override_reason)` with role-gated override; change-request invalidation; templates `centre_contact_code`/`centre_contact_verified`; `CODE_TEMPLATES` + generic dispatcher; rate limiter per centre.

**Verification:** `tests/test_centre_contact_verification.py` (7 tests: issue/verify/audit, wrong-code lock, expiry, resolver gating, block+override, verified-contact delivery, phones-change revocation); full backend **330 passed**; scripts **151 passed**; OpenAPI strict **PASS** 85 paths / 105 operations / 145 schemas, 0 breaking / 0 additive; migration `0021` up/down/up on SQLite; table ownership 40/40; no new architecture violations (4 pre-existing backend edges).

**Still open:** real SMS/DLT (I-01/PD-11), `CONTACT_VERIFICATION_REQUIRED=true` must be set by ops for production enforcement, and no retroactive verification of existing centres (audited override until verified).

## 7. Production enablement (P-02)

`CONTACT_VERIFICATION_REQUIRED` is the switch (`backend/app/config.py`, default `false`). The pilot and tests keep the legacy resolver. No code, migration or contract change is required to turn it on.

1. **Verify the pilot centres first.** For each active centre, issue and verify the primary contact:
   - `POST /v1/centres/{centre_id}/contact-verification` with `{"phone": "..."}`
   - `POST /v1/centres/{centre_id}/contact-verification/verify` with the code
   - `GET /v1/centres/{centre_id}/contact-verification` returns the masked status (last three digits only).
2. **Enable.** Set `CONTACT_VERIFICATION_REQUIRED=true` in the production environment. With the Helm chart, use `backend.env.CONTACT_VERIFICATION_REQUIRED: "true"` (`.Values.backend.env` is rendered into the backend ConfigMap); a plain deployment sets it in its `.env` or secret-injected environment.
3. **Unverified centres.** They return `409 CONTACT_UNVERIFIED` on code/feedback delivery. Use the audited, role-gated override (`override_reason`) until verification is complete; feedback itself is still recorded, but customer messages are skipped.
4. **Confirm.** Check the delivery/outbox logs for `CONTACT_UNVERIFIED`/override entries and confirm every pilot centre is verified or has a recorded override.
5. **Roll back.** Set the flag to `false` and restart the backend. Verification rows, delivery state and the audit trail are untouched.
6. **Contact changes.** Editing a centre's `phones` through the change-request flow revokes verification; re-verify before the next delivery.

Existing centres are not verified retroactively: the audited override is the pilot path until each centre is verified.
