package com.anitamedical.fieldvisit.ui.commercial

import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.data.PurchaseOrderCreateRequest
import com.anitamedical.fieldvisit.data.PurchaseOrderLineIn
import com.anitamedical.fieldvisit.data.QuotationCreateRequest
import com.anitamedical.fieldvisit.data.QuotationLineIn
import com.anitamedical.fieldvisit.data.QuotationLineOut
import com.anitamedical.fieldvisit.data.QuotationOut
import com.anitamedical.fieldvisit.data.QuotationUpdateRequest
import com.anitamedical.fieldvisit.data.ServiceCatalogue
import com.anitamedical.fieldvisit.util.QUOTATION_ALLOWED_MIMES
import java.math.BigDecimal
import java.math.RoundingMode
import java.util.UUID

// Pure form/validation logic for the MOD-04 quotation + PO screens.
// Bounds mirror the backend schemas (api_schemas/commercial.py): the
// server re-validates everything and remains authoritative for totals.

private const val MAX_RATE_PAISE = 1_000_000_000L
private const val MAX_QUANTITY = 1_000_000.0
const val MAX_NOTE_CHARS = 2000
const val MAX_QUOTATION_FILES = 5
const val MAX_QUOTATION_FILE_BYTES = 10L * 1024 * 1024
const val KIND_QUOTATION_NOTE = "quotation_note"

/** Rupees text (Indian grouping commas allowed) → paise, half-up. */
fun parseRupeesToPaise(raw: String): Long? {
    val cleaned = raw.trim().replace(",", "").replace(" ", "")
    if (cleaned.isEmpty()) return null
    val value = runCatching { BigDecimal(cleaned) }.getOrNull() ?: return null
    val paise = value.multiply(BigDecimal(100)).setScale(0, RoundingMode.HALF_UP)
    val result = runCatching { paise.longValueExact() }.getOrNull() ?: return null
    return result.takeIf { it in 0..MAX_RATE_PAISE }
}

/** Percent text ("18", "2.5") → basis points (1800, 250). */
fun parsePercentToBp(raw: String): Int? {
    val cleaned = raw.trim().replace(",", "").replace("%", "").replace(" ", "")
    if (cleaned.isEmpty()) return null
    val value = runCatching { BigDecimal(cleaned) }.getOrNull() ?: return null
    val bp = value.multiply(BigDecimal(100)).setScale(0, RoundingMode.HALF_UP)
    val result = runCatching { bp.intValueExact() }.getOrNull() ?: return null
    return result.takeIf { it in 0..10_000 }
}

fun paiseToRupeesText(paise: Long): String =
    BigDecimal(paise).movePointLeft(2).stripTrailingZeros().toPlainString()

fun bpToPercentText(bp: Int): String =
    BigDecimal(bp).movePointLeft(2).stripTrailingZeros().toPlainString()

fun formatQuantity(quantity: Double): String =
    if (quantity == quantity.toLong().toDouble()) {
        quantity.toLong().toString()
    } else {
        BigDecimal(quantity.toString()).stripTrailingZeros().toPlainString()
    }

private fun parseQuantity(raw: String): Double? {
    val value = raw.trim().replace(',', '.').toDoubleOrNull() ?: return null
    return value.takeIf { it > 0 && it <= MAX_QUANTITY }
}

/**
 * Human-readable file size. Rounds **up** (never down) so a file just over
 * a limit can never be displayed as the limit itself (e.g. 10 MiB + 1 byte
 * must not read "10 MB").
 */
fun formatFileSize(bytes: Long): String = when {
    bytes >= 1024L * 1024L -> {
        val mb = BigDecimal(bytes)
            .divide(BigDecimal(1024L * 1024L), 2, RoundingMode.CEILING)
            .stripTrailingZeros()
            .toPlainString()
        "$mb MB"
    }
    bytes >= 1024L -> {
        val kb = BigDecimal(bytes)
            .divide(BigDecimal(1024L), 1, RoundingMode.CEILING)
            .stripTrailingZeros()
            .toPlainString()
        "$kb KB"
    }
    else -> "$bytes B"
}

/** Single source for the over-limit picker copy (exact rounded-up size). */
fun quotationOversizeMessage(displayName: String, sizeBytes: Long): String =
    "“$displayName” is ${formatFileSize(sizeBytes)}. Each file must be 10 MB or smaller."

