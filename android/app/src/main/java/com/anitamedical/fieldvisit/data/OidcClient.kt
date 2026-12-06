package com.anitamedical.fieldvisit.data

import com.anitamedical.fieldvisit.BuildConfig
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.FormBody
import okhttp3.OkHttpClient
import okhttp3.Request

data class OidcTokens(
    val accessToken: String,
    val refreshToken: String?,
    val expiresInSeconds: Int,
)

@Serializable
private data class TokenResponse(
    @SerialName("access_token") val accessToken: String,
    @SerialName("refresh_token") val refreshToken: String? = null,
    @SerialName("expires_in") val expiresIn: Int = 900,
)

/** Blocking token-endpoint poster; injectable for unit tests. */
fun interface TokenEndpoint {
    fun postForm(url: String, params: Map<String, String>): String
}

private val defaultEndpoint = TokenEndpoint { url, params ->
    val body = FormBody.Builder().apply {
        params.forEach { (key, value) -> add(key, value) }
    }.build()
    val request = Request.Builder()
        .url(url)
        .post(body)
        .header("Accept", "application/json")
        .build()
    OkHttpClient().newCall(request).execute().use { response ->
        val text = response.body?.string().orEmpty()
        check(response.isSuccessful) { "Token endpoint returned ${response.code}" }
        text
    }
}

/**
 * OAuth2 Authorization Code + PKCE client for the managed IdP (ADR-003
 * Phase 1). Public client: no client secret; PKCE S256 binds the exchange.
 * Refresh tokens rotate on every use — [refreshIfStale] serializes refresh
 * so concurrent 401s reuse the winner's new access token instead of
 * double-spending the old refresh token (which IdPs treat as reuse/theft).
 */
object OidcClient {
    private val json = Json { ignoreUnknownKeys = true }

    fun pkceChallenge(verifier: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(verifier.toByteArray(StandardCharsets.US_ASCII))
        return Base64.getUrlEncoder().withoutPadding().encodeToString(digest)
    }

    fun createPkcePair(randomBytes: ByteArray = ByteArray(32).also { SecureRandom().nextBytes(it) }): Pair<String, String> {
        val verifier = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes)
        return verifier to pkceChallenge(verifier)
    }

    fun randomState(): String {
        val bytes = ByteArray(32)
        SecureRandom().nextBytes(bytes)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    fun buildAuthorizeUrl(state: String, nonce: String, challenge: String): String {
        fun enc(value: String) = URLEncoder.encode(value, StandardCharsets.UTF_8.name())
        return buildString {
            append(BuildConfig.OIDC_AUTHORIZE_URL)
            append("?response_type=code")
            append("&client_id=").append(enc(BuildConfig.OIDC_CLIENT_ID))
            append("&redirect_uri=").append(enc(BuildConfig.OIDC_REDIRECT_URI))
            append("&scope=").append(enc("openid profile phone"))
            append("&audience=").append(enc(BuildConfig.OIDC_AUDIENCE))
            append("&state=").append(enc(state))
            append("&nonce=").append(enc(nonce))
            append("&code_challenge=").append(enc(challenge))
            append("&code_challenge_method=S256")
        }
    }

    fun exchangeCodeBlocking(
        code: String,
        verifier: String,
        endpoint: TokenEndpoint = defaultEndpoint,
    ): OidcTokens {
        val body = endpoint.postForm(
            BuildConfig.OIDC_TOKEN_URL,
            mapOf(
                "grant_type" to "authorization_code",
                "client_id" to BuildConfig.OIDC_CLIENT_ID,
                "code" to code,
                "redirect_uri" to BuildConfig.OIDC_REDIRECT_URI,
                "code_verifier" to verifier,
            ),
        )
        return parseTokens(body)
    }

    fun refreshBlocking(
        refreshToken: String,
        endpoint: TokenEndpoint = defaultEndpoint,
    ): OidcTokens {
        val body = endpoint.postForm(
            BuildConfig.OIDC_TOKEN_URL,
            mapOf(
                "grant_type" to "refresh_token",
                "client_id" to BuildConfig.OIDC_CLIENT_ID,
                "refresh_token" to refreshToken,
            ),
        )
        return parseTokens(body)
    }

    private fun parseTokens(body: String): OidcTokens {
        val parsed = json.decodeFromString<TokenResponse>(body)
        return OidcTokens(
            accessToken = parsed.accessToken,
            refreshToken = parsed.refreshToken,
            expiresInSeconds = parsed.expiresIn,
        )
    }

    /**
     * Returns a usable access token after a 401: if another thread already
     * refreshed (stored access token differs from the failed one), reuse it;
     * otherwise rotate the refresh token exactly once under lock.
     */
    fun refreshIfStale(
        failedAccessToken: String?,
        endpoint: TokenEndpoint = defaultEndpoint,
        onRefreshed: (OidcTokens) -> Unit = {},
    ): String? {
        synchronized(TokenStore.refreshLock) {
            val current = TokenStore.accessToken
            if (current.isNotBlank() && current != failedAccessToken) {
                return current
            }
            val refresh = TokenStore.refreshToken
            if (refresh.isBlank()) return null
            val tokens = runCatching { refreshBlocking(refresh, endpoint) }.getOrNull()
                ?: return null
            TokenStore.update(tokens.accessToken, tokens.refreshToken ?: refresh)
            onRefreshed(tokens)
            return tokens.accessToken
        }
    }
}
