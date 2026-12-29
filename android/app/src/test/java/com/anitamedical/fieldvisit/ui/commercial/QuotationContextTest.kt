package com.anitamedical.fieldvisit.ui.commercial

import com.anitamedical.fieldvisit.data.QuotationOut
import com.anitamedical.fieldvisit.util.MIME_DOCX
import com.anitamedical.fieldvisit.util.MIME_JPEG
import com.anitamedical.fieldvisit.util.MIME_PDF
import com.anitamedical.fieldvisit.util.MIME_PNG
import com.anitamedical.fieldvisit.util.MIME_WEBP
import com.anitamedical.fieldvisit.util.resolveQuotationMime
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CQW-03 §3 + §5.2: Step-5 context capture (note + ≤5 files, ≤10 MiB each)
 * and retry-safe submit orchestration.
 */
class QuotationContextTest {
    private fun pendingFile(
        name: String = "site.pdf",
        mime: String = MIME_PDF,
        size: Long = 1024,
        sha: String = "",
        localId: String = "local-$name",
        uploadedId: String? = null,
    ) = QuotationPendingFile(
        localId = localId,
        path = "/cache/$name",
        displayName = name,
        mime = mime,
        sizeBytes = size,
        sha256 = sha,
        idempotencyKey = "idem-$name",
        uploadedAttachmentId = uploadedId,
    )

    @Test
    fun descriptionLimitAcceptsAtBoundaryAndRejectsOver() {
        assertNull(descriptionError("a".repeat(MAX_NOTE_CHARS)))
        assertEquals(
            "Shorten the note to 2,000 characters or fewer.",
            descriptionError("a".repeat(MAX_NOTE_CHARS + 1)),
        )
        assertEquals("3 / 2,000 characters", descriptionCounter("abc"))
        val form = QuotationForm(
            lines = listOf(QuotationLineForm(materialId = "m-1", quantity = "1")),
            description = "x".repeat(MAX_NOTE_CHARS + 1),
        )
        assertTrue(form.validationMessages().contains("Shorten the note to 2,000 characters or fewer."))
        assertNull(form.toCreateRequest("ticket-1"))
        val ok = form.copy(description = "x".repeat(MAX_NOTE_CHARS))
        assertNotNull(ok.toCreateRequest("ticket-1"))
    }

    @Test
    fun allowedMimesAndMimeResolution() {
        setOf(MIME_JPEG, MIME_PNG, MIME_WEBP, MIME_PDF, MIME_DOCX).forEach { mime ->
            assertEquals(
                null,
                quotationFileError("file", mime, 1024, emptyList(), existingCount = 0),
            )
        }
        assertEquals(MIME_DOCX, resolveQuotationMime(MIME_DOCX, "brief.docx"))
        assertEquals(MIME_DOCX, resolveQuotationMime(null, "brief.docx"))
        assertEquals(MIME_DOCX, resolveQuotationMime("application/octet-stream", "brief.docx"))
        assertEquals(MIME_PDF, resolveQuotationMime(null, "notes.pdf"))
        assertEquals(MIME_PNG, resolveQuotationMime("image/png", "scan"))
        assertEquals(MIME_PNG, resolveQuotationMime("image/png", "weird.docx"))
        assertNull(resolveQuotationMime("application/msword", "old.doc"))
        assertNull(resolveQuotationMime("text/plain", "notes.txt"))
    }

    @Test
    fun oversizeFileBlockedWithFriendlyMessage() {
        val overLimit = MAX_QUOTATION_FILE_BYTES + 1
        assertEquals("10 MB", formatFileSize(MAX_QUOTATION_FILE_BYTES))
        assertEquals("10.01 MB", formatFileSize(overLimit))
        assertEquals("10.5 MB", formatFileSize(MAX_QUOTATION_FILE_BYTES + 512 * 1024))
        assertEquals(
            "“big.pdf” is 10.01 MB. Each file must be 10 MB or smaller.",
            quotationFileError("big.pdf", MIME_PDF, overLimit, emptyList(), existingCount = 0),
        )
        assertNull(
            quotationFileError("ok.pdf", MIME_PDF, MAX_QUOTATION_FILE_BYTES, emptyList(), existingCount = 0),
        )
    }

    @Test
    fun unsupportedTypeAndDuplicatesBlocked() {
        assertEquals(
            "That file type isn't supported. Choose a JPG, PNG, WebP, PDF or DOCX file.",
            quotationFileError("run.exe", "application/octet-stream", 10, emptyList(), 0),
        )
        val existing = listOf(pendingFile(name = "site.pdf", size = 1024, sha = "abc"))
        assertEquals(
            "“site.pdf” is already added.",
            quotationFileError("site.pdf", MIME_PDF, 1024, existing, 0),
        )
        assertEquals(
            "“other.pdf” is already added.",
            quotationFileError("other.pdf", MIME_PDF, 99, existing, 0, sha256 = "abc"),
        )
    }

