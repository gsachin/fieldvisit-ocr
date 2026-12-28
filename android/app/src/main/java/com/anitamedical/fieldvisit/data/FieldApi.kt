package com.anitamedical.fieldvisit.data

import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

interface FieldApi {
    @POST("v1/auth/login")
    suspend fun login(@Body body: LoginRequest): LoginResponse

    @GET("v1/auth/me")
    suspend fun me(): AuthUser

    @GET("v1/auth/me")
    suspend fun meWithToken(@Header("Authorization") authorization: String): AuthUser

    @POST("v1/submissions")
    suspend fun createSubmission(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: SubmissionCreate,
    ): SubmissionOut

    @Multipart
    @POST("v1/submissions/{id}/attachments")
    suspend fun uploadAttachment(
        @Path("id") submissionId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Part("kind") kind: RequestBody,
        @Part file: MultipartBody.Part,
    ): AttachmentOut

    @POST("v1/submissions/{id}/extract")
    suspend fun extractCentre(
        @Path("id") submissionId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: CentreExtractRequest,
    ): CentreExtractResponse

    @POST("v1/submissions/{id}/extract")
    suspend fun extractNameplate(
        @Path("id") submissionId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: CentreExtractRequest,
    ): NameplateExtractResponse

    @PATCH("v1/submissions/{id}")
    suspend fun patchSubmission(
        @Path("id") submissionId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: SubmissionPatch,
    ): SubmissionOut

    @POST("v1/centres/match")
    suspend fun match(@Body body: MatchRequest): MatchResponse

    @POST("v1/centres/proposals")
    suspend fun propose(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: ProposalCreate,
    ): ProposalOut

    @POST("v1/centres/{id}/change-requests")
    suspend fun proposeUpdate(
        @Path("id") centreId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: UpdateRequestCreate,
    ): ProposalOut

    @GET("v1/change-requests")
    suspend fun myRequests(
        @Query("limit") limit: Int,
        @Query("requester_phone") requesterPhone: String?,
    ): ChangeRequestList

    @GET("v1/change-requests/{id}")
    suspend fun changeRequest(@Path("id") requestId: String): ProposalOut

    @GET("v1/centres")
    suspend fun centres(
        @Query("q") query: String?,
        @Query("limit") limit: Int = 50,
    ): CentreList

    @GET("v1/centres/{id}")
    suspend fun centre(@Path("id") centreId: String): CentreOut

    @GET("v1/service-types")
    suspend fun serviceTypes(): List<ServiceTypeOut>

    @GET("v1/models")
    suspend fun models(
        @Query("q") query: String?,
        @Query("limit") limit: Int = 30,
    ): List<EquipmentModelOut>

    @GET("v1/equipment")
    suspend fun equipment(
        @Query("centre_id") centreId: String,
        @Query("limit") limit: Int = 100,
    ): EquipmentList

    @GET("v1/equipment/{id}")
    suspend fun equipmentItem(@Path("id") equipmentId: String): EquipmentOut

    @POST("v1/equipment")
    suspend fun createEquipment(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: EquipmentCreate,
    ): EquipmentOut

    @POST("v1/tickets")
    suspend fun createTicket(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: TicketCreate,
    ): TicketOut

    @GET("v1/tickets")
    suspend fun tickets(@Query("limit") limit: Int = 50): TicketList

    @GET("v1/tickets/{id}")
    suspend fun ticket(@Path("id") ticketId: String): TicketOut

    @POST("v1/tickets/{id}/decision")
    suspend fun decideTicket(
        @Path("id") ticketId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: TicketDecision,
    ): TicketOut

    @PATCH("v1/tickets/{id}/status")
    suspend fun updateTicketStatus(
        @Path("id") ticketId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: TicketStatusUpdate,
    ): TicketOut

    @GET("v1/materials")
    suspend fun materials(
        @Query("q") query: String?,
        @Query("limit") limit: Int = 50,
    ): MaterialList

    // T13/AND-03: Service Master search for the quotation service picker.
    // Returns active services only (max 20) with charge/GST masked for field
    // users; the server prices the line.
    @GET("v1/service-catalogue")
    suspend fun serviceCatalogue(@Query("q") query: String?): List<ServiceCatalogue>

    @GET("v1/materials/by-barcode/{code}")
    suspend fun materialByBarcode(@Path("code") code: String): MaterialWithAvailability

    @GET("v1/inventory/availability")
    suspend fun availability(
        @Query("material_id") materialId: String? = null,
        @Query("location_id") locationId: String? = null,
        @Query("limit") limit: Int = 200,
    ): AvailabilityList

    @GET("v1/tickets/{id}/materials")
    suspend fun ticketMaterials(@Path("id") ticketId: String): MaterialTxnList

    @POST("v1/tickets/{id}/materials")
    suspend fun addTicketMaterial(
        @Path("id") ticketId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: MaterialTxnCreate,
    ): MaterialTxnOut

