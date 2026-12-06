package com.anitamedical.fieldvisit.data

import com.anitamedical.fieldvisit.BuildConfig
import java.util.concurrent.TimeUnit
import kotlinx.serialization.json.Json
import okhttp3.Authenticator
import okhttp3.CertificatePinner
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

class ApiClient(
    provider: EndpointProvider,
    onUnauthorized: () -> Unit = {},
    tokenRefresher: ((String?) -> String?)? = null,
) {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    private val client = OkHttpClient.Builder()
        .addInterceptor(EndpointInterceptor(provider))
        .authenticator(RefreshAuthenticator(tokenRefresher, onUnauthorized))
        .addInterceptor(UnauthorizedInterceptor(onUnauthorized))
        .addInterceptor(
            HttpLoggingInterceptor().apply {
                level = if (BuildConfig.DEBUG) {
                    HttpLoggingInterceptor.Level.BASIC
                } else {
                    HttpLoggingInterceptor.Level.NONE
                }
            },
        )
        .apply {
            val host = BuildConfig.CERT_PIN_HOST
            val pin = BuildConfig.CERT_PIN_SHA256
            if (host.isNotBlank() && pin.isNotBlank()) {
                certificatePinner(
                    CertificatePinner.Builder()
                        .add(host, "sha256/$pin")
                        .build(),
                )
            }
        }
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    private val retrofit: Retrofit = Retrofit.Builder()
        .baseUrl("https://placeholder.invalid/")
        .client(client)
        .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
        .build()

    val api: ExtractionApi = retrofit.create(ExtractionApi::class.java)
    val fieldApi: FieldApi = retrofit.create(FieldApi::class.java)
}

/**
 * A 401 outside login means the session is no longer valid. The callback
 * clears the local session so the app returns to the login screen; the
 * login endpoint is excluded so a wrong password does not look like an
 * expired session.
 */
private class UnauthorizedInterceptor(
    private val onUnauthorized: () -> Unit,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val response = chain.proceed(chain.request())
        if (response.code == 401 && !chain.request().url.encodedPath.endsWith("/v1/auth/login")) {
            onUnauthorized()
        }
        return response
    }
}

/**
 * Phase 1 refresh-once policy: on a 401 (outside the token endpoint),
 * rotate the refresh token once via [refresher] and retry the request with
 * the new access token. Hard failure delegates to [onUnauthorized], which
 * clears the session (the legacy behavior) so the user signs in again.
 */
private class RefreshAuthenticator(
    private val refresher: ((String?) -> String?)?,
    private val onUnauthorized: () -> Unit,
) : Authenticator {
    override fun authenticate(route: Route?, response: Response): Request? {
        val path = response.request.url.encodedPath
        if (path.contains("/oauth/token") || path.endsWith("/token")) return null
        var count = 1
        var prior = response.priorResponse
        while (prior != null) {
            count++
            prior = prior.priorResponse
        }
        if (count >= 2) {
            onUnauthorized()
            return null
        }
        val failedAccess = response.request.header("Authorization")
            ?.removePrefix("Bearer ")?.trim()
        val newAccess = refresher?.invoke(failedAccess)
        if (newAccess.isNullOrBlank()) {
            onUnauthorized()
            return null
        }
        return response.request.newBuilder()
            .header("Authorization", "Bearer $newAccess")
            .build()
    }
}
