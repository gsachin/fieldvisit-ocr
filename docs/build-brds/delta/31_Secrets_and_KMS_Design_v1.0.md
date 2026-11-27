---
title: "Secrets and KMS Design"
subtitle: "Anita Field Service Platform — secret store, workload identity and HMAC rotation"
author: "Security / SRE"
date: "Version 1.0 · 26 November 2026"
subject: "P0-18 implementation and production secret controls"
keywords: "secrets, KMS, workload identity, HMAC, rotation, break-glass"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-31-SECRETS |
| Document version | 1.0 |
| Status | Implemented — design spike and production guard active |
| Date | 26 November 2026 |
| Owner | Security / SRE |
| Scope | Secrets, workload identity, HMAC key IDs and pilot migration |
| Source decisions | Doc 06 §3.5, Doc 08 ADR-008, Doc 12, Doc 13 SEC-06 |
| Code | `backend/app/config.py`, `backend/app/security/secrets.py`, `backend/app/services/verification.py`, `backend/app/observability.py` |

# 1. Outcome

P0-18 establishes a vendor-neutral secret-provider contract while PD-08 remains unsigned. The implementation must not choose a production cloud vendor. It provides a local/test provider, a production adapter contract and fail-closed production startup validation.

# 2. Managed secret store

The production deployment uses a managed secret store or KMS-backed secret manager in the approved India region. Secret names are resolved by workload identity; values are not fetched as static environment variables, embedded in images or committed to git.

The adapter contract is:

```text
interface SecretProvider:
    get_secret(name: str) -> str
```

The production adapter must authenticate to the secret store using workload identity, require TLS and an audience-bound token, enforce least privilege, verify an exact secret name and environment, never emit the value in logs or exceptions, and support cache TTL plus fail behaviour documented in deployment runbooks.

PD-08 is unsigned, so no AWS, Azure or GCP SDK is installed and no vendor name is hard-coded. `ManagedSecretProvider` is a vendor-neutral skeleton; the selected platform supplies the concrete implementation before production.

# 3. Workload identity

| Identity | Allowed in pilot | Production |
|---|---|---|
| Dashboard BFF | Static `X-Service-Key` fallback | Workload identity plus short-lived exchanged service token |
| Android app | User JWT | User JWT only; never a service key |
| Backend service | Static key or local bearer fallback | mTLS/SPIFFE or equivalent workload identity, caller audience and request ID |
| Break-glass operator | Controlled two-person process | Vaulted, short-lived credential and audited action |

The production settings guard refuses `bff_identity_mode=service_key`. Existing dashboard interfaces and headers remain unchanged for the pilot; the workload path continues to send `Authorization: Bearer` plus `X-Actor-Id`, while the pilot path remains `X-Service-Key` plus `X-Actor-Phone`.

# 4. Secret names and environment separation

| Logical secret | Naming pattern | Access |
|---|---|---|
| BFF/JWT signing material | `anita/{environment}/jwt-signing` | BFF/backend only |
| Service identity token/credential | `anita/{environment}/service/{workload}` | Named workload |
| Verification HMAC active key | `anita/{environment}/hmac/{key-id}` | Backend verification service |
| Database credentials | `anita/{environment}/database` | Backend data workload |
| LLM API credential | `anita/{environment}/llm` | Extraction workload |
| AV provider credential | `anita/{environment}/av` | Evidence workload |
| Break-glass credential | `anita/{environment}/break-glass/{name}` | Two-person emergency access |

Allowed environments are `development`, `test`, `staging` and `production`; secret names are not shared across environments. Each environment has separate versions, IAM policy, audit stream and rotation schedule.

# 5. HMAC key IDs and rotation

A verification code stores only `HMAC(SHA-256(ticket-id || code, key))` and `hmac_key_id`. It never stores plaintext or the secret key.

- At issue/reissue, use `hmac_active_key_id`.
- At verify, resolve only the persisted key ID.
- `hmac_previous_key_ids` is a short, explicit key window.
- A previous key is valid only until every code issued under it has expired (`verification_ttl_minutes`).
- Rotation creates a new key ID and deploys old + new keys before removing the old key.
- Expired/unknown key IDs fail closed and direct the caller to issue a new code.
- Key versions, key ID and secret value never appear in audit payloads or API responses.

A migration stores `dev-hmac-v1` for existing pilot rows and retains their hashes. A subsequent reissue uses the active key ID. There is no silent hash re-encryption or plaintext code recovery.

# 6. Startup validation

`Settings` validates configuration before application startup. Production rejects:

- `environment=production/prod` with the pilot static service key;
- the pilot static JWT secret;
- the pilot static HMAC secret;
- `bff_identity_mode=service_key`;
- `secrets_provider` not set to `managed`;
- missing `secrets_configuration_uri`; or
- missing HMAC active key ID.

Development/test retain the current local fallback and named in-memory provider. No fallback is permitted by the production validator.

# 7. Break-glass

- One named account is pre-approved by the security lead and service head.
- Access is revoked after a short incident window and MFA/just-in-time elevation is required.
- Secret retrieval and privileged actions are written to an immutable audit stream with operator, purpose, ticket, workload and time.
- A second person approves activation; secrets are not emailed, screen-shared or committed.
- Access is reviewed immediately after the incident and all returned credentials are rotated.

# 8. Audit and recovery

Audit records key ID, event action and outcome; they do not contain key material or verification codes. Secret-store audit captures read, create, delete and policy-change events. Alerts cover secret failure, denied reads, unexpected key IDs and failed rotation drills.

Recovery uses a known-good key version, point-in-time secret-store restore and an active key that can verify only new codes. For verification HMAC compromise: issue and deploy a new key ID, invalidate active codes, require reissue and preserve an incident record. For a JWT signing compromise: rotate the signing key, revoke affected sessions and shorten TTL. For a database credential compromise: rotate the credential and reconnect workloads without changing contract fields.

# 9. Migration from the current pilot

1. Deploy `hmac_key_id` migration 0002; existing rows receive `dev-hmac-v1`.
2. Keep the development provider and static pilot values in test/development only.
3. Configure separate secret-store paths and workload identities in staging.
4. Deploy the vendor adapter selected after PD-08, with no vendor assumption in this repository.
5. Deploy old/new HMAC keys, reissue window and key-ID rotation.
6. Switch BFF to workload identity and short-lived token exchange.
7. Remove static service-key and JWT/HMAC pilot values from production configuration.
8. Verify contract harness, Android model parity and dashboard BFF interfaces remain unchanged.

# 10. Runtime controls

- Structured logs redact Authorization, Bearer, Cookie, token and named key-secret fields.
- Request logs contain method, route template, status, duration and request ID; they contain no bodies or credential headers.
- Evidence and audit metadata contain hashes and key IDs, never plaintext verification codes or secret values.
- API errors use stable codes and safe detail strings; key IDs are not returned to clients.
- Secret-provider exceptions are converted to startup or availability failures without including the secret name or provider response? The concrete adapter must not include secret values. Error responses remain stable.

# 11. Verification

P0-18 evidence includes production configuration tests, HMAC active/previous-key tests, a migration for key IDs, verification-code no-plaintext tests and secret redaction tests.

**Status:** P0-18 closes DISC-002 and SEC-06 as implemented controls, subject to the concrete production adapter and signed PD-08 before production deployment.
