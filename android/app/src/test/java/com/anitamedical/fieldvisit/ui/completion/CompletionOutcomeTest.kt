package com.anitamedical.fieldvisit.ui.completion

import com.anitamedical.fieldvisit.data.MaterialTxnOut
import com.anitamedical.fieldvisit.data.TicketCompleteRequest
import com.anitamedical.fieldvisit.data.TicketOut
import java.time.LocalDate
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CompletionOutcomeTest {
    // Mirrors the ApiClient JSON configuration.
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    @Test
    fun completeRequiresNotesOnly() {
        assertNotNull(closeJobOutcomeError("complete", "  ", "", null))
        assertNull(closeJobOutcomeError("complete", "Replaced the filter.", "", null))
        // Notes are required for every outcome (backend schema min_length).
        assertNotNull(closeJobOutcomeError("parts_awaited", "ok", "Part ordered", null))
    }

    @Test
    fun partsAwaitedAndIncompleteRequireReason() {
        val followUp = LocalDate.of(2026, 12, 20)
        assertNotNull(closeJobOutcomeError("parts_awaited", "Paused work.", "", followUp))
        assertNull(
            closeJobOutcomeError(
                "parts_awaited",
                "Paused work.",
                "Compressor on order.",
                followUp,
            ),
        )
        // Follow-up date is optional for parts_awaited.
        assertNull(
            closeJobOutcomeError("parts_awaited", "Paused work.", "Compressor on order.", null),
        )
        assertNotNull(closeJobOutcomeError("incomplete", "Left site.", "  ", null))
        assertNull(
            closeJobOutcomeError(
                "incomplete",
                "Left site.",
                "Premises locked; site not ready.",
                null,
            ),
        )
    }

    @Test
    fun underObservationRequiresFollowUpDateButNotReason() {
        assertNotNull(
            closeJobOutcomeError("under_observation", "Left under watch.", "", null),
        )
        assertNull(
            closeJobOutcomeError(
                "under_observation",
                "Left under watch.",
                "",
                LocalDate.of(2026, 12, 27),
            ),
        )
    }

    @Test
    fun outcomeLabelsAndRules() {
        assertEquals("Job completed", closeJobOutcomeLabel("complete"))
        assertEquals("Parts awaited", closeJobOutcomeLabel("parts_awaited"))
        assertEquals("Under observation", closeJobOutcomeLabel("under_observation"))
        assertEquals("Incomplete", closeJobOutcomeLabel("incomplete"))
        assertTrue(closeJobOutcomeIsComplete("complete"))
        assertFalse(closeJobOutcomeIsComplete("incomplete"))
        assertTrue(closeJobOutcomeShowsFollowUp("parts_awaited"))
        assertFalse(closeJobOutcomeShowsFollowUp("incomplete"))
    }

    @Test
    fun nonCompleteRequestEncodesOutcomeFields() {
        val encoded = json.encodeToString(
            TicketCompleteRequest(
                completionNotes = "Work paused pending follow-up.",
                outcome = "parts_awaited",
                reason = "Compressor part on order.",
                followUpDate = "2026-12-20",
            ),
        )
        assertTrue(encoded.contains("\"outcome\":\"parts_awaited\""))
        assertTrue(encoded.contains("\"reason\":\"Compressor part on order.\""))
        assertTrue(encoded.contains("\"follow_up_date\":\"2026-12-20\""))
    }

    @Test
    fun completeRequestOmitsNullOutcomeFields() {
        val encoded = json.encodeToString(
            TicketCompleteRequest(completionNotes = "Job done."),
        )
        assertTrue(encoded.contains("\"outcome\":\"complete\""))
        assertFalse(encoded.contains("reason"))
        assertFalse(encoded.contains("follow_up_date"))
    }

    @Test
    fun replacementEvidenceRequiredListsReplacedMovementsWithoutEvidence() {
        val approvedReplaced = MaterialTxnOut(
            id = "txn-approved",
            materialId = "mat-1",
            materialCode = "MAT-001",
            materialName = "X-ray tube fuse",
            transactionType = "replaced",
            status = "approved",
            evidenceAttachmentId = null,
        )
        val proposedReplaced = approvedReplaced.copy(
            id = "txn-proposed",
            status = "proposed",
        )
        val evidencedReplaced = approvedReplaced.copy(
            id = "txn-with-evidence",
            evidenceAttachmentId = "attachment-1",
        )
        val rejectedReplaced = approvedReplaced.copy(
            id = "txn-rejected",
            status = "rejected",
        )
        val used = approvedReplaced.copy(
            id = "txn-used",
            transactionType = "used",
        )

        val pending = replacementEvidenceRequired(
            listOf(approvedReplaced, proposedReplaced, evidencedReplaced, rejectedReplaced, used),
        )
        assertEquals(listOf("txn-approved", "txn-proposed"), pending.map { it.id })
    }

    @Test
    fun decodesRecordedOutcomeOnTicket() {
        val payload = """
            {
              "id": "ticket-1",
              "status": "in_progress",
              "job_outcome": "under_observation",
              "job_outcome_reason": null,
              "follow_up_date": "2026-12-27",
              "outcome_recorded_at": "2026-12-06T10:00:00Z"
            }
        """.trimIndent()
        val ticket = json.decodeFromString<TicketOut>(payload)
        assertEquals("under_observation", ticket.jobOutcome)
        assertEquals(null, ticket.jobOutcomeReason)
        assertEquals("2026-12-27", ticket.followUpDate)
        assertEquals("2026-12-06T10:00:00Z", ticket.outcomeRecordedAt)
    }
}
