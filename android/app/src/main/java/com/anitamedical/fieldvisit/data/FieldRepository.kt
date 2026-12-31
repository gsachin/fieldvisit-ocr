package com.anitamedical.fieldvisit.data

import java.io.File
import java.time.Instant
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody

/** Upload MIME type by file extension (evidence pipeline re-sniffs content). */
internal fun uploadMimeType(fileName: String): String =
    when (fileName.substringAfterLast('.', "").lowercase()) {
        "png" -> "image/png"
        "webp" -> "image/webp"
        "pdf" -> "application/pdf"
        "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        "jpg", "jpeg" -> "image/jpeg"
        else -> "application/octet-stream"
    }

class FieldRepository(
    private val api: FieldApi,
    private val settings: SettingsRepository,
    // Raw binary download (service-report PDF); wired to ApiClient.download
    // in AppContainer so interceptors/redirects match the JSON calls.
    private val downloadFile: suspend (String) -> ByteArray,
    // Material images use the same authenticated client but keep a validating
    // ETag/SHA cache so repeated views do not re-download the bytes.
    private val downloadImage: suspend (String, String?) -> ImageDownload,
    private val imageCache: MaterialImageCache,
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

    /**
     * Phase 1 OIDC login completion: exchange the authorization code
     * (blocking token POST on IO), resolve the local user through the
     * backend with the new access token, then persist the session with
     * the rotating refresh token (encrypted at rest in SettingsRepository).
     */
    suspend fun loginWithOidcCode(code: String, verifier: String): Result<AuthUser> = runCatching {
        val tokens = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            OidcClient.exchangeCodeBlocking(code, verifier)
        }
        val user = api.meWithToken("Bearer ${tokens.accessToken}")
        settings.saveSession(
            token = tokens.accessToken,
            phone = user.phone,
            name = user.name,
            roles = user.roles.joinToString(","),
            refreshToken = tokens.refreshToken,
        )
        user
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

    suspend fun proposeUpdate(
        centreId: String,
        request: UpdateRequestCreate,
    ): ProposalOut =
        api.proposeUpdate(centreId, UUID.randomUUID().toString(), request)

    suspend fun myRequests(): List<ProposalOut> {
        val phone = settings.settings.first().phone.takeIf { it.isNotBlank() }
        return api.myRequests(limit = 50, requesterPhone = phone).items
    }

    suspend fun myRequest(requestId: String): ProposalOut =
        api.changeRequest(requestId)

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

    /** T13/AND-03: search the Service Master for the quotation picker. */
    suspend fun services(query: String): List<ServiceCatalogue> =
        api.serviceCatalogue(query = query.trim().ifBlank { null })

    suspend fun materialByBarcode(code: String): MaterialWithAvailability =
        api.materialByBarcode(code.trim())

    /**
     * Load a material image, reusing the cached bytes when the server ETag
     * (SHA-256) matches. A 404 means the master has no image; the cache entry
     * is cleared and the caller shows the placeholder.
     */
    suspend fun materialImage(materialId: String): ByteArray? = withContext(Dispatchers.IO) {
        val cachedBytes = imageCache.read(materialId)
        val cachedEtag = imageCache.etag(materialId)
        val result = try {
            downloadImage(
                "v1/materials/$materialId/image",
                if (cachedBytes != null) cachedEtag else null,
            )
        } catch (error: ApiException) {
            if (error.code == 404) {
                imageCache.clear(materialId)
                return@withContext null
            }
            throw error
        }
        if (result.notModified) {
            return@withContext cachedBytes
        }
        val bytes = result.bytes ?: return@withContext null
        imageCache.store(materialId, bytes, result.etag)
        bytes
    }

    suspend fun availability(materialId: String? = null): List<AvailabilityOut> =
        api.availability(materialId = materialId).items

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

    suspend fun attachTicketMaterialEvidence(
        ticketId: String,
        transactionId: String,
        evidenceAttachmentId: String,
    ): MaterialTxnOut = api.attachTicketMaterialEvidence(
        ticketId = ticketId,
        transactionId = transactionId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = MaterialEvidenceUpdateRequest(evidenceAttachmentId = evidenceAttachmentId),
    )

    suspend fun uploadTicketAttachment(
        ticketId: String,
        imagePath: String,
        kind: String,
        idempotencyKey: String = UUID.randomUUID().toString(),
        mimeType: String? = null,
        uploadName: String? = null,
    ): AttachmentOut {
        val file = File(imagePath)
        check(file.exists()) { "The selected file is no longer on the device." }
        val resolvedMime = mimeType ?: uploadMimeType(file.name)
        val fileName = uploadName?.takeIf { it.isNotBlank() } ?: file.name
        val body = file.asRequestBody(resolvedMime.toMediaType())
        val part = MultipartBody.Part.createFormData("file", fileName, body)
        return api.uploadTicketAttachment(
            ticketId = ticketId,
            idempotencyKey = idempotencyKey,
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

    suspend fun completeTicket(
        ticketId: String,
        notes: String,
        outcome: String = "complete",
        reason: String? = null,
        followUpDate: String? = null,
    ): TicketOut = api.completeTicket(
        ticketId = ticketId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = TicketCompleteRequest(
            completionNotes = notes,
            outcome = outcome,
            reason = reason?.trim()?.takeIf { it.isNotBlank() },
            followUpDate = followUpDate,
        ),
    )

    // US-012 service report: metadata, generation and PDF download.
    // The PDF bytes travel outside Retrofit (binary + storage redirect).
    suspend fun serviceReport(ticketId: String): ServiceReportOut =
        api.serviceReport(ticketId)

    suspend fun generateServiceReportPdf(
        ticketId: String,
        force: Boolean = false,
    ): ServiceReportOut = api.generateServiceReportPdf(
        ticketId = ticketId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = ServiceReportPdfGenerateRequest(force = force),
    )

    suspend fun downloadServiceReportPdf(ticketId: String): ByteArray =
        downloadFile("v1/tickets/$ticketId/service-report/pdf")

    /** Signed customer report copy (US-012) through the evidence pipeline. */
    suspend fun uploadSignedReportCopy(
        ticketId: String,
        filePath: String,
    ): ServiceReportOut {
        val file = File(filePath)
        check(file.exists()) { "The selected file is no longer on the device." }
        val body = file.asRequestBody(uploadMimeType(file.name).toMediaType())
        val part = MultipartBody.Part.createFormData("file", file.name, body)
        return api.uploadSignedReportCopy(
            ticketId = ticketId,
            idempotencyKey = UUID.randomUUID().toString(),
            file = part,
        )
    }

    suspend fun submitFeedback(
        ticketId: String,
        rating: Int,
        text: String?,
    ): TicketOut = api.ticketFeedback(
        ticketId = ticketId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = TicketFeedbackRequest(rating = rating, text = text),
    )

    // MOD-04 Slice A commercial calls. CQW/Step 5: callers pass a stable
    // idempotency key so a timeout-then-retry cannot create a duplicate.
    suspend fun createQuotation(
        body: QuotationCreateRequest,
        idempotencyKey: String = UUID.randomUUID().toString(),
    ): QuotationOut = api.createQuotation(idempotencyKey = idempotencyKey, body = body)

    suspend fun quotation(quotationId: String): QuotationOut =
        api.quotation(quotationId)

    suspend fun updateQuotation(
        quotationId: String,
        body: QuotationUpdateRequest,
        idempotencyKey: String = UUID.randomUUID().toString(),
    ): QuotationOut = api.updateQuotation(
        quotationId = quotationId,
        idempotencyKey = idempotencyKey,
        body = body,
    )

    suspend fun rejectQuotation(
        quotationId: String,
        reason: String? = null,
    ): QuotationOut = api.rejectQuotation(
        quotationId = quotationId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = QuotationStatusRequest(reason = reason?.trim()?.takeIf { it.isNotBlank() }),
    )

    suspend fun amendQuotation(quotationId: String): QuotationOut = api.amendQuotation(
        quotationId = quotationId,
        idempotencyKey = UUID.randomUUID().toString(),
    )

    /** Quotations for one ticket (register is the only list surface). */
    suspend fun quotationsForTicket(ticketId: String): List<CommercialRegisterItemOut> =
        api.commercialRegister(ticketId = ticketId, limit = 50).items

    suspend fun acceptQuotation(quotationId: String): QuotationOut =
        api.acceptQuotation(
            quotationId = quotationId,
            idempotencyKey = UUID.randomUUID().toString(),
        )

    suspend fun createPurchaseOrder(body: PurchaseOrderCreateRequest): PurchaseOrderOut =
        api.createPurchaseOrder(idempotencyKey = UUID.randomUUID().toString(), body = body)

    suspend fun purchaseOrder(poId: String): PurchaseOrderOut =
        api.purchaseOrder(poId)

    suspend fun createReleases(body: ReleaseCreateRequest): PartsReleaseList =
        api.createReleases(idempotencyKey = UUID.randomUUID().toString(), body = body)

    suspend fun approvalRules(scope: String? = null): List<ApprovalRuleOut> =
        api.approvalRules(scope = scope)

    suspend fun createApprovalRule(body: ApprovalRuleCreateRequest): ApprovalRuleOut =
        api.createApprovalRule(idempotencyKey = UUID.randomUUID().toString(), body = body)

    suspend fun createApprovalDelegation(body: ApprovalDelegationCreateRequest): ApprovalDelegationOut =
        api.createApprovalDelegation(idempotencyKey = UUID.randomUUID().toString(), body = body)

    suspend fun approvalDelegations(): List<ApprovalDelegationOut> =
        api.approvalDelegations()

    suspend fun decideApproval(
        decisionId: String,
        decision: String,
        reason: String? = null,
    ): ApprovalDecisionOut = api.decideApproval(
        decisionId = decisionId,
        idempotencyKey = UUID.randomUUID().toString(),
        body = ApprovalDecisionRequest(decision = decision, reason = reason),
    )

    suspend fun quotationApprovals(quotationId: String): ApprovalChainOut =
        api.quotationApprovals(quotationId)

    suspend fun purchaseOrderApprovals(poId: String): ApprovalChainOut =
        api.purchaseOrderApprovals(poId)

    suspend fun reverseRelease(releaseId: String, reason: String? = null): PartsReleaseOut =
        api.reverseRelease(
            releaseId = releaseId,
            idempotencyKey = UUID.randomUUID().toString(),
            body = ReleaseReverseRequest(reason = reason),
        )
}