    @Multipart
    @POST("v1/tickets/{id}/attachments")
    suspend fun uploadTicketAttachment(
        @Path("id") ticketId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Part("kind") kind: RequestBody,
        @Part file: MultipartBody.Part,
    ): AttachmentOut

    @GET("v1/tickets/{id}/verification")
    suspend fun ticketVerification(@Path("id") ticketId: String): VerificationStatusOut

    @POST("v1/tickets/{id}/verification")
    suspend fun issueTicketVerification(@Path("id") ticketId: String): VerificationIssueResponse

    @POST("v1/tickets/{id}/verify-code")
    suspend fun verifyTicketCode(
        @Path("id") ticketId: String,
        @Body body: VerificationVerifyRequest,
    ): VerificationVerifyResponse

    @POST("v1/tickets/{id}/complete")
    suspend fun completeTicket(
        @Path("id") ticketId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: TicketCompleteRequest,
    ): TicketOut

    @GET("v1/tickets/{id}/service-report")
    suspend fun serviceReport(@Path("id") ticketId: String): ServiceReportOut

    @POST("v1/tickets/{id}/service-report/pdf")
    suspend fun generateServiceReportPdf(
        @Path("id") ticketId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: ServiceReportPdfGenerateRequest,
    ): ServiceReportOut

    @Multipart
    @POST("v1/tickets/{id}/service-report/signed-copy")
    suspend fun uploadSignedReportCopy(
        @Path("id") ticketId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Part file: MultipartBody.Part,
    ): ServiceReportOut

    @POST("v1/tickets/{id}/feedback")
    suspend fun ticketFeedback(
        @Path("id") ticketId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: TicketFeedbackRequest,
    ): TicketOut

    @POST("v1/quotations")
    suspend fun createQuotation(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: QuotationCreateRequest,
    ): QuotationOut

    @GET("v1/quotations/{id}")
    suspend fun quotation(@Path("id") quotationId: String): QuotationOut

    @PATCH("v1/quotations/{id}")
    suspend fun updateQuotation(
        @Path("id") quotationId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: QuotationUpdateRequest,
    ): QuotationOut

    @POST("v1/quotations/{id}/reject")
    suspend fun rejectQuotation(
        @Path("id") quotationId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: QuotationStatusRequest,
    ): QuotationOut

    @POST("v1/quotations/{id}/amend")
    suspend fun amendQuotation(
        @Path("id") quotationId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
    ): QuotationOut

    @GET("v1/commercial/register")
    suspend fun commercialRegister(
        @Query("ticket_id") ticketId: String? = null,
        @Query("limit") limit: Int = 50,
    ): CommercialRegisterList

    @POST("v1/quotations/{id}/issue")
    suspend fun issueQuotation(
        @Path("id") quotationId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
    ): QuotationOut

    @POST("v1/quotations/{id}/accept")
    suspend fun acceptQuotation(
        @Path("id") quotationId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
    ): QuotationOut

    @POST("v1/purchase-orders")
    suspend fun createPurchaseOrder(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: PurchaseOrderCreateRequest,
    ): PurchaseOrderOut

    @GET("v1/purchase-orders/{id}")
    suspend fun purchaseOrder(@Path("id") poId: String): PurchaseOrderOut

    @POST("v1/purchase-orders/{id}/approve")
    suspend fun approvePurchaseOrder(
        @Path("id") poId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: PurchaseOrderApproveRequest,
    ): PurchaseOrderOut

    @POST("v1/releases")
    suspend fun createReleases(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: ReleaseCreateRequest,
    ): PartsReleaseList

    @GET("v1/approval-rules")
    suspend fun approvalRules(
        @Query("scope") scope: String? = null,
        @Query("active_only") activeOnly: Boolean = false,
    ): List<ApprovalRuleOut>

    @POST("v1/approval-rules")
    suspend fun createApprovalRule(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: ApprovalRuleCreateRequest,
    ): ApprovalRuleOut

    @POST("v1/approval-delegations")
    suspend fun createApprovalDelegation(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: ApprovalDelegationCreateRequest,
    ): ApprovalDelegationOut

    @GET("v1/approval-delegations")
    suspend fun approvalDelegations(): List<ApprovalDelegationOut>

    @POST("v1/approval-decisions/{id}/decision")
    suspend fun decideApproval(
        @Path("id") decisionId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: ApprovalDecisionRequest,
    ): ApprovalDecisionOut

    @GET("v1/quotations/{id}/approvals")
    suspend fun quotationApprovals(@Path("id") quotationId: String): ApprovalChainOut

    @GET("v1/purchase-orders/{id}/approvals")
    suspend fun purchaseOrderApprovals(@Path("id") poId: String): ApprovalChainOut

    @POST("v1/releases/{id}/reverse")
    suspend fun reverseRelease(
        @Path("id") releaseId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: ReleaseReverseRequest,
    ): PartsReleaseOut
}
