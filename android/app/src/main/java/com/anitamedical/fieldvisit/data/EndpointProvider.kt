package com.anitamedical.fieldvisit.data

import java.io.IOException
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.Response

/**
 * Holds the endpoint currently selected in Settings. Retrofit's base URL is
 * fixed, so an interceptor rewrites the scheme/host/port on every request.
 * This is what makes the Cloudflare URL editable without rebuilding the app.
 */
class EndpointProvider {
    @Volatile
    var baseUrl: String = ""

    @Volatile
    var token: String = ""

    fun update(baseUrl: String, token: String) {
        this.baseUrl = baseUrl.trim().trimEnd('/')
        this.token = token.trim()
    }

    fun httpUrl(): HttpUrl? = baseUrl.toHttpUrlOrNull()
}

class ApiUrlNotConfiguredException :
    IOException("API URL is not configured. Open Settings to add it.")

/**
 * Non-2xx result from a raw (non-Retrofit) API call, carrying the server's
 * problem detail message so the UI can show the actual reason.
 */
class ApiException(val code: Int, message: String) : IOException(message)

class EndpointInterceptor(private val provider: EndpointProvider) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val base = provider.httpUrl()
            ?: throw ApiUrlNotConfiguredException()

        val rewritten = original.url.newBuilder()
            .scheme(base.scheme)
            .host(base.host)
            .port(base.port)
            .build()

        val builder = original.newBuilder().url(rewritten)
        if (provider.token.isNotBlank() && original.header("Authorization") == null) {
            builder.header("Authorization", "Bearer ${provider.token}")
        }
        return chain.proceed(builder.build())
    }
}
