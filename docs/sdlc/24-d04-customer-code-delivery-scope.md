> **Lens:** PO (scope/value) · TPO (acceptance) · Architect + Security (HLD/LLD) · **Inputs:** `architecture/decision_log.json` D-04, `docs/build-brds/delta/09_Business_Decision_Briefs_v1.0.md` §5, `08_Production_Decision_ADR_Pack_v1.0.md` ADR-011/ADR-013, `32_Verification_Code_Control_Design_v1.0.md`, `modules/MOD-05-completion-reports.md` TRD-25, `stories/US-013-close-job-verification.md`, `23-defect-register.md` #11/#16 · **Engagement:** Brownfield · **Status:** PHASES 0–1 IMPLEMENTED + TESTED — PD-11 VENDOR/DLT + PHASE 2 PENDING (see §9–§10) · **Date:** 2026-12-06

# D-04 — Customer-Code Delivery Scope

## 1. Decision already on record

D-04 is **signed (condition)** in `architecture/decision_log.json` (2026-11-27, Anita business owner): **Option A** — the backend generates the six-digit code and delivers it to the verified customer/centre contact; the engineer only enters the code the customer reads back. ADR-013 fixes the policy: 6 digits, 15-minute TTL, **5 attempts**, one active code per ticket, manager reissue, per-ticket/IP limits, engineer never sees the code.

What is *not* decided yet, and what this scope must not silently invent:

| Open item | Owner | Source |
|---|---|---|
| SMS/WhatsApp provider selection (PD-11 / ADR-011) | Anita IT / legal | No provider, credentials, templates or DLT registration exist in the repo today |
| WhatsApp opt-in (D-08), if WhatsApp is chosen | Service ops / legal | `contracts/openapi/ntf.yaml` freeze conditions |
| Consent capture point for customer messaging | Service ops / security | Doc 09 §5.3(2), §5.4 |
| Fallback when there is no reachable customer phone, or delivery fails | Service ops | Doc 09 §5.3(5) — manager-approved exception, audited |

## 2. Current state (evidence, 2026-12-06)

Baseline: `backend/tests/test_verification.py` **10 passed** on the current working tree.

