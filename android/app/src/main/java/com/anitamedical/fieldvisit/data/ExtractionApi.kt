package com.anitamedical.fieldvisit.data

import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path

interface ExtractionApi {
    @GET("health")
    suspend fun health(): HealthResponse

    @POST("v1/extract")
    suspend fun extract(@Body body: ExtractRequest): ExtractResponse

    @POST("v1/visits")
    suspend fun uploadVisit(@Body body: VisitPayload): VisitUploadResponse

    @DELETE("v1/visits/{id}")
    suspend fun deleteVisit(@Path("id") id: String)
}
