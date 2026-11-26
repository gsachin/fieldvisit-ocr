---
title: "Android Secure Session and Endpoint Hardening"
subtitle: "Anita Field Service Platform — Keystore encryption, 401 policy, host allow-list and certificate pinning"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Android session storage and network endpoint security"
keywords: "Android, Keystore, AES-GCM, certificate pinning, 401, session, security"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-22-ASS |
| Document version | 1.0 |
| Status | **Implemented — deployment pins/host list remain a release input** |
| Date | 26 November 2026 |
| Owner | Android lead / Security |
| Scope | Secure session storage, 401 handling, endpoint allow-list and certificate pinning |
| Artifacts | `core/security/SessionCipher.kt`, `AesGcmCodec.kt`, `SettingsRepository`, `ApiClient`, `EndpointValidator` |
| Related | [Android Module Scaffold](21_Android_Module_Scaffold_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Keystore-backed session, legacy migration, 401 clear, host allow-list and pinning |

---

# 1. Outcome

P0-09 is implemented.

| Control | Implementation |
|---|---|
| Session storage | AES-256-GCM key in Android Keystore; ciphertext in Preferences DataStore |
| Encrypted fields | Token, phone, name and roles; base URL remains non-secret |
| Legacy migration | Plaintext values are encrypted on first start |
| Key invalidation | Decryption failure is treated as signed out, not a crash |
| 401 policy | A 401 outside `/v1/auth/login` clears the local session and returns to login |
| Endpoint allow-list | Release builds accept only approved host suffixes; debug also allows localhost |
| Certificate pinning | `CertificatePinner` is applied when host and SHA-256 pin are configured |

**Build and tests:** `:app:assembleDebug` succeeds; **31 app tests** and **4 core:security tests** pass.

---

# 2. Session encryption

`SessionCipher` generates a non-exportable AES-256 key in `AndroidKeyStore` under `anita_session_key_v1`.

`AesGcmCodec` stores:

```text
v1:Base64(12-byte random IV || AES-GCM ciphertext || 128-bit tag)
```

- A fresh random IV is used for every value.
- The prefix lets the app distinguish ciphertext from legacy plaintext.
- `SettingsRepository` encrypts token, phone, name and roles before writing DataStore.
- `migrateLegacySession()` encrypts old plaintext values on startup; a failed migration is non-fatal and the user can sign in again.
- If the Keystore key is invalidated, `decrypt` returns null and the app treats the session as signed out.

**Not encrypted:** base URL (not sensitive). **Not stored:** password.

---

# 3. 401 policy

`UnauthorizedInterceptor` checks every response:

- **401 on `/v1/auth/login`** — the wrong-password path; the login screen shows the error and the local session is not touched.
- **401 elsewhere** — the session is cleared (token, phone, name, roles). The base URL is preserved. MainActivity sees the blank token and returns to login.
- Local data other than the session is preserved. There is no v1 offline queue yet; when it is added, a 401 must preserve the same user's pending queue.

The callback launches on the application scope; it does not block the HTTP response.

---

# 4. Endpoint allow-list

`EndpointValidator.normalize` now requires an approved host:

| Build | Allowed hosts |
|---|---|
| Release | `ANITA_ALLOWED_API_HOSTS`, default `.trycloudflare.com,.anitamedical.com` |
| Debug | The above plus `localhost`, `127.0.0.1`, `10.0.2.2` |

The list is a comma-separated Gradle property. It is compiled into `BuildConfig.ALLOWED_API_HOSTS`. An unapproved host is rejected before saving.

This prevents a user-entered host from becoming a token destination in release builds. The app still enforces HTTPS and rejects paths/queries.

---

# 5. Certificate pinning

Pinning is configuration-driven:

```bash
./gradlew :app:assembleRelease \
  -PANITA_CERT_PIN_HOST=api.anitamedical.com \
  -PANITA_CERT_PIN_SHA256=<base64-sha256-of-spki>
```

- If both values are non-blank, `ApiClient` adds a `CertificatePinner` for that host.
- If either is blank, pinning is not applied; this is acceptable for debug, **not** for a production release.
- The pin applies only to the configured host; a different endpoint fails the TLS check.
- No production pin is stored in the repository; the deployment supplies it.

**Release gate:** the production build must set `ANITA_CERT_PIN_HOST` and `ANITA_CERT_PIN_SHA256`, or record an approved exception with a rotation plan.

---

# 6. Verification

```bash
cd android
./gradlew :core:security:testDebugUnitTest :app:testDebugUnitTest :app:assembleDebug
```

```text
core:security: 4 tests passed
app: 31 tests passed
BUILD SUCCESSFUL
```

`EndpointValidatorTest` now covers approved and unapproved hosts. `AesGcmCodecTest` covers round-trip, fresh IV, wrong key and plaintext rejection.

Architecture check:

```text
Android: 57 Kotlin files, 21 Gradle modules, 0 new violations
PASSED
```

---

# 7. What remains

- Actual production certificate pins and host list must be supplied at release.
- Refresh/rotation and server-side revocation remain IAM-06 work.
- Room encryption, `FLAG_SECURE` on code/report screens, screenshot policy and no-PII logging remain R1.1 Android hardening.
- The offline queue is not built; when it is, 401/expiry must preserve same-user pending work.
- Android instrumentation tests for Keystore behaviour require a device/emulator; the current tests cover the pure AES-GCM codec and endpoint validation.

---

# 8. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-09 Android secure session, endpoint and pinning | **Done** | Keystore cipher, 401 policy, allow-list, pinning hook, tests |

P0-09 is complete as a code baseline. The deployment pins and production host list are a release input, not a hidden code task.