| Area | Today | Evidence |
|---|---|---|
| Code generation/storage | Correct and complete: CSPRNG 6-digit, HMAC-SHA256 + key ID only, one active code, 5 attempts, lock, reissue invalidates prior, rate limits, audit without the code | `backend/app/services/verification.py` |
| Production disclosure guard | `VERIFICATION_EXPOSE_CODE=false` is *required* in production; issue response then returns `code: null`, `delivery: customer_channel_pending` | `backend/app/config.py:230-231`, `api/v1/tickets.py:475-485` |
| **Customer delivery** | **Missing.** In customer mode the code is generated and hashed, but nobody receives it. The only outbox enqueue in `issue()` still goes to the *engineer* (`actor.phone`, `delivery="show_to_owner"`) and carries no code | `verification.py:156-166` |
| Issue authority | Pilot default: field engineer may issue. Production requires manager/service-desk (`VERIFICATION_ISSUE_REQUIRES_MANAGER`) — but the dashboard has no issue action, so flipping it today strands the field flow | `config.py:135,226-229`; dashboard has no verification endpoints |
| Recipient data | `Centre.phones` is a free-form JSON list — no designated/verified primary contact, no email field. A customer-phone resolver already exists for feedback (first reachable normalized phone) | `db/models/master.py:84`; `services/tickets.py:292-303` (defect #15 pattern) |
| Notification outbox | `notifications_outbox` exists (`phone`, `template_key`, `payload`, `status`, `attempts`, `next_attempt_at`, `sent_at`) — **no `channel`, no provider message ID, and no dispatcher in the backend**. Rows stay `pending` forever (age SLO exists in `app/slo.py`) | `db/models/control.py:45-63`; BRD §NotificationOutbox: "channel and dispatcher missing" |
| Android | Already handles `code == null` ("The code will be delivered to the customer") and only renders the big code when one is returned. Button still says "Get owner code" and copy still says "show it to the centre owner" | `CompletionViewModel.kt:71-73`, `CompletionScreen.kt:209-238` |
| Contracts | CMP lists `customer-held delivery` as planned surface; NTF contract has **no paths** (planned: internal dispatch/retry, provider webhooks, delivery receipts) | `architecture/api_contract_registry.json`, `contracts/openapi/ntf.yaml` |

**Net:** defects #11/#16 are mitigated in production by *hiding* the code, not by delivering it. Production mode today is a dead end: a correct code exists only as a hash and can never be read by the customer.

## 3. Critical design constraint — the code must travel, but never persist in plaintext

TAC-1 / CMP-03 / Doc 32 §4.7 require: no raw code in logs, audit, events, **or notification persistence**; the *provider request* may carry it. A naive outbox `payload={"code": ...}` would persist the plaintext code in `notifications_outbox.payload` and fail the signed D-04 security condition.

Recommended treatment (requires security sign-off before build):

1. `issue()` encrypts the code with a dedicated delivery-encryption key (from the managed secret provider, never the HMAC key) and stores **only ciphertext** on the outbox row (`code_ciphertext`, key ID alongside).
2. The dispatcher decrypts in memory only, immediately before the provider call, and **nulls `code_ciphertext` on any terminal status** (`sent`/`failed`/`expired`). A failed-then-retrying row keeps ciphertext only until `next_attempt_at` passes the code expiry, after which it is purged and the row marked `expired`.
3. Ciphertext, key ID and provider message ID are never logged; log lines carry ticket ID + outbox ID only.
4. Rejected alternative: synchronous provider call inside the issue request — couples issue latency/failure to the provider, loses retry, and still needs the code in flight; the outbox already exists precisely to avoid this.
5. Rejected alternative: storing the plaintext code in `payload` "because the DB is access-controlled" — violates the signed condition verbatim ("logs/outbox/audit contain no code" is tested as *plaintext* absence; ciphertext with a purged lifecycle is the defensible reading, and security must confirm it).

## 4. Scope

### Phase 0 — Custody plumbing (no external provider; buildable now)

Goal: in the repo, with a fake provider, the customer mode is internally true end-to-end. This is the phase that closes the "delivered to nobody" hole.

| # | Change | Touches |
|---|---|---|
| 0.1 | Shared customer-contact resolver: lift `_customer_contact_phone()` out of `services/tickets.py` into a shared service (identity or centres) reused by feedback and verification; returns first reachable normalized phone or `None`. Engineer cannot edit the recipient at completion (already true — centre phones change only via the approved change-request flow) | `services/tickets.py`, new shared helper, `services/verification.py` |
| 0.2 | `issue()` delivery branch: pilot/expose mode unchanged (`show_to_owner` to the acting field user, no code in outbox). Customer mode: enqueue to the **customer phone** with encrypted code (§3), `channel="sms"`, template `verification_code_customer`; **no enqueue to the actor**. No reachable phone → `409 NO_CUSTOMER_CONTACT`, `allowed_actions=["contact_service_desk"]`, and *no code is issued* | `services/verification.py`, `services/notifications.py` |
| 0.3 | Delivery state on the code row + masked status API (additive). Status returns masked recipient (`••• ••• 1234` style — last digits only) and delivery state; the engineer never sees the full number or the code | Migration `0006`, `db/models/service.py`, `api_schemas/tickets.py`, `services/verification.py:status_for()` |
| 0.4 | Generic outbox receipt columns: `channel`, `provider`, `provider_message_id`, `code_ciphertext`, `code_key_id`, `last_error_code` (provider error code only, no message body/PII) | Migration `0006`, `db/models/control.py`, `db/models/enums.py` |
| 0.5 | Minimal dispatcher in the monolith (NTF service extraction stays out of scope): claim due rows with `FOR UPDATE SKIP LOCKED`, backoff via `attempts`/`next_attempt_at`, terminal purge of ciphertext, delivery-status write-back onto the verification row. Follow the `services/_template/app/outbox.py` pattern including its stated production caveat (lease + retry) | `services/notifications.py` or new `services/notification_dispatch.py`, worker entrypoint/CLI per existing runbook pattern |
| 0.6 | Fake notification provider for local/staging (`VERIFICATION_DELIVERY_CHANNEL=log`): records would-be sends to the sink the tests assert on; reserved-range synthetic numbers only, per `20-ia15-pilot-uat-plan.md` §7 | New `integrations/notifications/` package mirroring `integrations/storage/` factory pattern |
| 0.7 | Android customer-mode UX: when `code == null`, copy becomes "Code sent to the centre contact ending •••123. Ask them to read it to you." + expiry/attempts from status; refresh-status action instead of a second "Get owner code" tap; keep pilot display path untouched | `CompletionScreen.kt`, `CompletionViewModel.kt`, `ServiceModels.kt` |
| 0.8 | Config: `VERIFICATION_DELIVERY_CHANNEL=none\|log\|sms` (+ `whatsapp` reserved), default `none` with today's pilot flags unchanged; production validation extended: expose-code=false **and** channel=none must fail startup (closes today's broken-prod hole) | `config.py`, `.env.example`, `test_secret_config.py` |

