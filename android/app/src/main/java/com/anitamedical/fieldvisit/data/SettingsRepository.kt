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
)

class SettingsRepository(private val context: Context) {
    private val baseUrlKey = stringPreferencesKey("api_base_url")
    private val tokenKey = stringPreferencesKey("api_token")

    val settings: Flow<AppSettings> = context.settingsDataStore.data
        .catch { error ->
            if (error is IOException) emit(emptyPreferences()) else throw error
        }
        .map { preferences ->
            AppSettings(
                baseUrl = preferences[baseUrlKey] ?: BuildConfig.DEFAULT_API_URL,
                token = preferences[tokenKey] ?: "",
            )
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
        }
    }
}
