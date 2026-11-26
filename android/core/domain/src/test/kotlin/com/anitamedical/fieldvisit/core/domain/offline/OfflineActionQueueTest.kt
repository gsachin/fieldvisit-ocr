package com.anitamedical.fieldvisit.core.domain.offline

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OfflineActionQueueTest {
    private fun action(
        id: String,
        dependsOn: Set<String> = emptySet(),
        createdAt: Long = 0L,
    ) = PendingAction(
        id = id,
        type = OfflineActionType.OBSERVATION,
        dependsOn = dependsOn,
        clientId = "client-$id",
        idempotencyKey = "idem-$id",
        createdAt = createdAt,
    )

    @Test
    fun `runs a ticket before its dependent actions`() {
        val queue = OfflineActionQueue()
        queue.enqueueAll(
            listOf(
                action("observation", setOf("ticket"), createdAt = 2),
                action("ticket", createdAt = 1),
            ),
        ).getOrThrow()

        assertEquals(listOf("ticket"), queue.ready().map { it.id })
        queue.markInFlight("ticket").getOrThrow()
        queue.markSynced("ticket", "srv-1").getOrThrow()

        assertEquals(setOf("observation"), queue.ready().map { it.id }.toSet())
        assertEquals("srv-1", queue.serverId("client-ticket"))
    }

    @Test
    fun `blocks dependants when a dependency fails`() {
        val queue = OfflineActionQueue()
        queue.enqueueAll(listOf(action("ticket"), action("observation", setOf("ticket")))).getOrThrow()
        queue.markPermanentFailure("ticket", "rejected").getOrThrow()

        assertTrue(queue.ready().isEmpty())
        assertEquals(OfflineActionState.BLOCKED, queue.action("observation")?.state)
    }

    @Test
    fun `retries with backoff and then dead-letters`() {
        val queue = OfflineActionQueue()
        queue.enqueue(action("ticket")).getOrThrow()
        queue.markInFlight("ticket").getOrThrow()

        queue.markRetryableFailure("ticket", "timeout", now = 1_000L).getOrThrow()
        val retried = queue.action("ticket")!!
        assertEquals(OfflineActionState.PENDING, retried.state)
        assertEquals(1, retried.attempts)
        assertEquals(61_000L, retried.nextAttemptAt)
        assertEquals("idem-ticket", retried.idempotencyKey)

        repeat(4) {
            queue.markInFlight("ticket").getOrThrow()
            queue.markRetryableFailure("ticket", "timeout", now = 1_000L).getOrThrow()
        }
        assertEquals(OfflineActionState.FAILED, queue.action("ticket")?.state)
    }

    @Test
    fun `unauthorized pauses without losing work`() {
        val queue = OfflineActionQueue()
        queue.enqueue(action("ticket")).getOrThrow()
        queue.pauseForUnauthorized()

        assertTrue(queue.ready().isEmpty())
        assertTrue(queue.hasPendingWork())

        queue.resume()
        assertEquals(listOf("ticket"), queue.ready().map { it.id })
    }

    @Test
    fun `user switch wipes work and sign-out detects pending work`() {
        val queue = OfflineActionQueue()
        queue.enqueue(action("ticket")).getOrThrow()

        assertTrue(queue.hasPendingWork())
        queue.clearForUserSwitch()

        assertFalse(queue.hasPendingWork())
        assertTrue(queue.all().isEmpty())
        assertNull(queue.serverId("client-ticket"))
    }

    @Test
    fun `manual conflicts block and client-wins requeues`() {
        val queue = OfflineActionQueue()
        queue.enqueue(action("ticket")).getOrThrow()

        queue.resolveConflict("ticket", ConflictResolution.MANUAL).getOrThrow()
        assertEquals(OfflineActionState.BLOCKED, queue.action("ticket")?.state)

        queue.resolveConflict("ticket", ConflictResolution.CLIENT_WINS).getOrThrow()
        assertEquals(OfflineActionState.PENDING, queue.action("ticket")?.state)
    }

    @Test
    fun `rejects cycles and duplicate ids`() {
        val queue = OfflineActionQueue()
        val cycle = queue.enqueueAll(
            listOf(action("a", setOf("b")), action("b", setOf("a"))),
        )
        assertTrue(cycle.isFailure)

        queue.enqueue(action("c")).getOrThrow()
        assertTrue(queue.enqueue(action("c")).isFailure)
    }
}
