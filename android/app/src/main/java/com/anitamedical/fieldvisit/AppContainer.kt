package com.anitamedical.fieldvisit

import android.content.Context
import com.anitamedical.fieldvisit.data.ApiClient
import com.anitamedical.fieldvisit.data.EndpointProvider
import com.anitamedical.fieldvisit.data.ExtractionRepository
import com.anitamedical.fieldvisit.data.FieldRepository
import com.anitamedical.fieldvisit.data.MaterialImageCache
import com.anitamedical.fieldvisit.data.OidcClient
import com.anitamedical.fieldvisit.data.SettingsRepository
import com.anitamedical.fieldvisit.data.TokenStore
import com.anitamedical.fieldvisit.data.VisitRepository
import com.anitamedical.fieldvisit.db.AppDatabase
import com.anitamedical.fieldvisit.location.LocationService
import com.anitamedical.fieldvisit.ocr.OcrService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import java.io.File
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking

class AppContainer(context: Context) {
    private val appContext = context.applicationContext
    private val applicationScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    val settingsRepository = SettingsRepository(appContext)
    val endpointProvider = EndpointProvider()

    /** OIDC browser-flow redirects (code to state) from MainActivity deep links. */
    val oidcRedirects = MutableSharedFlow<Pair<String, String>>(extraBufferCapacity = 1)

    private val apiClient = ApiClient(
        endpointProvider,
        onUnauthorized = {
            applicationScope.launch { settingsRepository.clearSession() }
        },
        tokenRefresher = { failedAccess ->
            OidcClient.refreshIfStale(failedAccess) { tokens ->
                runBlocking {
                    settingsRepository.saveRefreshedSession(
                        tokens.accessToken,
                        tokens.refreshToken,
                    )
                }
            }
        },
    )
    val extractionRepository = ExtractionRepository(apiClient.api)
    val fieldRepository = FieldRepository(
        apiClient.fieldApi,
        settingsRepository,
        downloadFile = { path -> apiClient.download(path) },
        downloadImage = { path, etag -> apiClient.downloadImage(path, etag) },
        imageCache = MaterialImageCache(File(appContext.cacheDir, "material-images")),
    )

    private val database = AppDatabase.get(appContext)
    val visitRepository = VisitRepository(database.visitDao())

    val ocrService = OcrService()
    val locationService = LocationService(appContext)

    init {
        applicationScope.launch {
            runCatching { settingsRepository.migrateLegacySession() }
            // Keep the interceptor's cached endpoint and token in sync with Settings.
            settingsRepository.settings.collect { settings ->
                endpointProvider.update(settings.baseUrl, settings.token)
                TokenStore.update(settings.token, settings.refreshToken)
            }
        }
    }
}