### Phase 1 — Provider integration (blocked on PD-11/D-08 decisions)

1. SMS provider adapter behind the Phase-0 provider protocol (factory-selected like storage); credentials via managed secrets; sender/DLT template ID from config. WhatsApp only if D-08 opt-in is signed — SMS is the recommended first channel: centres have phones but no email field, and SMS needs no customer app.
2. Consent gate: delivery is attempted only where consent is recorded for the centre contact; the consent capture point (centre onboarding/change-request) is a service-ops decision (§1) — until then, staging/pilot uses synthetic numbers with recorded test consent.
3. Receipts: provider webhook (signed, verified, internal-only route) and/or polling updates `provider_message_id`, sent/delivered timestamps and terminal status; `notification.requested` / delivery-result events remain **blocked-family** until their other blocking decisions clear — this scope does not unblock event emission by itself.
4. Failure handling: exponential retry to a bounded attempt count → `failed`; engineer-visible state becomes `delivery_failed` with allowed action `request_reissue` (manager/service-desk in production). Repeated-failure alert hooks into the existing NTF outbox-age SLI.
5. `contracts/openapi/ntf.yaml` planned surface gets real paths (internal dispatch + provider webhook) via the normal contract-freeze process; CMP `delivery` values become `show_to_owner` (pilot) / `customer_sms` — `customer_channel_pending` is retired.

### Phase 2 — Pilot/production cutover

1. Manager/service-desk issue path exists for the people who now hold the authority: dashboard ticket action (BFF, workload identity) *or* a documented service-desk phone procedure with the same API — decide in §1. Only then flip the production default story: `VERIFICATION_ISSUE_REQUIRES_MANAGER=true` is already prod-enforced; the pilot default flips per-ticket/environment once the manager path is operated daily.
2. UAT-26 evidence (`20-ia15-pilot-uat-plan.md` §6): delivery log, engineer-view screenshots, wrong-code-to-lockout, reissue; fraud test where the engineer cannot complete alone.
3. Close the residuals: `23-defect-register.md` #11 ("customer delivery remains the D-04 feature") and #16 ("pilot default remains field-issued until D-04/R1.1") updated with evidence links; pilot-plan gate D-04 (§3 of doc 20) marked satisfied by the decision record + Phase-2 evidence, not by this scope doc alone.

## 5. Data model (proposed, migration `0006`)

`verification_codes` adds: `delivery_channel` (`show_to_owner`|`sms`|…), `delivery_status` (`not_applicable`|`queued`|`sent`|`delivered`|`failed`|`expired`|`no_contact`), `masked_recipient` (last-3-digits display string, non-sensitive), `delivered_at`. Reissue resets delivery fields with the code.

`notifications_outbox` adds: `channel`, `provider`, `provider_message_id`, `code_ciphertext`, `code_key_id`, `last_error_code`. Existing rows default `channel="unknown"`; no backfill of historical rows (they are all stuck `pending` stubs from pilot flows and are out of scope to send).

