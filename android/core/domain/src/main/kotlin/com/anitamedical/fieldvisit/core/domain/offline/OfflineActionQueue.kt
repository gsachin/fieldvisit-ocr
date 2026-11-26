package com.anitamedical.fieldvisit.core.domain.offline

enum class OfflineActionType {
    CREATE_TICKET,
    OBSERVATION,
    MATERIAL_MOVEMENT,
    ATTACHMENT,
    COMPLETE_TICKET,
}

enum class OfflineActionState {
    PENDING,
    IN_FLIGHT,
    SYNCED,
    FAILED,
    BLOCKED,
}

enum class QueueState {
    ACTIVE,
    PAUSED_UNAUTHORIZED,
    SIGNED_OUT,
}

enum class ConflictResolution {
    SERVER_WINS,
    CLIENT_WINS,
    MANUAL,
}

data class PendingAction(
    val id: String,
    val type: OfflineActionType,
    val dependsOn: Set<String> = emptySet(),
    val clientId: String = id,
    val idempotencyKey: String = id,
    val payload: String = "",
    val state: OfflineActionState = OfflineActionState.PENDING,
    val attempts: Int = 0,
    val nextAttemptAt: Long = 0L,
    val lastError: String? = null,
    val createdAt: Long = 0L,
)

/**
 * Pure-Kotlin action graph for the offline queue.
 *
 * The graph is intentionally independent of Room/WorkManager. The Android
 * adapter stores [PendingAction] rows, calls [ready] for the next batch and
 * reports the result back. Replays keep the same idempotency key.
 */
class OfflineActionQueue {
    private val actions = linkedMapOf<String, PendingAction>()
    private val serverIds = mutableMapOf<String, String>()

    var state: QueueState = QueueState.ACTIVE
        private set

    fun enqueue(action: PendingAction): Result<Unit> {
        if (action.id.isBlank()) return Result.failure(IllegalArgumentException("Action id is required"))
        if (actions.containsKey(action.id)) {
            return Result.failure(IllegalArgumentException("Duplicate action id: ${action.id}"))
        }
        actions[action.id] = action
        return Result.success(Unit)
    }

    fun enqueueAll(batch: List<PendingAction>): Result<Unit> {
        val duplicate = batch.groupBy { it.id }.entries.firstOrNull { it.value.size > 1 }
        if (duplicate != null) {
            return Result.failure(IllegalArgumentException("Duplicate action id: ${duplicate.key}"))
        }
        batch.forEach { action ->
            if (action.id.isBlank()) {
                return Result.failure(IllegalArgumentException("Action id is required"))
            }
            if (actions.containsKey(action.id)) {
                return Result.failure(IllegalArgumentException("Duplicate action id: ${action.id}"))
            }
        }
        val merged = LinkedHashMap(actions)
        batch.forEach { merged[it.id] = it }
        val cycle = findCycle(merged)
        if (cycle != null) {
            return Result.failure(IllegalStateException("Dependency cycle: ${cycle.joinToString(" -> ")}"))
        }
        actions.putAll(merged)
        return Result.success(Unit)
    }

    fun all(): List<PendingAction> = actions.values.toList()

    fun action(id: String): PendingAction? = actions[id]

    /**
     * Returns actions that can run now. A pending action whose dependency is
     * failed or blocked is marked BLOCKED and is not returned.
     */
    fun ready(now: Long = System.currentTimeMillis()): List<PendingAction> {
        if (state != QueueState.ACTIVE) return emptyList()
        actions.values.toList().forEach { action ->
            if (action.state != OfflineActionState.PENDING) return@forEach
            val dependencyState = action.dependsOn.map { actions[it]?.state }
            if (dependencyState.any { it == OfflineActionState.FAILED || it == OfflineActionState.BLOCKED }) {
                update(action.id) {
                    it.copy(state = OfflineActionState.BLOCKED, lastError = "Dependency failed")
                }
            }
        }
        return actions.values
            .filter { it.state == OfflineActionState.PENDING && it.nextAttemptAt <= now }
            .filter { action -> action.dependsOn.all { actions[it]?.state == OfflineActionState.SYNCED } }
            .sortedWith(compareBy<PendingAction> { it.createdAt }.thenBy { it.id })
    }

    fun markInFlight(id: String): Result<Unit> = transition(id, setOf(OfflineActionState.PENDING), OfflineActionState.IN_FLIGHT)

    fun markSynced(id: String, serverId: String): Result<Unit> {
        val action = actions[id] ?: return Result.failure(IllegalArgumentException("Unknown action: $id"))
        if (action.state == OfflineActionState.SYNCED) return Result.success(Unit)
        if (action.state != OfflineActionState.IN_FLIGHT && action.state != OfflineActionState.PENDING) {
            return Result.failure(IllegalStateException("Cannot sync action in ${action.state}"))
        }
        actions[id] = action.copy(state = OfflineActionState.SYNCED, lastError = null)
        serverIds[action.clientId] = serverId
        return Result.success(Unit)
    }

