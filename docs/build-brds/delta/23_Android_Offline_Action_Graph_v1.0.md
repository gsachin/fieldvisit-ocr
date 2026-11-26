---
title: "Android Offline Action Graph"
subtitle: "Anita Field Service Platform — queue, dependency graph, replay and conflict spike"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Pure-Kotlin offline action graph for the Android field app"
keywords: "Android, offline, queue, dependency graph, replay, conflict, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-23-OAG |
| Document version | 1.0 |
| Status | **Spike implemented — Room/WorkManager adapter pending** |
| Date | 26 November 2026 |
| Owner | Android lead |
| Scope | Pure-Kotlin action graph for offline field work |
| Artifacts | `core/domain/.../offline/OfflineActionQueue.kt`, `OfflineActionQueueTest.kt` |
| Related | [Android Secure Session](22_Android_Secure_Session_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Action graph, dependency ordering, retry, pause and conflict tests |

---

# 1. Outcome

P0-10 is implemented as a **pure-Kotlin spike** in `:core:domain`:

- a typed `PendingAction` model with client ID and idempotency key;
- a dependency graph that runs a ticket before its observation/material/attachment;
- blocked dependants when a parent fails;
- retry backoff `1m → 5m → 30m → 2h → 6h`, then dead-letter;
- 401 pause that preserves the queue;
- sign-out pending-work detection and user-switch wipe;
- explicit conflict resolution: server wins, client wins or manual;
- cycle and duplicate-ID rejection.

**Tests:** 7 passed.

| Test | Behaviour |
|---|---|
| Ticket before dependants | Only the parent is ready until synced |
| Failed dependency | Dependants move to BLOCKED |
| Backoff | Attempts and next-attempt time follow the schedule |
| 401 pause | `ready()` is empty; work is preserved |
| User switch | Queue and server-ID map are cleared |
| Conflict | Manual blocks; client-wins requeues |
| Invalid graph | Cycles and duplicate IDs are rejected |

---

# 2. Model

```kotlin
data class PendingAction(
    val id: String,
    val type: OfflineActionType,
    val dependsOn: Set<String> = emptySet(),
    val clientId: String = id,
    val idempotencyKey: String = id,
    val payload: String = "",
    val state: OfflineActionState = PENDING,
    val attempts: Int = 0,
    val nextAttemptAt: Long = 0L,
    val lastError: String? = null,
    val createdAt: Long = 0L,
)
```

- `id` — local row key.
- `clientId` — stable client-generated ID used to reconcile a retry after a 5xx.
- `idempotencyKey` — sent to the server; never regenerated on replay.
- `dependsOn` — local action IDs that must be `SYNCED` before this action is ready.
- `payload` — serialized request body; no token or PII beyond the request.
- `state` — PENDING, IN_FLIGHT, SYNCED, FAILED, BLOCKED.

Queue states: ACTIVE, PAUSED_UNAUTHORIZED, SIGNED_OUT.

---

# 3. Dependency graph

The queue returns only actions whose dependencies are all `SYNCED`.

```text
CREATE_TICKET
   ├── OBSERVATION
   ├── MATERIAL_MOVEMENT
   └── ATTACHMENT
          └── COMPLETE_TICKET (requires the ticket and report evidence)
```

- A parent failure marks dependants `BLOCKED`.
- A cycle (`A -> B -> A`) is rejected at enqueue.
- A duplicate action ID is rejected.
- A 5xx-after-commit should query by `clientId` before retrying; the graph keeps the key stable.
- The server-ID map records the parent's server ID after sync so dependants can be rewritten.

---

# 4. Retry and pause policy

| Attempt | Delay |
|---:|---:|
| 1 | 1 minute |
| 2 | 5 minutes |
| 3 | 30 minutes |
| 4 | 2 hours |
| 5 | 6 hours, then FAILED (dead-letter) |

- `markRetryableFailure` keeps the same `idempotencyKey`.
- `pauseForUnauthorized()` stops `ready()` without clearing work; `resume()` restores it.
- `hasPendingWork()` returns true for PENDING, IN_FLIGHT or BLOCKED work.
- `clearForUserSwitch()` wipes the queue and server-ID map; sign-out should warn or block when work is pending.

This matches the Doc 07 policy: **401 preserves the same-user queue; user switch wipes it.**

---

# 5. Conflict policy

| Resolution | Result |
|---|---|
| SERVER_WINS | Action is `SYNCED`; local payload is not resent |
| CLIENT_WINS | Action returns to `PENDING`, attempts reset |
| MANUAL | Action is `BLOCKED` with a manual-resolution error |

No conflict is silently overwritten. The Android UI will show the current server state and the local action before the user chooses.

---

# 6. What remains

- Room tables for actions, dependencies, attachments and client-ID map.
- WorkManager unique work per user and network constraint.
- Attachment upload progress/retry and local file cleanup.
- Server 409 response mapping to the conflict UI.
- Sync indicator, manual retry and dead-letter UI.
- Runtime wiring into the existing repositories (the app still calls the API directly).
- Instrumented tests for process death, airplane mode and WorkManager.

These are the R1.1 offline implementation, not hidden parts of the spike.

---

# 7. Verification

```bash
cd android
./gradlew :core:domain:test
```

```text
7 tests passed
BUILD SUCCESSFUL
```

The graph is pure Kotlin; it has no Android dependency and runs in the JVM test suite.

---

# 8. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-10 Android offline action-graph spike | **Done** | Pure-Kotlin queue, graph, retry, pause and conflict tests |

P0-10 is complete as a spike. The Room/WorkManager adapter is a follow-up.
