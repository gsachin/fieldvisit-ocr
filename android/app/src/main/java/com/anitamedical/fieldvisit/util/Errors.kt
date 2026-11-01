package com.anitamedical.fieldvisit.util

import com.anitamedical.fieldvisit.data.ApiUrlNotConfiguredException
import java.io.IOException
import java.net.SocketTimeoutException
import retrofit2.HttpException

fun Throwable.userMessage(): String = when (this) {
    is ApiUrlNotConfiguredException -> "API URL is not configured. Open Settings and add the Cloudflare URL."
    is HttpException -> when (code()) {
        401, 403 -> "The API rejected the token. Check Settings."
        413 -> "The OCR text is too long for the server."
        429 -> "Too many requests. Wait a moment and try again."
        522, 523, 524, 530 -> "The Cloudflare tunnel could not reach the API. Tap Retry extraction."
        502, 503, 504 -> "The extraction server is unavailable. Try again or enter details manually."
        else -> "Server error (${code()}). Try again."
    }
    is SocketTimeoutException -> "The server timed out. Check the API URL and connection."
    is IOException -> "Could not reach the extraction server. Check the API URL and connection."
    else -> message ?: "Something went wrong."
}
