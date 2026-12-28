package com.anitamedical.fieldvisit.util

import com.anitamedical.fieldvisit.data.ApiException
import com.anitamedical.fieldvisit.data.ApiUrlNotConfiguredException
import java.io.IOException
import java.net.SocketTimeoutException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import retrofit2.HttpException

private val problemJson = Json { ignoreUnknownKeys = true }

/**
 * Pull the server's specific reason out of a FastAPI problem+json body:
 * field-level messages win (e.g. "PIN code must be exactly 6 digits
 * (currently 5)."), then the problem detail, then the title. This keeps
 * validation and extraction failures specific instead of a generic status
 * message.
 */
private fun HttpException.problemMessage(): String? = runCatching {
    val raw = response()?.errorBody()?.string()?.takeIf { it.isNotBlank() } ?: return null
    val root = problemJson.parseToJsonElement(raw) as? JsonObject ?: return null
    val fieldMessages = (root["fields"] as? JsonArray)
        ?.mapNotNull { item ->
            (item as? JsonObject)?.get("message")?.jsonPrimitive?.content
                ?.takeIf { it.isNotBlank() }
        }
        ?.distinct()
        .orEmpty()
    if (fieldMessages.isNotEmpty()) return fieldMessages.joinToString(" ")
    root["detail"]?.jsonPrimitive?.content?.takeIf { it.isNotBlank() }
        ?: root["title"]?.jsonPrimitive?.content?.takeIf { it.isNotBlank() }
}.getOrNull()

fun Throwable.userMessage(): String = when (this) {
    is ApiException -> message?.takeIf { it.isNotBlank() } ?: "Server error ($code). Try again."
    is ApiUrlNotConfiguredException ->
        "The server URL is not configured. Open Settings and add it."
    is HttpException -> {
        val serverMessage = problemMessage()
        when {
            serverMessage != null -> serverMessage
            code() == 401 -> "Your session expired. Sign in again."
            code() == 403 -> "You do not have permission for this action."
            code() == 409 -> "This record has already changed. Refresh and try again."
            code() == 413 -> "The file or text is too large for the server."
            code() == 422 -> "Some fields need attention. Check the form and try again."
            code() == 429 -> "Too many requests. Wait a moment and try again."
            code() in setOf(522, 523, 524, 530) ->
                "The tunnel could not reach the API. Check the connection and try again."
            code() in setOf(502, 503, 504) ->
                "The server is unavailable. Try again or enter the details manually."
            else -> "Server error (${code()}). Try again."
        }
    }
    is SocketTimeoutException -> "The server timed out. Check the connection and try again."
    is IOException -> "Could not reach the server. Check the connection and try again."
    else -> message ?: "Something went wrong."
}
