package com.anitamedical.fieldvisit.util

import com.anitamedical.fieldvisit.data.ApiException
import com.anitamedical.fieldvisit.data.ApiUrlNotConfiguredException
import java.io.IOException
import java.net.SocketTimeoutException
import retrofit2.HttpException

fun Throwable.userMessage(): String = when (this) {
    is ApiException -> message?.takeIf { it.isNotBlank() } ?: "Server error ($code). Try again."
    is ApiUrlNotConfiguredException ->
        "The server URL is not configured. Open Settings and add it."
    is HttpException -> when (code()) {
        401 -> "Your session expired. Sign in again."
        403 -> "You do not have permission for this action."
        409 -> "This record has already changed. Refresh and try again."
        413 -> "The file or text is too large for the server."
        422 -> "Some fields need attention. Check the form and try again."
        429 -> "Too many requests. Wait a moment and try again."
        522, 523, 524, 530 ->
            "The tunnel could not reach the API. Check the connection and try again."
        502, 503, 504 ->
            "The server is unavailable. Try again or enter the details manually."
        else -> "Server error (${code()}). Try again."
    }
    is SocketTimeoutException -> "The server timed out. Check the connection and try again."
    is IOException -> "Could not reach the server. Check the connection and try again."
    else -> message ?: "Something went wrong."
}