// ---------------------------------------------------------------------------
// Role / variant (CQW-03 §2.3, R12)
// ---------------------------------------------------------------------------

enum class QuotationFormVariant { FIELD }

/**
 * Android ships only the field variant. Unknown, blank or otherwise
 * unrecognised roles must fall back to it (fail-closed: a user who cannot
 * see prices never sees price inputs).
 */
@Suppress("UNUSED_PARAMETER")
fun quotationFormVariant(rolesCsv: String): QuotationFormVariant {
    val roles = rolesCsv.split(',').map { it.trim() }.filter { it.isNotEmpty() }
    return when {
        roles.isEmpty() -> QuotationFormVariant.FIELD
        "field_visitor" in roles -> QuotationFormVariant.FIELD
        else -> QuotationFormVariant.FIELD
    }
}

// ---------------------------------------------------------------------------
// Quotation lines — price-free field capture
// ---------------------------------------------------------------------------

private fun newLocalId(): String = UUID.randomUUID().toString()

data class QuotationLineForm(
    val localId: String = newLocalId(),
    val kind: String = "part",
    val materialId: String? = null,
    val serviceId: String? = null,
    /** Read-only display identity from the master ("code · name"). */
    val label: String = "",
    /** Read-only unit hint from the material master; never sent. */
    val unitHint: String? = null,
    val quantity: String = "",
    /**
     * True for a line loaded from a pre-CQW draft that is not linked to the
     * Material or Service Master (no longer accepted from field actors).
     */
    val legacyFreeText: Boolean = false,
) {
    fun quantityValue(): Double? = parseQuantity(quantity)

    fun issues(): List<String> = buildList {
        val linkedToMaterial = materialId != null
        val linkedToService = serviceId != null
        if (legacyFreeText || linkedToMaterial == linkedToService) add("master")
        if (linkedToMaterial && kind != "part") add("kind")
        if (linkedToService && kind != "service") add("kind")
        if (quantityValue() == null) add("quantity")
    }

    /**
     * CQW-03 §2.1: the universal field payload. Quantity + master identity
     * only; money/HSN/unit/description are master/server-owned and omitted
     * (null → not serialized) so the payload lock can never see a client
     * price, not even a zero placeholder.
     */
    fun toLine(): QuotationLineIn? {
        if (issues().isNotEmpty()) return null
        return QuotationLineIn(
            kind = if (serviceId != null) "service" else "part",
            materialId = materialId,
            serviceId = serviceId,
            quantity = quantityValue()!!,
        )
    }

    companion object {
        fun fromMaterial(material: MaterialOut): QuotationLineForm =
            QuotationLineForm(
                kind = "part",
                materialId = material.id,
                label = "${material.code} · ${material.name}",
                unitHint = material.unit.takeIf { it.isNotBlank() },
            )

        /** T13/AND-03: a Service Master pick — identity and quantity only. */
        fun fromService(service: ServiceCatalogue): QuotationLineForm =
            QuotationLineForm(
                kind = "service",
                serviceId = service.id,
                label = "${service.code} · ${service.name}",
                quantity = "1",
            )

        fun fromQuotationLine(line: QuotationLineOut): QuotationLineForm {
            val serviceLinked = line.serviceId != null
            val materialLinked = line.materialId != null
            val linked = serviceLinked || materialLinked
            return QuotationLineForm(
                kind = if (serviceLinked) "service" else line.kind,
                materialId = line.materialId,
                serviceId = line.serviceId,
                label = line.description,
                unitHint = line.unit,
                quantity = formatQuantity(line.quantity),
                legacyFreeText = !linked,
            )
        }
    }
}

// ---------------------------------------------------------------------------
// Step-5 context: description + pending/existing files
// ---------------------------------------------------------------------------

data class QuotationExistingAttachment(
    val id: String,
    val filename: String? = null,
    val mime: String = "",
    val sizeBytes: Long = 0,
)

enum class PendingFileState { READY, UPLOADING, UPLOAD_FAILED }

data class QuotationPendingFile(
    val localId: String = newLocalId(),
    val path: String,
    val displayName: String,
    val mime: String,
    val sizeBytes: Long,
    val sha256: String = "",
    val idempotencyKey: String = UUID.randomUUID().toString(),
    val uploadedAttachmentId: String? = null,
    val state: PendingFileState = PendingFileState.READY,
)