    @Test
    fun fiveFileCapIncludesExistingAttachmentsAndBlocksSixth() {
        val fivePending = (1..5).map { i ->
            pendingFile(name = "f$i.pdf", size = 100L + i, localId = "l$i")
        }
        assertEquals(
            "You can add up to 5 files. Remove one to add another.",
            quotationFileError("six.pdf", MIME_PDF, 50, fivePending, existingCount = 0),
        )
        val fiveForm = QuotationForm(
            lines = listOf(QuotationLineForm(materialId = "m-1", quantity = "1")),
            pendingFiles = fivePending,
        )
        assertFalse(
            fiveForm.validationMessages().contains("You can add up to 5 files. Remove one to add another."),
        )
        assertNotNull(fiveForm.toCreateRequest("t-1"))
        val sixForm = fiveForm.copy(pendingFiles = fivePending + pendingFile(name = "six.pdf", localId = "l6"))
        assertTrue(sixForm.validationMessages().contains("You can add up to 5 files. Remove one to add another."))
        assertNull(sixForm.toCreateRequest("t-1"))

        val existing = listOf(QuotationExistingAttachment(id = "a1"), QuotationExistingAttachment(id = "a2"))
        val threePending = fivePending.take(3)
        assertEquals(
            "You can add up to 5 files. Remove one to add another.",
            quotationFileError("six.pdf", MIME_PDF, 50, threePending, existingCount = existing.size),
        )
    }

    @Test
    fun addPendingFileKeepsFormUnchangedOnError() {
        val base = QuotationForm(lines = emptyList())
        val accepted = addPendingFile(base, pendingFile())
        assertNull(accepted.error)
        assertEquals(1, accepted.form.pendingFiles.size)

        val rejected = addPendingFile(accepted.form, pendingFile(size = MAX_QUOTATION_FILE_BYTES + 1))
        assertNotNull(rejected.error)
        assertEquals(accepted.form, rejected.form)
    }

    @Test
    fun uploadFailureAbortsSubmitAndKeepsPendingSet() = runBlocking {
        val form = QuotationForm(
            lines = listOf(QuotationLineForm(materialId = "m-1", quantity = "1")),
            pendingFiles = listOf(
                pendingFile(name = "a.pdf", localId = "l1"),
                pendingFile(name = "b.pdf", localId = "l2"),
            ),
        )
        var createCalled = false
        val uploaded = mutableListOf<String>()
        var seenProgress: List<QuotationSaveProgress> = emptyList()
        val outcome = submitQuotationWithContext(
            form = form,
            ticketId = "ticket-1",
            quotationId = null,
            submissionKey = "key-1",
            onFormChange = {},
            onProgress = { seenProgress = seenProgress + it },
            upload = { file ->
                uploaded += file.localId
                if (file.localId == "l2") null else "att-${file.localId}"
            },
            submitCreate = { _, _ ->
                createCalled = true
                error("must not be called")
            },
            submitUpdate = { _, _, _ -> error("must not be called") },
        )
        assertTrue(outcome is QuotationSubmitOutcome.UploadFailed)
        outcome as QuotationSubmitOutcome.UploadFailed
        assertEquals("l2", outcome.file.localId)
        assertFalse(createCalled)
        assertEquals(listOf("l1", "l2"), uploaded)
        assertEquals(2, outcome.form.pendingFiles.size)
        assertEquals("att-l1", outcome.form.pendingFiles[0].uploadedAttachmentId)
        assertEquals(PendingFileState.UPLOAD_FAILED, outcome.form.pendingFiles[1].state)
        assertTrue(
            seenProgress.any { it.uploadingIndex == 1 && it.uploadingTotal == 2 },
        )
    }

    @Test
    fun retryAfterPartialUploadSkipsUploadedFilesAndDoesNotDoubleSubmit() = runBlocking {
        val form = QuotationForm(
            lines = listOf(QuotationLineForm(materialId = "m-1", quantity = "1")),
            pendingFiles = listOf(
                pendingFile(name = "a.pdf", localId = "l1"),
                pendingFile(name = "b.pdf", localId = "l2"),
            ),
        )
        // First attempt: l1 uploads, l2 fails.
        val first = submitQuotationWithContext(
            form = form,
            ticketId = "ticket-1",
            quotationId = null,
            submissionKey = "key-stable",
            onFormChange = {},
            onProgress = {},
            upload = { file -> if (file.localId == "l1") "att-l1" else null },
            submitCreate = { _, _ -> error("must not be called") },
            submitUpdate = { _, _, _ -> error("must not be called") },
        )
        assertTrue(first is QuotationSubmitOutcome.UploadFailed)
        val retained = (first as QuotationSubmitOutcome.UploadFailed).form

        // Second attempt: l1 is already uploaded so only l2 is uploaded.
        val uploadedOnRetry = mutableListOf<String>()
        var submittedKeys = mutableListOf<String>()
        var createCalls = 0
        val second = submitQuotationWithContext(
            form = retained,
            ticketId = "ticket-1",
            quotationId = null,
            submissionKey = "key-stable",
            onFormChange = {},
            onProgress = {},
            upload = { file ->
                uploadedOnRetry += file.localId
                "att-${file.localId}"
            },
            submitCreate = { request, key ->
                createCalls += 1
                submittedKeys += key
                assertEquals(listOf("att-l1", "att-l2"), request.attachmentIds)
                savedQuotation(id = "q-1")
            },
            submitUpdate = { _, _, _ -> error("must not be called") },
        )
        assertTrue(second is QuotationSubmitOutcome.Saved)
        assertEquals(listOf("l2"), uploadedOnRetry)
        assertEquals(1, createCalls)
        assertEquals(listOf("key-stable"), submittedKeys)
        val savedForm = (second as QuotationSubmitOutcome.Saved).form
        assertEquals(listOf("att-l1", "att-l2"), savedForm.attachmentIds())
    }

