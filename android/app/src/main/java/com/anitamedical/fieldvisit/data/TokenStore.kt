package com.anitamedical.fieldvisit.data

/**
 * In-memory mirror of the persisted session tokens for synchronous access
 * from the OkHttp authenticator (which cannot read DataStore). Kept in sync
 * by SettingsRepository on login/refresh/logout and from the settings flow
 * at startup. [refreshLock] serializes refresh-token rotation so parallel
 * 401s cannot double-spend a rotating refresh token.
 */
object TokenStore {
    val refreshLock = Any()

    @Volatile
    var accessToken: String = ""

    @Volatile
    var refreshToken: String = ""

    fun update(accessToken: String, refreshToken: String? = null) {
        this.accessToken = accessToken
        if (refreshToken != null) {
            this.refreshToken = refreshToken
        }
    }

    fun clear() {
        accessToken = ""
        refreshToken = ""
    }
}
