package com.anitamedical.fieldvisit.data

import java.io.File
import java.time.Instant
import java.util.UUID
import kotlinx.coroutines.flow.first
import kotlinx.serialization.json.JsonElement
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody

class FieldRepository(
    private val api: FieldApi,
    private val settings: SettingsRepository,
) {
    suspend fun login(phone: String, password: String): Result<AuthUser> = runCatching {
        val response = api.login(LoginRequest(phone.trim(), password))
        settings.saveSession(
            token = response.accessToken,
            phone = response.user.phone,
            name = response.user.name,
            roles = response.user.roles.joinToString(","),
        )
        response.user
    }

    suspend fun signOut() {
        settings.clearSession()
    }

    suspend fun createSubmission(
        ocrText: String?,
        senderPhone: String,
        location: LocationInput? = null,
        kind: String = "centre",
    ): SubmissionOut = api.createSubmission(
        idempotencyKey = UUID.randomUUID().toString(),
        body = SubmissionCreate(
            messageId = UUID.randomUUID().toString(),
            senderPhone = senderPhone,
            kind = kind,
            ocrText = ocrText?.takeIf { it.isNotBlank() },
            location = location,
            capturedAt = Instant.now().toString(),
        ),
    )

    suspend fun uploadPhoto(
        submissionId: String,
        imagePath: String,
        kind: String = "centre_photo",
    ): AttachmentOut {
        val file = File(imagePath)
        check(file.exists()) { "The captured image is no longer on the device." }
        val body = file.asRequestBody("image/jpeg".toMediaType())
        val part = MultipartBody.Part.createFormData("file", file.name, body)
        val kindBody = kind.toRequestBody("text/plain".toMediaType())
        return api.uploadAttachment(
            submissionId = submissionId,
            idempotencyKey = UUID.randomUUID().toString(),
            kind = kindBody,
            file = part,
        )
    }

    suspend fun extractCentre(submissionId: String): CentreExtractResponse =
        api.extractCentre(
            submissionId = submissionId,
            idempotencyKey = UUID.randomUUID().toString(),
            body = CentreExtractRequest(),
        )

    suspend fun extractNameplate(submissionId: String): NameplateExtractResponse =
        api.extractNameplate(
            submissionId = submissionId,
            idempotencyKey = UUID.randomUUID().toString(),
            body = CentreExtractRequest(documentType = "nameplate"),
        )

    suspend fun patchSubmission(
        submissionId: String,
        data: Map<String, JsonElement>,
        warnings: List<String>? = null,
    ): SubmissionOut = api.patchSubmission(
        submissionId = submissionId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = SubmissionPatch(data = data, warnings = warnings),
    )

    suspend fun match(request: MatchRequest): MatchResponse = api.match(request)

    suspend fun propose(request: ProposalCreate): ProposalOut =
        api.propose(UUID.randomUUID().toString(), request)

    suspend fun myRequests(): List<ProposalOut> {
        val phone = settings.settings.first().phone.takeIf { it.isNotBlank() }
        return api.myRequests(limit = 50, requesterPhone = phone).items
    }

    suspend fun searchCentres(query: String): List<CentreOut> =
        api.centres(query = query.trim().ifBlank { null }).items

    suspend fun centre(centreId: String): CentreOut = api.centre(centreId)

    suspend fun serviceTypes(): List<ServiceTypeOut> = api.serviceTypes()

    suspend fun searchModels(query: String): List<EquipmentModelOut> =
        api.models(query = query.trim().ifBlank { null })

    suspend fun equipment(centreId: String): List<EquipmentOut> =
        api.equipment(centreId = centreId).items

    suspend fun createEquipment(request: EquipmentCreate): EquipmentOut =
        api.createEquipment(
            idempotencyKey = UUID.randomUUID().toString(),
            body = request,
        )

    suspend fun createTicket(request: TicketCreate): TicketOut =
        api.createTicket(
            idempotencyKey = UUID.randomUUID().toString(),
            body = request,
        )

    suspend fun tickets(): List<TicketOut> = api.tickets().items

    suspend fun ticket(ticketId: String): TicketOut = api.ticket(ticketId)

    suspend fun decideTicket(
        ticketId: String,
        decision: String,
        comment: String?,
    ): TicketOut = api.decideTicket(
        ticketId = ticketId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = TicketDecision(decision = decision, comment = comment),
    )

    suspend fun updateTicketStatus(ticketId: String, status: String): TicketOut =
        api.updateTicketStatus(
            ticketId = ticketId,
            idempotencyKey = UUID.randomUUID().toString(),
            body = TicketStatusUpdate(status = status),
        )

    suspend fun materials(query: String): List<MaterialOut> =
        api.materials(query = query.trim().ifBlank { null }).items

    suspend fun ticketMaterials(ticketId: String): List<MaterialTxnOut> =
        api.ticketMaterials(ticketId).items

    suspend fun addTicketMaterial(
        ticketId: String,
        request: MaterialTxnCreate,
    ): MaterialTxnOut = api.addTicketMaterial(
        ticketId = ticketId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = request,
    )

    suspend fun uploadTicketAttachment(
        ticketId: String,
        imagePath: String,
        kind: String,
    ): AttachmentOut {
        val file = File(imagePath)
        check(file.exists()) { "The selected image is no longer on the device." }
        val mime = when (file.extension.lowercase()) {
            "png" -> "image/png"
            "webp" -> "image/webp"
            "pdf" -> "application/pdf"
            else -> "image/jpeg"
        }
        val body = file.asRequestBody(mime.toMediaType())
        val part = MultipartBody.Part.createFormData("file", file.name, body)
        return api.uploadTicketAttachment(
            ticketId = ticketId,
            idempotencyKey = UUID.randomUUID().toString(),
            kind = kind.toRequestBody("text/plain".toMediaType()),
            file = part,
        )
    }

    suspend fun ticketVerification(ticketId: String): VerificationStatusOut =
        api.ticketVerification(ticketId)

    suspend fun issueTicketVerification(ticketId: String): VerificationIssueResponse =
        api.issueTicketVerification(ticketId)

    suspend fun verifyTicketCode(
        ticketId: String,
        code: String,
    ): VerificationVerifyResponse = api.verifyTicketCode(
        ticketId = ticketId,
        body = VerificationVerifyRequest(code = code),
    )

    suspend fun completeTicket(ticketId: String, notes: String): TicketOut =
        api.completeTicket(
            ticketId = ticketId,
            idempotencyKey = UUID.randomUUID().toString(),
            body = TicketCompleteRequest(completionNotes = notes),
        )

    suspend fun submitFeedback(
        ticketId: String,
        rating: Int,
        text: String?,
    ): TicketOut = api.ticketFeedback(
        ticketId = ticketId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = TicketFeedbackRequest(rating = rating, text = text),
    )
}
