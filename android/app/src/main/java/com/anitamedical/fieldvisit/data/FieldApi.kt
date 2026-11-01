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

    @GET("v1/change-requests")
    suspend fun myRequests(
        @Query("limit") limit: Int,
        @Query("requester_phone") requesterPhone: String?,
    ): ChangeRequestList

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

    @POST("v1/tickets/{id}/feedback")
    suspend fun ticketFeedback(
        @Path("id") ticketId: String,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: TicketFeedbackRequest,
    ): TicketOut
}