data class QuotationSaveProgress(
    val uploadingIndex: Int? = null,
    val uploadingTotal: Int? = null,
    val saving: Boolean = false,
)

fun quotationSaveProgressText(progress: QuotationSaveProgress?): String? = when {
    progress == null -> null
    progress.uploadingIndex != null && progress.uploadingTotal != null ->
        "Uploading file ${progress.uploadingIndex} of ${progress.uploadingTotal}…"
    progress.saving -> "Saving quotation…"
    else -> null
}

fun descriptionError(raw: String): String? =
    if (raw.length > MAX_NOTE_CHARS) "Shorten the note to 2,000 characters or fewer." else null

fun descriptionCounter(raw: String): String = "${raw.length} / 2,000 characters"

/**
 * Validate a candidate file against the Step-5 constraints. Returns the
 * exact user-facing message, or null when the file is acceptable.
 */
fun quotationFileError(
    displayName: String,
    mime: String?,
    sizeBytes: Long,
    pendingFiles: List<QuotationPendingFile>,
    existingCount: Int,
    sha256: String = "",
): String? {
    if (mime == null || mime !in QUOTATION_ALLOWED_MIMES) {
        return "That file type isn't supported. Choose a JPG, PNG, WebP, PDF or DOCX file."
    }
    if (sizeBytes > MAX_QUOTATION_FILE_BYTES) {
        return quotationOversizeMessage(displayName, sizeBytes)
    }
    if (existingCount + pendingFiles.size >= MAX_QUOTATION_FILES) {
        return "You can add up to 5 files. Remove one to add another."
    }
    val duplicate = pendingFiles.any { existing ->
        (existing.displayName == displayName && existing.sizeBytes == sizeBytes) ||
            (sha256.isNotBlank() && existing.sha256 == sha256)
    }
    if (duplicate) return "“$displayName” is already added."
    return null
}

data class AddPendingFileResult(
    val form: QuotationForm,
    val error: String?,
)

fun addPendingFile(
    form: QuotationForm,
    file: QuotationPendingFile,
): AddPendingFileResult {
    val error = quotationFileError(
        displayName = file.displayName,
        mime = file.mime,
        sizeBytes = file.sizeBytes,
        pendingFiles = form.pendingFiles,
        existingCount = form.existingAttachments.size,
        sha256 = file.sha256,
    )
    if (error != null) return AddPendingFileResult(form, error)
    return AddPendingFileResult(
        form = form.copy(pendingFiles = form.pendingFiles + file),
        error = null,
    )
}

data class QuotationForm(
    val lines: List<QuotationLineForm> = emptyList(),
    val validUntil: String? = null,
    val description: String = "",
    val pendingFiles: List<QuotationPendingFile> = emptyList(),
    val existingAttachments: List<QuotationExistingAttachment> = emptyList(),
) {
    fun fileCount(): Int = existingAttachments.size + pendingFiles.size

    fun attachmentIds(): List<String> =
        (existingAttachments.map { it.id } + pendingFiles.mapNotNull { it.uploadedAttachmentId })
            .distinct()

    fun validationMessages(): List<String> = buildList {
        if (lines.isEmpty()) add("Add at least one part or service before saving.")
        lines.forEachIndexed { index, line ->
            val issues = line.issues()
            if ("master" in issues) {
                add("Remove line ${index + 1} and add the item from the master before saving.")
            } else {
                if ("kind" in issues) {
                    add("Remove line ${index + 1} and add the item from the master before saving.")
                }
                if ("quantity" in issues) add("Enter a quantity for line ${index + 1}.")
            }
        }
        descriptionError(description)?.let { add(it) }
        if (fileCount() > MAX_QUOTATION_FILES) {
            add("You can add up to 5 files. Remove one to add another.")
        }
    }

    @Deprecated("Use validationMessages() for human copy", ReplaceWith("validationMessages()"))
    fun missingFields(): List<String> = validationMessages()

    fun toCreateRequest(ticketId: String): QuotationCreateRequest? {
        if (validationMessages().isNotEmpty()) return null
        val lineRequests = lines.mapNotNull { it.toLine() }
        if (lineRequests.size != lines.size) return null
        return QuotationCreateRequest(
            ticketId = ticketId,
            lines = lineRequests,
            validUntil = validUntil,
            description = description.trim().takeIf { it.isNotBlank() },
            attachmentIds = attachmentIds(),
        )
    }

    fun toUpdateRequest(): QuotationUpdateRequest? {
        if (validationMessages().isNotEmpty()) return null
        val lineRequests = lines.mapNotNull { it.toLine() }
        if (lineRequests.size != lines.size) return null
        return QuotationUpdateRequest(
            lines = lineRequests,
            validUntil = validUntil,
            // PATCH semantics: "" explicitly clears the note; kept/new
            // attachment ids are the complete set (R6).
            description = description.trim(),
            attachmentIds = attachmentIds(),
        )
    }

    companion object {
        fun fromQuotation(quotation: QuotationOut): QuotationForm = QuotationForm(
            lines = quotation.lines.map { QuotationLineForm.fromQuotationLine(it) },
            validUntil = quotation.validUntil,
            description = quotation.description.orEmpty(),
            existingAttachments = quotation.attachments.map {
                QuotationExistingAttachment(
                    id = it.id,
                    filename = it.filename,
                    mime = it.mime,
                    sizeBytes = it.sizeBytes,
                )
            },
        )
    }
}

