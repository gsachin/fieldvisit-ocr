package com.anitamedical.fieldvisit.data

import com.anitamedical.fieldvisit.BuildConfig
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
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

    /**
     * Download a binary file (e.g. a service-report PDF) with the same
     * client as every JSON call: the endpoint interceptor rewrites the
     * host and attaches the bearer token, the refresh authenticator
     * handles an expired access token, and OkHttp follows the storage
     * redirect (307 to a signed URL, or straight bytes on the local
     * adapter). Non-2xx bodies are problem+json; their `detail` becomes
     * the [ApiException] message so callers can show the real reason
     * (e.g. PDF_NOT_READY) instead of a generic server error.
     */
    suspend fun download(path: String): ByteArray = withContext(Dispatchers.IO) {
        require(path.isNotBlank() && !path.startsWith("/") && !path.contains("..")) {
            "Invalid download path."
        }
        val request = Request.Builder()
            .url("https://placeholder.invalid/$path")
            .get()
            .build()
        client.newCall(request).execute().use { response ->
            if (response.isSuccessful) {
                val bytes = response.body?.bytes()
                    ?: throw IOException("The server returned an empty file.")
                if (!bytes.isPdf()) {
                    throw IOException("The server did not return a PDF file.")
                }
                bytes
            } else {
                val detail = response.body?.string()?.let(::problemDetail)
                throw ApiException(
                    response.code,
                    detail ?: "Server error (${response.code}). Try again.",
                )
            }
        }
    }

    /**
     * Download a material image with the same authenticated client as JSON
     * calls. The caller supplies the cached ETag (the server's SHA-256); a
     * 304 returns [ImageDownload.notModified] with no bytes so the cache can
     * be reused.
     */
    suspend fun downloadImage(
        path: String,
        ifNoneMatch: String? = null,
    ): ImageDownload = withContext(Dispatchers.IO) {
        require(path.isNotBlank() && !path.startsWith("/") && !path.contains("..")) {
            "Invalid download path."
        }
        val request = Request.Builder()
            .url("https://placeholder.invalid/$path")
            .get()
            .apply {
                if (!ifNoneMatch.isNullOrBlank()) {
                    header("If-None-Match", ifNoneMatch)
                }
            }
            .build()
        client.newCall(request).execute().use { response ->
            if (response.code == 304) {
                return@withContext ImageDownload(
                    bytes = null,
                    etag = response.header("ETag"),
                    notModified = true,
                )
            }
            if (!response.isSuccessful) {
                val detail = response.body?.string()?.let(::problemDetail)
                throw ApiException(
                    response.code,
                    detail ?: "Server error (${response.code}). Try again.",
                )
            }
            val contentType = response.header("Content-Type").orEmpty()
            if (!contentType.startsWith("image/")) {
                throw IOException("The server did not return an image.")
            }
            val bytes = response.body?.bytes()
                ?: throw IOException("The server returned an empty image.")
            ImageDownload(
                bytes = bytes,
                etag = response.header("ETag"),
                notModified = false,
            )
        }
    }

    private fun problemDetail(raw: String): String? = runCatching {
        val root = json.parseToJsonElement(raw) as? JsonObject
        root?.get("detail")?.jsonPrimitive?.content?.takeIf { it.isNotBlank() }
    }.getOrNull()
}

/** A private material image and its validating ETag (the server SHA-256). */
data class ImageDownload(
    val bytes: ByteArray?,
    val etag: String?,
    val notModified: Boolean,
)

/** True when the bytes start with the `%PDF-` header. */
fun ByteArray.isPdf(): Boolean =
    size >= 5 && this[0] == '%'.code.toByte() && this[1] == 'P'.code.toByte() &&
        this[2] == 'D'.code.toByte() && this[3] == 'F'.code.toByte() &&
        this[4] == '-'.code.toByte()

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