API (additive only): `VerificationIssueResponse` gains `delivery_status`, `masked_recipient`; `VerificationStatusOut` gains the same delivery block. OpenAPI snapshot + `contracts/openapi/cmp.yaml` + Android DTO parity test updated together.

## 6. Acceptance — mapped to the signed D-04 conditions

| Signed condition (decision_log.json D-04) | Evidence required |
|---|---|
| Engineer API response contains no code; logs/outbox/audit contain no code; customer channel receives the code | Tests: hidden-mode issue returns `code: null`; plaintext code absent from audit rows, ticket events, outbox rows (ciphertext only) and captured logs; fake-provider sink receives the exact issued code once, for the customer phone and never the actor phone |
| Correct code completes; wrong fails; expired/locked show the right message; reissue works | Existing verification matrix (10 tests) stays green in both modes; customer-mode variants added |
| Fraud test: engineer cannot verify without a customer-provided code; replaying an old code fails | T-01 test: in customer mode the engineer's own issue response/screen/status expose no code and no full recipient; reissue invalidates the previous code (existing) |
| Consent and DLT/template registration in place for SMS | Phase-1 gate checklist (consent source recorded; DLT template ID in config) — **not** claimable in Phase 0 |

## 7. Out of scope

Customer app/code generation (Option B, unfunded) · email channel (no email on `Centre`) · signature-instead-of-code (Option D) · NTF/MOD-07 service extraction and event/backbone emission · Redis-backed rate limits (separate DISC/P0 item) · historical stuck outbox rows · changing attempt/TTL policy (ADR-013 fixed).

## 8. Risks

- **Wrong/unverified recipient (T-14, SIM swap, recycled numbers):** `Centre.phones` is unverified free data. Mitigation in scope: delivery only to the on-file centre phones, engineer cannot edit recipient at completion, masked echo so the engineer can sanity-check with the customer, reissue audit. Full contact-verification (OTP-confirmed primary contact) is a follow-on decision for service ops/security — flagged, not silently assumed.
- **Delivery-key custody:** the §3 encryption key joins the managed-secret bundle; loss = undeliverable in-flight codes (bounded by 15-min TTL; reissue recovers). Rotation behaviour mirrors the HMAC keyring pattern.
- **Provider/procurement slip (PD-11):** Phase 0 deliberately makes everything except the provider adapter shippable and testable without it; pilot stays on the expose-code path until Phase 2 evidence exists.
- **Manager-issue friction:** flipping #16's pilot default before the dashboard/service-desk path is operated would block completions. Sequence is explicit in Phase 2(1).

## 9. Phase 0 implementation record — 2026-12-06

Implemented exactly the Phase 0 rows above; Phase 1/2 items remain open.