data class QuotationUploadOutcome(
    val form: QuotationForm,
    val failedFileLocalId: String? = null,
)

/**
 * Upload pending files sequentially. Each file keeps its pick-time
 * idempotency key and, once uploaded, its returned attachment id — a retry
 * after a partial failure therefore skips already-uploaded files and cannot
 * upload a file twice (CQW-03 §3.2, R5/R11).
 */
suspend fun uploadPendingQuotationFiles(
    form: QuotationForm,
    onProgress: (QuotationSaveProgress) -> Unit = {},
    onFormChange: (QuotationForm) -> Unit = {},
    upload: suspend (QuotationPendingFile) -> String?,
): QuotationUploadOutcome {
    var current = form
    val pending = current.pendingFiles.filter { it.uploadedAttachmentId == null }
    val total = pending.size
    pending.forEachIndexed { index, file ->
        current = current.copy(
            pendingFiles = current.pendingFiles.map {
                if (it.localId == file.localId) it.copy(state = PendingFileState.UPLOADING) else it
            },
        )
        onFormChange(current)
        onProgress(QuotationSaveProgress(uploadingIndex = index + 1, uploadingTotal = total, saving = true))
        val uploadedId = upload(file)
        if (uploadedId == null) {
            current = current.copy(
                pendingFiles = current.pendingFiles.map {
                    if (it.localId == file.localId) it.copy(state = PendingFileState.UPLOAD_FAILED) else it
                },
            )
            onFormChange(current)
            return QuotationUploadOutcome(current, failedFileLocalId = file.localId)
        }
        current = current.copy(
            pendingFiles = current.pendingFiles.map {
                if (it.localId == file.localId) {
                    it.copy(state = PendingFileState.READY, uploadedAttachmentId = uploadedId)
                } else {
                    it
                }
            },
        )
        onFormChange(current)
    }
    return QuotationUploadOutcome(current)
}

sealed class QuotationSubmitOutcome {
    data class Invalid(val messages: List<String>) : QuotationSubmitOutcome()
    data class UploadFailed(val form: QuotationForm, val file: QuotationPendingFile) : QuotationSubmitOutcome()
    data class SubmitFailed(val form: QuotationForm, val error: Throwable) : QuotationSubmitOutcome()
    data class Saved(val form: QuotationForm, val quotation: QuotationOut) : QuotationSubmitOutcome()
}

/**
 * Pure orchestration for a Step-5 save attempt (CQW-03 §3.2):
 * validate → upload pending files → create/update quotation with a stable
 * submission key. An upload failure aborts the quotation write and retains
 * the full pending set; a submit failure retains uploaded ids + key so a
 * retry cannot double-create.
 */
