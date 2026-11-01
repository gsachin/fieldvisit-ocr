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
    ): SubmissionOut = api.createSubmission(
        idempotencyKey = UUID.randomUUID().toString(),
        body = SubmissionCreate(
            messageId = UUID.randomUUID().toString(),
            senderPhone = senderPhone,
            kind = "centre",
            ocrText = ocrText?.takeIf { it.isNotBlank() },
            location = location,
            capturedAt = Instant.now().toString(),
        ),
    )

    suspend fun uploadCentrePhoto(
        submissionId: String,
        imagePath: String,
    ): AttachmentOut {
        val file = File(imagePath)
        check(file.exists()) { "The captured image is no longer on the device." }
        val body = file.asRequestBody("image/jpeg".toMediaType())
        val part = MultipartBody.Part.createFormData("file", file.name, body)
        val kind = "centre_photo".toRequestBody("text/plain".toMediaType())
        return api.uploadAttachment(
            submissionId = submissionId,
            idempotencyKey = UUID.randomUUID().toString(),
            kind = kind,
            file = part,
        )
    }

    suspend fun extractCentre(submissionId: String): CentreExtractResponse =
        api.extractCentre(
            submissionId = submissionId,
            idempotencyKey = UUID.randomUUID().toString(),
            body = CentreExtractRequest(),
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
}
