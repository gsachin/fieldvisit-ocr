package com.anitamedical.fieldvisit.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.anitamedical.fieldvisit.BuildConfig
import java.io.IOException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map

private val Context.settingsDataStore by preferencesDataStore(name = "anita_settings")

data class AppSettings(
    val baseUrl: String = BuildConfig.DEFAULT_API_URL,
    val token: String = "",
    val phone: String = "",
    val name: String = "",
    val roles: String = "",
) {
    val isSignedIn: Boolean get() = token.isNotBlank() && phone.isNotBlank()
}

class SettingsRepository(private val context: Context) {
    private val baseUrlKey = stringPreferencesKey("api_base_url")
    private val tokenKey = stringPreferencesKey("api_token")
    private val phoneKey = stringPreferencesKey("user_phone")
    private val nameKey = stringPreferencesKey("user_name")
    private val rolesKey = stringPreferencesKey("user_roles")

    val settings: Flow<AppSettings> = context.settingsDataStore.data
        .catch { error ->
            if (error is IOException) emit(emptyPreferences()) else throw error
        }
        .map { preferences ->
            AppSettings(
                baseUrl = preferences[baseUrlKey] ?: BuildConfig.DEFAULT_API_URL,
                token = preferences[tokenKey] ?: "",
                phone = preferences[phoneKey] ?: "",
                name = preferences[nameKey] ?: "",
                roles = preferences[rolesKey] ?: "",
            )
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
    ) {
        context.settingsDataStore.edit { preferences ->
            preferences[tokenKey] = token.trim()
            preferences[phoneKey] = phone.trim()
            preferences[nameKey] = name.trim()
            preferences[rolesKey] = roles.trim()
        }
    }

    suspend fun clearSession() {
        context.settingsDataStore.edit { preferences ->
            preferences.remove(tokenKey)
            preferences.remove(phoneKey)
            preferences.remove(nameKey)
            preferences.remove(rolesKey)
        }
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
            preferences.remove(phoneKey)
            preferences.remove(nameKey)
            preferences.remove(rolesKey)
        }
    }
}
