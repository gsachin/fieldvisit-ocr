package com.anitamedical.fieldvisit.data

import com.anitamedical.fieldvisit.db.VisitEntity
import java.util.UUID

class ExtractionRepository(private val api: ExtractionApi) {
    suspend fun health(): Result<HealthResponse> = runCatching { api.health() }

    suspend fun extract(ocrText: String, locale: String = "en-IN"): Result<ExtractResponse> =
        runCatching {
            api.extract(
                ExtractRequest(
                    ocrText = ocrText,
                    locale = locale,
                    requestId = UUID.randomUUID().toString(),
                ),
            )
        }

    suspend fun uploadVisit(visit: VisitEntity): Result<Unit> = runCatching {
        api.uploadVisit(visit.toPayload())
        Unit
    }

    suspend fun deleteVisit(id: String): Result<Unit> = runCatching {
        api.deleteVisit(id)
        Unit
    }
}
