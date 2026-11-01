package com.anitamedical.fieldvisit.ui.settings

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.BuildConfig
import com.anitamedical.fieldvisit.data.AppSettings
import com.anitamedical.fieldvisit.data.HealthResponse
import com.anitamedical.fieldvisit.util.EndpointValidator
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

sealed interface ConnectionTest {
    data object Idle : ConnectionTest
    data object Testing : ConnectionTest
    data class Success(val health: HealthResponse) : ConnectionTest
    data class Failure(val message: String) : ConnectionTest
}

data class SettingsMessage(val text: String? = null)

class SettingsViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container
    private val repository = container.settingsRepository

    val settings: StateFlow<AppSettings> = repository.settings
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), AppSettings())

    private val _test = MutableStateFlow<ConnectionTest>(ConnectionTest.Idle)
    val test = _test.asStateFlow()

    private val _message = MutableStateFlow(SettingsMessage())
    val message = _message.asStateFlow()

    fun testConnection(url: String) {
        if (_test.value == ConnectionTest.Testing) return
        val normalized = EndpointValidator.normalize(url)
        if (normalized == null) {
            _test.value = ConnectionTest.Failure(
                "Enter a valid HTTPS URL without a path or query.",
            )
            return
        }

        viewModelScope.launch {
            _test.value = ConnectionTest.Testing
            val current = repository.settings.first()
            val previousUrl = container.endpointProvider.baseUrl
            val previousToken = container.endpointProvider.token
            container.endpointProvider.update(normalized, current.token)
            val result = container.extractionRepository.health()
            container.endpointProvider.update(previousUrl, previousToken)

            _test.value = result.fold(
                onSuccess = { ConnectionTest.Success(it) },
                onFailure = { ConnectionTest.Failure(it.userMessage()) },
            )
        }
    }

    fun saveEndpoint(url: String) {
        val normalized = EndpointValidator.normalize(url)
        if (normalized == null) {
            _message.value = SettingsMessage("Enter a valid HTTPS URL without a path or query.")
            return
        }
        viewModelScope.launch {
            repository.saveEndpoint(normalized)
            val current = repository.settings.first()
            container.endpointProvider.update(normalized, current.token)
            _message.value = SettingsMessage("Server URL saved.")
        }
    }

    fun resetEndpoint() {
        viewModelScope.launch {
            repository.saveEndpoint(BuildConfig.DEFAULT_API_URL)
            val current = repository.settings.first()
            container.endpointProvider.update(current.baseUrl, current.token)
            _test.value = ConnectionTest.Idle
            _message.value = SettingsMessage("Server URL reset to the build default.")
        }
    }

    fun signOut() {
        viewModelScope.launch {
            repository.clearSession()
            val current = repository.settings.first()
            container.endpointProvider.update(current.baseUrl, "")
        }
    }

    fun dismissMessage() {
        _message.value = SettingsMessage()
    }
}
