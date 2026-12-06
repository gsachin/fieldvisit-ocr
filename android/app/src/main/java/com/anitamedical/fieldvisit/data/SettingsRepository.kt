package com.anitamedical.fieldvisit.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.anitamedical.fieldvisit.BuildConfig
import com.anitamedical.fieldvisit.core.security.SessionCipher
import java.io.IOException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.settingsDataStore by preferencesDataStore(name = "anita_settings")

data class AppSettings(
    val baseUrl: String = BuildConfig.DEFAULT_API_URL,
    val token: String = "",
    val refreshToken: String = "",
    val phone: String = "",
    val name: String = "",
    val roles: String = "",
) {
    val isSignedIn: Boolean get() = token.isNotBlank() && phone.isNotBlank()
}

class SettingsRepository(private val context: Context) {
    private val baseUrlKey = stringPreferencesKey("api_base_url")
    private val tokenKey = stringPreferencesKey("api_token")
    private val refreshTokenKey = stringPreferencesKey("refresh_token")
    private val phoneKey = stringPreferencesKey("user_phone")
    private val nameKey = stringPreferencesKey("user_name")
    private val rolesKey = stringPreferencesKey("user_roles")
    private val oidcVerifierKey = stringPreferencesKey("oidc_verifier")
    private val oidcStateKey = stringPreferencesKey("oidc_state")
    private val cipher = SessionCipher()

    val settings: Flow<AppSettings> = context.settingsDataStore.data
        .catch { error ->
            if (error is IOException) emit(emptyPreferences()) else throw error
        }
        .map { preferences ->
            AppSettings(
                baseUrl = preferences[baseUrlKey] ?: BuildConfig.DEFAULT_API_URL,
                token = readSecret(preferences[tokenKey]),
                refreshToken = readSecret(preferences[refreshTokenKey]),
                phone = readSecret(preferences[phoneKey]),
                name = readSecret(preferences[nameKey]),
                roles = readSecret(preferences[rolesKey]),
            )
        }

    /**
     * Encrypts values written by older builds that stored session fields in
     * plaintext. Safe to call on every start; already-encrypted values are
     * left untouched. A failed decrypt is treated as signed out.
     */
    suspend fun migrateLegacySession() {
        context.settingsDataStore.edit { preferences ->
            listOf(tokenKey, refreshTokenKey, phoneKey, nameKey, rolesKey, oidcVerifierKey, oidcStateKey).forEach { key ->
                val raw = preferences[key] ?: return@forEach
                if (raw.isNotBlank() && !cipher.isEncrypted(raw)) {
                    preferences[key] = cipher.encrypt(raw)
                }
            }
        }
    }

    private fun readSecret(raw: String?): String {
        if (raw.isNullOrEmpty()) return ""
        return if (cipher.isEncrypted(raw)) cipher.decrypt(raw) ?: "" else raw
    }

    suspend fun saveEndpoint(baseUrl: String) {
        context.settingsDataStore.edit { preferences ->
            preferences[baseUrlKey] = baseUrl.trim().trimEnd('/')
        }
    }

    suspend fun saveSession(
        token: String,
        phone: String,
        name: String,
        roles: String,
        refreshToken: String? = null,
    ) {
        context.settingsDataStore.edit { preferences ->
            preferences[tokenKey] = cipher.encrypt(token.trim())
            preferences[phoneKey] = cipher.encrypt(phone.trim())
            preferences[nameKey] = cipher.encrypt(name.trim())
            preferences[rolesKey] = cipher.encrypt(roles.trim())
            // Password login clears any prior OIDC refresh token; OIDC login
            // supplies the rotated refresh token to persist encrypted.
            if (refreshToken.isNullOrBlank()) {
                preferences.remove(refreshTokenKey)
            } else {
                preferences[refreshTokenKey] = cipher.encrypt(refreshToken.trim())
            }
        }
        TokenStore.update(token.trim(), refreshToken?.trim().orEmpty())
    }

    /** Persist rotated tokens after a successful refresh (Phase 1). */
    suspend fun saveRefreshedSession(accessToken: String, refreshToken: String?) {
        context.settingsDataStore.edit { preferences ->
            preferences[tokenKey] = cipher.encrypt(accessToken.trim())
            if (!refreshToken.isNullOrBlank()) {
                preferences[refreshTokenKey] = cipher.encrypt(refreshToken.trim())
            }
        }
        TokenStore.update(accessToken.trim(), refreshToken?.trim())
    }

    suspend fun saveOidcTransient(verifier: String, state: String) {
        context.settingsDataStore.edit { preferences ->
            preferences[oidcVerifierKey] = cipher.encrypt(verifier)
            preferences[oidcStateKey] = cipher.encrypt(state)
        }
    }

    suspend fun readOidcTransient(): Pair<String, String>? {
        val preferences = context.settingsDataStore.data.first()
        val verifier = readSecret(preferences[oidcVerifierKey])
        val state = readSecret(preferences[oidcStateKey])
        return if (verifier.isNotBlank() && state.isNotBlank()) verifier to state else null
    }

    suspend fun clearOidcTransient() {
        context.settingsDataStore.edit { preferences ->
            preferences.remove(oidcVerifierKey)
            preferences.remove(oidcStateKey)
        }
    }

    suspend fun clearSession() {
        context.settingsDataStore.edit { preferences ->
            preferences.remove(tokenKey)
            preferences.remove(refreshTokenKey)
            preferences.remove(phoneKey)
            preferences.remove(nameKey)
            preferences.remove(rolesKey)
            preferences.remove(oidcVerifierKey)
            preferences.remove(oidcStateKey)
        }
        TokenStore.clear()
    }

    suspend fun save(baseUrl: String, token: String) {
        context.settingsDataStore.edit { preferences ->
            preferences[baseUrlKey] = baseUrl.trim().trimEnd('/')
            preferences[tokenKey] = token.trim()
        }
    }

    suspend fun reset() {
        context.settingsDataStore.edit { preferences ->
            preferences.remove(baseUrlKey)
            preferences.remove(tokenKey)
            preferences.remove(refreshTokenKey)
            preferences.remove(phoneKey)
            preferences.remove(nameKey)
            preferences.remove(rolesKey)
            preferences.remove(oidcVerifierKey)
            preferences.remove(oidcStateKey)
        }
        TokenStore.clear()
    }
}