    /**
     * Retries use the same idempotency key. The fifth failure moves the action
     * to FAILED (dead-letter) and blocks its dependants.
     */
    fun markRetryableFailure(id: String, error: String, now: Long): Result<Unit> {
        val action = actions[id] ?: return Result.failure(IllegalArgumentException("Unknown action: $id"))
        if (action.state != OfflineActionState.IN_FLIGHT) {
            return Result.failure(IllegalStateException("Cannot fail action in ${action.state}"))
        }
        val attempts = action.attempts + 1
        val next = if (attempts >= MAX_ATTEMPTS) {
            action.copy(
                state = OfflineActionState.FAILED,
                attempts = attempts,
                lastError = error,
                nextAttemptAt = 0L,
            )
        } else {
            action.copy(
                state = OfflineActionState.PENDING,
                attempts = attempts,
                lastError = error,
                nextAttemptAt = now + retryDelayMs(attempts),
            )
        }
        actions[id] = next
        return Result.success(Unit)
    }

    fun markPermanentFailure(id: String, error: String): Result<Unit> {
        val action = actions[id] ?: return Result.failure(IllegalArgumentException("Unknown action: $id"))
        actions[id] = action.copy(state = OfflineActionState.FAILED, lastError = error)
        return Result.success(Unit)
    }

    fun resolveConflict(id: String, resolution: ConflictResolution): Result<Unit> {
        val action = actions[id] ?: return Result.failure(IllegalArgumentException("Unknown action: $id"))
        actions[id] = when (resolution) {
            ConflictResolution.SERVER_WINS ->
                action.copy(state = OfflineActionState.SYNCED, lastError = "Resolved: server wins")
            ConflictResolution.CLIENT_WINS ->
                action.copy(state = OfflineActionState.PENDING, attempts = 0, nextAttemptAt = 0L, lastError = "Resolved: client wins")
            ConflictResolution.MANUAL ->
                action.copy(state = OfflineActionState.BLOCKED, lastError = "Manual conflict resolution required")
        }
        return Result.success(Unit)
    }

    fun pauseForUnauthorized() {
        state = QueueState.PAUSED_UNAUTHORIZED
    }

    fun resume() {
        if (state == QueueState.PAUSED_UNAUTHORIZED) state = QueueState.ACTIVE
    }

    /** True when local work must not be wiped on sign-out/user switch without a warning. */
    fun hasPendingWork(): Boolean = actions.values.any {
        it.state == OfflineActionState.PENDING ||
            it.state == OfflineActionState.IN_FLIGHT ||
            it.state == OfflineActionState.BLOCKED
    }

    /** User switch wipes all local work; sign-out only pauses and warns. */
    fun clearForUserSwitch() {
        actions.clear()
        serverIds.clear()
        state = QueueState.SIGNED_OUT
    }

    fun serverId(clientId: String): String? = serverIds[clientId]

    fun retryDelayMs(attempt: Int): Long = RETRY_SCHEDULE_MS.getOrElse(attempt - 1) { RETRY_SCHEDULE_MS.last() }

    private fun transition(
        id: String,
        from: Set<OfflineActionState>,
        to: OfflineActionState,
    ): Result<Unit> {
        val action = actions[id] ?: return Result.failure(IllegalArgumentException("Unknown action: $id"))
        if (action.state !in from) {
            return Result.failure(IllegalStateException("Cannot move action from ${action.state} to $to"))
        }
        actions[id] = action.copy(state = to)
        return Result.success(Unit)
    }

    private fun update(id: String, transform: (PendingAction) -> PendingAction) {
        actions[id]?.let { actions[id] = transform(it) }
    }

    private fun findCycle(graph: Map<String, PendingAction>): List<String>? {
        val visiting = mutableSetOf<String>()
        val visited = mutableSetOf<String>()
        val stack = mutableListOf<String>()

        fun visit(id: String): List<String>? {
            if (id in visiting) {
                val start = stack.indexOf(id)
                return if (start >= 0) stack.subList(start, stack.size) + id else listOf(id, id)
            }
            if (id in visited) return null
            visiting += id
            stack += id
            graph[id]?.dependsOn?.forEach { dependency ->
                visit(dependency)?.let { return it }
            }
            stack.removeAt(stack.lastIndex)
            visiting -= id
            visited += id
            return null
        }

        for (id in graph.keys) {
            visit(id)?.let { return it }
        }
        return null
    }

    private companion object {
        const val MAX_ATTEMPTS = 5
        val RETRY_SCHEDULE_MS = listOf(
            60_000L,
            300_000L,
            1_800_000L,
            7_200_000L,
            21_600_000L,
        )
    }
}
