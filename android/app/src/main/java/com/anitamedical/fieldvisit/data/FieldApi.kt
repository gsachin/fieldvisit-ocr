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
}