    @Test
    fun submitFailureRetainsUploadedIdsAndStableKeyForRetry() = runBlocking {
        val form = QuotationForm(
            lines = listOf(QuotationLineForm(materialId = "m-1", quantity = "1")),
            pendingFiles = listOf(pendingFile(name = "a.pdf", localId = "l1")),
        )
        val first = submitQuotationWithContext(
            form = form,
            ticketId = "ticket-1",
            quotationId = null,
            submissionKey = "key-stable",
            onFormChange = {},
            onProgress = {},
            upload = { "att-l1" },
            submitCreate = { _, _ -> throw IllegalStateException("timeout") },
            submitUpdate = { _, _, _ -> error("must not be called") },
        )
        assertTrue(first is QuotationSubmitOutcome.SubmitFailed)
        val retained = (first as QuotationSubmitOutcome.SubmitFailed).form
        assertEquals("att-l1", retained.pendingFiles.single().uploadedAttachmentId)

        var uploadsOnRetry = 0
        var keySeen: String? = null
        val second = submitQuotationWithContext(
            form = retained,
            ticketId = "ticket-1",
            quotationId = null,
            submissionKey = "key-stable",
            onFormChange = {},
            onProgress = {},
            upload = {
                uploadsOnRetry += 1
                "should-not-upload"
            },
            submitCreate = { _, key ->
                keySeen = key
                savedQuotation(id = "q-2")
            },
            submitUpdate = { _, _, _ -> error("must not be called") },
        )
        assertTrue(second is QuotationSubmitOutcome.Saved)
        assertEquals(0, uploadsOnRetry)
        assertEquals("key-stable", keySeen)
    }

    @Test
    fun editModeSendsCompleteContextSetOnUpdate() = runBlocking {
        val form = QuotationForm(
            lines = listOf(QuotationLineForm(materialId = "m-1", quantity = "1")),
            description = "New note",
            existingAttachments = listOf(QuotationExistingAttachment(id = "old-1")),
            pendingFiles = listOf(pendingFile(name = "n.pdf", localId = "l1")),
        )
        var updateBody: Pair<String, List<String>?>? = null
        val outcome = submitQuotationWithContext(
            form = form,
            ticketId = null,
            quotationId = "q-9",
            submissionKey = "key-edit",
            onFormChange = {},
            onProgress = {},
            upload = { "new-1" },
            submitCreate = { _, _ -> error("must not be called") },
            submitUpdate = { id, request, key ->
                assertEquals("key-edit", key)
                updateBody = id to request.attachmentIds
                savedQuotation(id = id)
            },
        )
        assertTrue(outcome is QuotationSubmitOutcome.Saved)
        assertEquals("q-9" to listOf("old-1", "new-1"), updateBody)
    }

    @Test
    fun validationBlocksSubmitBeforeUploads() = runBlocking {
        val form = QuotationForm(lines = emptyList())
        var uploads = 0
        val outcome = submitQuotationWithContext(
            form = form,
            ticketId = "ticket-1",
            quotationId = null,
            submissionKey = "k",
            onFormChange = {},
            onProgress = {},
            upload = {
                uploads += 1
                "att"
            },
            submitCreate = { _, _ -> error("must not be called") },
            submitUpdate = { _, _, _ -> error("must not be called") },
        )
        assertTrue(outcome is QuotationSubmitOutcome.Invalid)
        assertEquals(0, uploads)
    }

    @Test
    fun saveProgressTextIsSpecific() {
        assertNull(quotationSaveProgressText(null))
        assertEquals(
            "Uploading file 2 of 3…",
            quotationSaveProgressText(
                QuotationSaveProgress(uploadingIndex = 2, uploadingTotal = 3, saving = true),
            ),
        )
        assertEquals(
            "Saving quotation…",
            quotationSaveProgressText(QuotationSaveProgress(saving = true)),
        )
    }

    private fun savedQuotation(id: String) = QuotationOut(
        id = id,
        ticketId = "ticket-1",
        centreId = "centre-1",
        engineerId = "user-1",
        status = "draft",
        version = 1,
    )
}
