package com.anitamedical.fieldvisit.ui.auth

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.BuildConfig
import com.anitamedical.fieldvisit.data.OidcClient
import com.anitamedical.fieldvisit.util.EndpointValidator
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import retrofit2.HttpException

data class LoginUiState(
    val serverUrl: String = BuildConfig.DEFAULT_API_URL,
    val phone: String = "",
    val password: String = "",
    val loading: Boolean = false,
    val oidcEnabled: Boolean = BuildConfig.USER_OIDC_ENABLED,
    val error: String? = null,
)

class LoginViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container
    private val _state = MutableStateFlow(LoginUiState())
    val state = _state.asStateFlow()

    init {
        viewModelScope.launch {
            val settings = container.settingsRepository.settings.first()
            if (settings.baseUrl.isNotBlank() && _state.value.serverUrl.isBlank()) {
                _state.value = _state.value.copy(serverUrl = settings.baseUrl)
            }
        }
        // Browser OIDC redirects land here via MainActivity deep links.
        viewModelScope.launch {
            container.oidcRedirects.collect { (code, state) ->
                handleOidcRedirect(code, state)
            }
        }
    }

    /** Builds the IdP authorize URL and persists PKCE verifier + state. */
    suspend fun prepareOidcLogin(): String? {
        if (!BuildConfig.USER_OIDC_ENABLED) return null
        val (verifier, challenge) = OidcClient.createPkcePair()
        val state = OidcClient.randomState()
        val nonce = OidcClient.randomState()
        container.settingsRepository.saveOidcTransient(verifier, state)
        return OidcClient.buildAuthorizeUrl(state, nonce, challenge)
    }

    private fun handleOidcRedirect(code: String, state: String) {
        if (_state.value.loading) return
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            try {
                val transient = container.settingsRepository.readOidcTransient()
                if (transient == null || transient.second != state || code.isBlank()) {
                    _state.value = _state.value.copy(
                        loading = false,
                        error = "Sign-in expired. Try again.",
                    )
                    return@launch
                }
                container.fieldRepository.loginWithOidcCode(code, transient.first)
                    .onSuccess {
                        _state.value = _state.value.copy(loading = false, password = "", error = null)
                    }
                    .onFailure { error ->
                        _state.value = _state.value.copy(
                            loading = false,
                            error = error.userMessage(),
                        )
                    }
            } finally {
                container.settingsRepository.clearOidcTransient()
            }
        }
    }

    fun updateServerUrl(value: String) {
        _state.value = _state.value.copy(serverUrl = value, error = null)
    }

    fun updatePhone(value: String) {
        _state.value = _state.value.copy(phone = value, error = null)
    }

    fun updatePassword(value: String) {
        _state.value = _state.value.copy(password = value, error = null)
    }

    fun signIn() {
        val state = _state.value
        if (state.loading) return
        val server = EndpointValidator.normalize(state.serverUrl)
        if (server == null) {
            _state.value = state.copy(
                error = "Enter a valid HTTPS server URL without a path or query.",
            )
            return
        }
        if (state.phone.isBlank() || state.password.isBlank()) {
            _state.value = state.copy(
                error = "Enter your phone number and password.",
            )
            return
        }

        viewModelScope.launch {
            _state.value = state.copy(loading = true, error = null)
            container.settingsRepository.saveEndpoint(server)
            container.endpointProvider.update(server, "")
            container.fieldRepository.login(state.phone, state.password)
                .onSuccess {
                    _state.value = _state.value.copy(
                        loading = false,
                        password = "",
                        error = null,
                    )
                }
                .onFailure { error ->
                    val message = if (error is HttpException && error.code() == 401) {
                        "The phone number or password is incorrect."
                    } else {
                        error.userMessage()
                    }
                    _state.value = _state.value.copy(
                        loading = false,
                        error = message,
                    )
                }
        }
    }
}
