---
title: "Verification-Code Control Design"
subtitle: "Anita Field Service Platform — owner verification, attempts, rate limits, audit and delivery"
author: "Security / Backend"
date: "Version 1.0 · 26 November 2026"
subject: "P0-19 verification-code controls for the completion gate"
keywords: "verification code, owner code, HMAC, TTL, attempts, rate limit, audit, delivery receipt"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-32-VERIFY |
| Document version | 1.0 |
| Status | **Implemented — Phase 0 controls active; customer-held delivery remains R1.1** |
| Date | 26 November 2026 |
| Owner | Security / Backend |
| Scope | Issue, reissue, verification, attempt limits, rate limits, audit and cutover for the owner/centre code |
| Code | `backend/app/services/verification.py`, `backend/app/api/v1/tickets.py`, `backend/app/rate_limit.py`, `backend/app/config.py` |
| Tests | `backend/tests/test_verification.py`, `backend/tests/test_rate_limit.py` |
| Related | Control Book §5, ADR-013, SEC-06, Threat Model T-01/T-02, [Secrets and KMS Design](31_Secrets_and_KMS_Design_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Security / Backend | P0-19 control design, attempt/rate-limit alignment, audit key ID, cutover test and evidence |

---

# 1. Outcome

P0-19 closes the verification-control design gap while keeping the pilot flow working:

```text
field user issues code -> 6-digit CSPRNG -> HMAC-SHA256 with active key ID
                                               -> one active code per ticket
owner reads code -> field user submits -> attempt + rate windows -> verify
                                               ├─ verified: completion gate opens
                                               ├─ failed: attempt decremented
                                               ├─ locked: reissue by the service desk
                                               └─ expired: reissue
```

| Control | Value | Implementation |
|---|---|---|
| Code format | Six digits from a CSPRNG | `secrets.randbelow` |
| Active codes | One per ticket; reissue replaces the previous code | Unique `ticket_id`; hash/key/expiry overwritten |
| Storage | `HMAC-SHA256(ticket-id || code, key)` plus key ID | `VerificationCode.code_hash`, `hmac_key_id` |
| Plaintext | Never stored, logged, audited or persisted in outbox | Tests assert code absence |
| TTL | 15 minutes (configurable) | `verification_ttl_minutes` |
| Attempts | Five wrong attempts, then locked | `verification_max_attempts` |
| Rate limits | Ticket 5/15 min; actor 10/hour; IP 20/hour | In-memory sliding windows |
| Audit | Issue, verify, fail and expire events; key ID; no code | `audit.record` |
| Delivery | Pilot: shown once to the field user; target: verified customer | `delivery="show_to_owner"`; R1.1 |

**Verification:** the backend suite now reports **138 passing tests**, including 8 verification tests and 2 rate-limit tests. The contract, boundary, PII and dashboard gates remain green. The critical T-01 risk is **not closed** by this document; closing it requires the customer-held delivery path in R1.1.

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| Owner/centre code format, storage, TTL, attempts and lockout | Customer identity verification by an external provider |
| Per-ticket, per-actor and per-IP verification rate limits | Distributed rate limiting across replicas |
| Audit metadata and no-plaintext rules | Fraud scoring or a case-management workflow |
| Key-ID rotation, unknown-key failure and migration cutover | Selecting the SMS/WhatsApp/email provider (PD-13/D-04) |
| API behaviour and configuration | Removing the engineer-display path (R1.1 CMP-01/NTF-04/AND-21) |

The design follows the Control Book §5 and the proposed ADR-013. PD-13 remains **Proposed**; this document implements the recommended policy but does not sign the decision.

---

# 3. Threat context

| Threat | Current position | Control |
|---|---|---|
| **T-01** — engineer self-verifies with an app-issued code | **Critical and open.** The app still issues and displays the code to the field user. | Design target: verified customer/centre contact receives the code; engineer cannot issue, view or reset it. R1.1. |
| **T-02** — code brute force | Mitigated for a single code and a single process | Five attempts, lock, 15-minute TTL, ticket/actor/IP windows, audit |
| SEC-06 — rotation invalidates active codes or keeps old codes valid too long | Addressed | Key ID on each row; previous key valid only through the active TTL; unknown key fails closed |

The residual T-01 exposure is explicitly accepted for the single-tenant pilot only; it is not acceptable for production. The pilot note must travel with every release until the customer-held path is live.

---

# 4. Control model

## 4.1 Code lifecycle

| State | Meaning | Allowed actions |
|---|---|---|
| `not_issued` | No code row for the ticket | `issue_code` |
| `pending` | Active code; not verified or expired | `verify_code`, `issue_code` (reissue) |
| `failed` | At least one wrong attempt; attempts remain | `retry_code`, `issue_code` |
| `locked` | Attempt limit reached | `issue_new_code` |
| `expired` | TTL elapsed before verification | `issue_new_code` |
| `verified` | Owner confirmed | `complete_ticket` |

A code can be issued only while the ticket is `in_progress` or `awaiting_information`. A verified ticket cannot be issued a new code. Reissue replaces the hash, key ID, expiry and attempt counter in place, so the previous code stops working immediately.

## 4.2 Storage and key IDs

The stored value is `HMAC-SHA256(secret, "{ticket_id}:{code}")` in hexadecimal form. The row also stores the non-secret `hmac_key_id` used to create the hash. Verification resolves only the persisted key ID; it does not try every configured key.

- Active issue uses `hmac_active_key_id`.
- Previous key IDs are accepted only while listed in `hmac_previous_key_ids` and while their secrets remain configured.
- An unknown or retired key ID fails closed with `VERIFICATION_KEY_WINDOW_CLOSED` and does not consume an attempt.
- Key values, hashes and codes never appear in audit payloads, API responses, logs or outbox records.

The key ring and provider contract are defined in [Doc 31](31_Secrets_and_KMS_Design_v1.0.md). Production uses the managed provider after PD-08 is signed.

## 4.3 Attempts and lockout

| Field | Value |
|---|---|
| Maximum attempts | **5** (configurable 1–10) |
| Counter | Incremented only after a real hash mismatch |
| Lock | Set on the fifth mismatch; status becomes `locked` |
| Unknown key | Not counted as a wrong code; the caller is directed to reissue |
| Expired code | Not counted; expiry is recorded and reissue is offered |
| Successful verify | Sets `verified_at`; repeats return the verified result |

The default is aligned with ADR-013 and Control Book §5. Earlier code defaulted to three attempts, which contradicted the design (DISC-040, now closed).

## 4.4 Rate limits

| Window | Key | Limit | Period |
|---|---|---|---:|
| Ticket | `ticket:{uuid}` | 5 verify requests | 15 minutes |
| Actor | `actor:{user-uuid}` | 10 verify requests | 1 hour |
| IP | `ip:{client-host}` | 20 verify requests | 1 hour |

Checks run before the code is compared, in ticket → actor → IP order. A blocked request returns HTTP `429` with a problem document:

```json
{
  "type": "https://anita.local/problems/verification_rate_limited",
  "title": "Too many attempts",
  "status": 429,
  "code": "VERIFICATION_RATE_LIMITED",
  "allowed_actions": ["wait_and_retry"],
  "request_id": "..."
}
```

The response carries `Retry-After` in seconds. The limit applies to all verification requests, including repeats after a lock or verification; a completed or locked ticket does not need more checks.

**Process scope:** the windows are in-memory and per API process. A multi-worker or multi-replica deployment would multiply the effective limits. Production must move these counters to Redis or enforce them at the API gateway (DISC-042; P0-23/P0-24). The IP key uses the direct client address; behind a trusted proxy the deployment must supply the real client address rather than trusting an arbitrary `X-Forwarded-For` header.

## 4.5 Reissue

- Reissue is allowed while the ticket has not been verified and is still in progress.
- Reissue always creates a new code, resets attempts to zero, extends the TTL and uses the current active key ID.
- The previous code is invalid immediately because the stored hash is replaced.
- Every reissue is audited with the previous expiry/attempt state and the new expiry/attempt limit.
- **Gap:** the pilot still lets the assigned field user issue and reissue. Control Book §5 requires manager/service-desk reissue only; that restriction belongs to the customer-held path in R1.1 and is part of T-01.

## 4.6 Audit and ticket history

| Audit event | When | Payload |
|---|---|---|
| `verification.issued` | Code issued or reissued | Ticket, expiry, max attempts, non-secret key ID |
| `verification.verified` | Correct code | Result, timestamp, key ID |
| `verification.failed` | Wrong code | Attempt count, result, key ID |
| `verification.expired` | Verification attempted after TTL | Result, key ID |

The code itself is never written. Ticket events record `ticket.verification_issued`, `ticket.verification_verified` and `ticket.verification_failed`; their payloads contain attempt counts and timestamps, not the code. Audit rows carry the request ID for correlation.

**Observability:** HTTP 429 responses appear in the request metrics by route and status. A repeated-failure alert and a fraud-review queue are not yet implemented; they belong with the audit viewer and notification workstreams.

## 4.7 Delivery and receipt

| Stage | Pilot (current) | Target (R1.1) |
|---|---|---|
| Issuer | Assigned field user | Manager or service desk |
| Recipient | Field user shows the code to the owner | Verified customer/centre contact |
| Channel | App screen (`show_to_owner`) | SMS, WhatsApp, email or approved phone channel |
| Persistence | Outbox record contains no code | Provider request may carry the code; persistence and logs exclude it |
| Receipt | None | Provider message ID, channel, sent/delivered time, masked recipient reference, retry count |
| Consent | Not captured | Recorded before delivery |
| Failure | User can reissue | Retry and escalation with audit |

The outbox event `verification_code_ready` is addressed to the acting user and contains the ticket code (business reference), expiry and `delivery="show_to_owner"`. It does **not** contain the six-digit verification code. The delivery-receipt fields are a design target until a provider is selected and PD-13/D-04 are signed.

---

# 5. API behaviour

| Endpoint | Method | Result |
|---|---|---|
| `/v1/tickets/{id}/verification` | `GET` | Status, attempts, max attempts, expiry, verified time |
| `/v1/tickets/{id}/verification` | `POST` | Issue/reissue; returns the code once and `delivery="show_to_owner"` |
| `/v1/tickets/{id}/verify-code` | `POST` | Verify a six-digit code; returns result and allowed actions |

| Error | Status | Meaning |
|---|---:|---|
| `TICKET_NOT_IN_PROGRESS` | 409 | Code cannot be issued before work starts |
| `VERIFICATION_ALREADY_VERIFIED` | 409 | Ticket already confirmed |
| `VERIFICATION_NOT_ISSUED` | 409 | Verify attempted before issue |
| `VERIFICATION_KEY_WINDOW_CLOSED` | 409 | Row key ID is unknown/retired; reissue |
| `VERIFICATION_RATE_LIMITED` | 429 | Ticket/actor/IP window exhausted; honour `Retry-After` |

Existing response models and fields are unchanged except the `max_attempts` default, which now reports 5. The Android DTO defaults were aligned; the dashboard does not call these endpoints. The OpenAPI contract check reports no breaking or additive change.

---

# 6. Configuration

| Setting | Default | Purpose |
|---|---:|---|
| `VERIFICATION_TTL_MINUTES` | 15 | Code lifetime |
| `VERIFICATION_MAX_ATTEMPTS` | 5 | Wrong-attempt limit (clamped 1–10) |
| `VERIFICATION_RATE_LIMIT_PER_TICKET` | 5 | Ticket window count |
| `VERIFICATION_RATE_LIMIT_WINDOW_MINUTES` | 15 | Ticket window length |
| `VERIFICATION_IP_LIMIT_PER_HOUR` | 20 | Per-IP verify limit |
| `VERIFICATION_ACTOR_LIMIT_PER_HOUR` | 10 | Per-actor verify limit |
| `HMAC_ACTIVE_KEY_ID` | `dev-hmac-v1` | Active issue key ID |
| `HMAC_PREVIOUS_KEY_IDS` | empty | Rotation window |
| `HMAC_ACTIVE_SECRET` | dev fallback | Development only; managed provider in production |
| `HMAC_PREVIOUS_SECRETS` | empty | Development rotation window |

Production rejects the development HMAC secret, static service key and static JWT secret through the P0-18 startup guard. The four rate-limit settings must be reviewed with the API gateway limits at deployment.

---

# 7. Migration and key rotation

## 7.1 Migration 0002 cutover

Migration `0002_verification_hmac_key_id` adds `hmac_key_id` and stamps existing rows with `dev-hmac-v1`. Those rows were hashed with the former JWT-secret scheme, so an unexpired pre-migration code cannot verify under the HMAC key ring. The impact is bounded by the 15-minute TTL:

1. Deploy during a low-activity window.
2. Expect pre-migration codes to fail closed or be reissued; do not attempt plaintext recovery or silent re-hashing.
3. Reissue at the ticket when the owner is present.
4. Unknown/retired key IDs return `VERIFICATION_KEY_WINDOW_CLOSED` without consuming an attempt.

This cutover behaviour is documented and covered by a test (DISC-038, now closed).

## 7.2 Rotation

1. Create the new key ID and deploy it as active together with the current key in the previous window.
2. New issues use the new key ID; in-flight codes verify with the old key ID.
3. Keep the old key until every code issued under it has expired (at least the TTL).
4. Remove the old key ID and secret; unknown IDs fail closed.
5. Run a rotation drill and record the evidence before Gate 0.

A verification-code HMAC compromise requires immediate new-key deployment, invalidation of active codes, reissue and an incident record.

---

# 8. Delivery path and residual T-01

The pilot remains exposed to T-01: the field user can issue, read and enter the code without the customer. P0-19 cannot close that path without changing the Android flow and selecting a delivery provider.

The R1.1 target is:

```text
completion screen -> request code (manager/service desk only)
                  -> verify customer/centre contact and consent
                  -> provider delivery with receipt
                  -> customer reads code to the field user
                  -> field user verifies; no code on screen
```

Acceptance evidence for T-01 closure: no code in any field-user API response or screen; issue/reissue restricted to manager/service desk; recipient verification and consent; delivery receipt; fraud test where the engineer cannot complete alone. This is tracked under CMP-01, NTF-04 and AND-21.

---

# 9. Verification evidence

| Check | Result |
|---|---|
| Backend suite | **138 passed** |
| Verification tests | 8 — issue/verify, no plaintext, expiry/reissue, five-attempt lock, issue guard, reissue invalidation, unknown key fail-closed/recovery, per-actor limit |
| Rate-limit tests | 2 — window/retry-after and independent keys |
| Secret/key-ring tests | 5 — production guards and active/previous/unknown key IDs |
| Contract checks | OpenAPI, consumer manifests, Android parity: pass |
| Boundary checks | 0 new violations |
| PII scan | 489 files / 0 findings |

The tests assert that the code never appears in audit or outbox records, that the key ID does, that a fifth wrong attempt locks the code, that a sixth request is rate-limited, and that an unknown key fails closed without consuming an attempt.

---

# 10. Residual risks and next actions

| # | Item | Owner | Target |
|---|---|---|---|
| 1 | Close T-01 with customer-held code delivery | Backend / Android / Security | R1.1 CMP-01/NTF-04/AND-21 |
| 2 | Sign PD-13 and D-04 (verification and delivery policy) | Service head / business owner | Before R1.1 |
| 3 | Move rate windows to Redis or the API gateway | SRE / Backend | P0-23/P0-24 |
| 4 | Add repeated-failure alert and fraud-review queue | Security / SRE | Audit viewer workstream |
| 5 | Implement delivery receipt fields with the chosen provider | Backend / Integrations | R1.1 |
| 6 | Enforce manager/service-desk-only issue and reissue | Backend / Dashboard | R1.1 |
| 7 | Refresh the step 1–2 `docs/lld.md` verification table, which still shows the superseded three-attempt default and no key ID | Architect / Backend | P0-20/P0-28 |

**Status:** P0-19 is implemented as a Phase 0 control. It does not close T-01 and does not sign PD-13; both remain explicit prerequisites for the pilot gate.