suspend fun submitQuotationWithContext(
    form: QuotationForm,
    ticketId: String?,
    quotationId: String?,
    submissionKey: String,
    onFormChange: (QuotationForm) -> Unit,
    onProgress: (QuotationSaveProgress) -> Unit,
    upload: suspend (QuotationPendingFile) -> String?,
    submitCreate: suspend (QuotationCreateRequest, String) -> QuotationOut,
    submitUpdate: suspend (String, QuotationUpdateRequest, String) -> QuotationOut,
): QuotationSubmitOutcome {
    val messages = form.validationMessages()
    if (messages.isNotEmpty()) return QuotationSubmitOutcome.Invalid(messages)
    val uploadOutcome = uploadPendingQuotationFiles(form, onProgress, onFormChange, upload)
    uploadOutcome.failedFileLocalId?.let { failedId ->
        val failed = uploadOutcome.form.pendingFiles.firstOrNull { it.localId == failedId }
        if (failed != null) return QuotationSubmitOutcome.UploadFailed(uploadOutcome.form, failed)
    }
    val current = uploadOutcome.form
    onProgress(QuotationSaveProgress(saving = true))
    return try {
        val saved = if (quotationId != null) {
            val request = requireNotNull(current.toUpdateRequest()) {
                "Add at least one part or service before saving."
            }
            submitUpdate(quotationId, request, submissionKey)
        } else {
            val request = requireNotNull(current.toCreateRequest(requireNotNull(ticketId))) {
                "Add at least one part or service before saving."
            }
            submitCreate(request, submissionKey)
        }
        QuotationSubmitOutcome.Saved(current, saved)
    } catch (error: Throwable) {
        if (error is kotlinx.coroutines.CancellationException) throw error
        QuotationSubmitOutcome.SubmitFailed(current, error)
    }
}

// ---------------------------------------------------------------------------
// Purchase order forms (unchanged preparer-side mechanics)
// ---------------------------------------------------------------------------

data class PurchaseOrderLineForm(
    val description: String = "",
    val hsnSac: String = "",
    val quantity: String = "",
    val rateRupees: String = "",
    val discountRupees: String = "",
    val gstPercent: String = "18",
) {
    fun quantityValue(): Double? = parseQuantity(quantity)

    fun ratePaise(): Long? = parseRupeesToPaise(rateRupees)

    fun discountPaise(): Long =
        if (discountRupees.isBlank()) 0L else parseRupeesToPaise(discountRupees) ?: -1L

    fun gstRateBp(): Int? = parsePercentToBp(gstPercent)

    fun issues(): List<String> = buildList {
        if (description.isBlank()) add("description")
        if (quantityValue() == null) add("quantity")
        if (ratePaise() == null) add("rate")
        if (discountPaise() < 0) add("discount")
        if (gstRateBp() == null) add("GST %")
        if (hsnSac.trim().length > 20) add("HSN/SAC (max 20 chars)")
    }

    fun toLine(): PurchaseOrderLineIn? {
        if (issues().isNotEmpty()) return null
        return PurchaseOrderLineIn(
            description = description.trim(),
            hsnSac = hsnSac.trim().takeIf { it.isNotBlank() },
            quantity = quantityValue()!!,
            ratePaise = ratePaise()!!,
            discountPaise = discountPaise(),
            gstRateBp = gstRateBp()!!,
        )
    }

    companion object {
        fun fromQuotationLine(line: QuotationLineOut): PurchaseOrderLineForm =
            PurchaseOrderLineForm(
                description = line.description,
                hsnSac = line.hsnSac.orEmpty(),
                quantity = formatQuantity(line.quantity),
                rateRupees = line.ratePaise?.let(::paiseToRupeesText).orEmpty(),
                discountRupees = line.discountPaise?.let(::paiseToRupeesText).orEmpty(),
                gstPercent = line.gstRateBp?.let(::bpToPercentText).orEmpty(),
            )
    }
}

data class PurchaseOrderForm(
    val poNumber: String = "",
    val poDate: String? = null,
    val lines: List<PurchaseOrderLineForm> = emptyList(),
) {
    fun missingFields(): List<String> = buildList {
        if (poNumber.isBlank()) add("customer PO number")
        if (lines.isEmpty()) add("at least one line")
        lines.forEachIndexed { index, line ->
            line.issues().forEach { issue -> add("line ${index + 1} $issue") }
        }
    }

    fun toRequest(quotationId: String): PurchaseOrderCreateRequest? {
        if (missingFields().isNotEmpty()) return null
        return PurchaseOrderCreateRequest(
            quotationId = quotationId,
            poNumber = poNumber.trim(),
            poDate = poDate,
            lines = lines.mapNotNull { it.toLine() },
        )
    }
}