| Area | Change |
|---|---|
| Shared resolver | `centres.resolve_customer_contact_phone()`; `tickets._customer_contact_phone` delegates. Allowlist edges `tickets→centres`, `verification→centres` added to `architecture/boundaries.json` |
| Custody branch | `verification.issue()`: customer mode (`VERIFICATION_EXPOSE_CODE=false`) resolves the centre phone first — none reachable → `409 NO_CUSTOMER_CONTACT` (`contact_service_desk`), no code issued. Enqueue goes to the customer phone (`verification_code_customer`, `channel=sms`), never the actor; reissue marks prior pending rows `CODE_SUPERSEDED` and purges their ciphertext. Pilot branch unchanged |
| Encryption at rest | `security/delivery_crypto.py`: AES-256-GCM (HKDF-derived key, random nonce, ticket ID as associated data); separate `DeliveryKeyring` in `security/secrets.py` (managed-bundle names `verification-delivery/<key-id>`, probed at startup in customer mode). Plaintext exists only in dispatcher memory |
| Dispatcher | `services/notifications.py`: `LogNotificationProvider` (fake sink), `build_notification_provider` (`none`→None, `log`→fake, `sms`→explicit Phase-1 error), `dispatch_pending` claims due rows `FOR UPDATE SKIP LOCKED`, backoff 30s×attempt, terminal `failed` at 3 attempts, expired/superseded purged; success sets `sent` + provider receipt and purges ciphertext. CLI: `python -m app.cli dispatch-notifications [--limit N]` |
| Schema/API | Migration `0006`; `verification_codes.delivery_*`/`masked_recipient` (last-3 display only) + outbox receipt columns; additive `delivery_status`/`masked_recipient`/`delivery_channel`/`delivered_at` on issue/status responses; `delivery` is now `customer_sms` in customer mode (`customer_channel_pending` retired). OpenAPI snapshot + 12 service contracts regenerated (6 additive properties, 0 breaking) |
| Config guards | `VERIFICATION_DELIVERY_CHANNEL=none\|log\|sms`, delivery key ID/secret settings; production requires a real channel, forbids `log`, static/short delivery secret (checked last in the validator to preserve earlier guards' precedence) |
| Android | DTO delivery fields with defaults; completion screen shows masked-recipient copy + delivery status, "Check code delivery" refresh and "Request a new code" on failed/expired; pilot code-display path untouched |

**Verification 2026-12-06:** backend **221 passed** (216 prior + 5 new in `tests/test_verification_delivery.py` covering exact-code delivery to the customer phone, custody/no-plaintext assertions, no-contact, supersede, bounded failure/purge, crypto binding/tamper); `scripts/tests` **131 passed**; OpenAPI strict PASS 0/0 after snapshot update; API/event registries, consumer contracts and contract parity PASS; Android `:app:testDebugUnitTest` BUILD SUCCESSFUL; dashboard boundary check PASS. Backend boundary check still reports 4 violations that pre-date this work (`commercial` service ×3 from the #13 pass, `tickets→identity` from the high-fix pass) — left untouched here, not introduced by D-04.

**Still open (Phase 1/2):** PD-11 SMS provider + DLT/consent (D-08 if WhatsApp), receipt webhook/`delivered` state, dashboard/service-desk manager-issue path and the #16 pilot-default flip, UAT-26 evidence.

## 10. Phase 1 implementation record — 2026-12-06 (provider scaffolding)

Implemented per the §4 Phase 1 plan, vendor-neutrally (PD-11 still owns vendor/DLT selection):

| Area | Change |
|---|---|
| SMS adapter | `integrations/notifications/sms.py`: `HttpSmsNotificationProvider` speaks a generic JSON gateway contract (`POST {SMS_PROVIDER_URL}`, Bearer key, `{to, sender?, template_key, message, variables{code,ticket_code,expires_at}}`); message templates are an explicit registry (unknown keys raise); provider message ID parsed from `id/message_id/provider_id/sms_id` (local fallback otherwise); non-2xx raises without leaking response bodies (which may echo the code) into errors/logs. Transport injectable for tests; stdlib urllib default with configurable timeout |
| Wiring | `build_notification_provider(channel=sms)` now constructs the adapter from `SMS_PROVIDER_URL/API_KEY/SENDER_ID/TIMEOUT_SECONDS` settings instead of raising the Phase-0 stub error; dispatcher retry/backoff/purge semantics unchanged |
| Production guard | `VERIFICATION_DELIVERY_CHANNEL=sms` in production now requires `SMS_PROVIDER_URL` (HTTPS outside localhost) + `SMS_PROVIDER_API_KEY`; `log` remains forbidden in production, so prod delivery is end-to-end real once a gateway is configured |

**Verification 2026-12-06:** backend **261 passed** (256 prior + 5 new: provider render/headers/message-id parsing, HTTP-error hygiene (code never in exception text), unknown-template rejection, factory URL-required + instance wiring, dispatcher end-to-end via fake transport (exact code in variables+message, ciphertext purged, provider receipt stored) and SMS prod-guard rejections); `scripts/tests` **131 passed**; OpenAPI unchanged (83 ops); backend boundary unchanged (same 4 pre-existing; adapter lives in `integrations/`, no service edges added).

**Still open (Phase 2 / PD-11):** vendor selection + DLT template registration, consent capture source, receipt webhook → `delivered` state, dashboard/service-desk manager-issue path + #16 pilot flip, UAT-26 evidence.
