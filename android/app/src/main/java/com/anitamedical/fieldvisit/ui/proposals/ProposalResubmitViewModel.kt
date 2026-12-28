package com.anitamedical.fieldvisit.ui.proposals

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.ProposalOut
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

data class ProposalResubmitUiState(
    val loading: Boolean = false,
    val proposal: ProposalOut? = null,
    val saving: Boolean = false,
    val created: ProposalOut? = null,
    val error: String? = null,
)

class ProposalResubmitViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container
    private val repository = container.fieldRepository
    private val _state = MutableStateFlow(ProposalResubmitUiState())
    val state = _state.asStateFlow()

    fun load(requestId: String) {
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            runCatching { repository.myRequest(requestId) }
                .onSuccess { proposal ->
                    _state.value = ProposalResubmitUiState(proposal = proposal)
                }
                .onFailure { error ->
                    _state.value = _state.value.copy(
                        loading = false,
                        error = error.userMessage(),
                    )
                }
        }
    }

    fun submit(form: UpdateResubmitForm) {
        val proposal = _state.value.proposal ?: return
        if (_state.value.saving) return
        if (proposal.kind != "update") {
            _state.value = _state.value.copy(
                error = "Only update requests can be resubmitted from this form.",
            )
            return
        }
        if (!canEditAndResubmit(proposal)) {
            _state.value = _state.value.copy(
                error = "Only returned requests can be resubmitted.",
            )
            return
        }
        val centreId = proposal.centreId
        if (centreId.isNullOrBlank()) {
            _state.value = _state.value.copy(
                error = "The request has no centre to update.",
            )
            return
        }
        val validationErrors = form.validationErrors()
        if (validationErrors.isNotEmpty()) {
            _state.value = _state.value.copy(
                error = validationErrors.values.joinToString(" "),
            )
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(saving = true, error = null)
            val settings = container.settingsRepository.settings.first()
            if (settings.phone.isBlank() || settings.token.isBlank()) {
                _state.value = _state.value.copy(
                    saving = false,
                    error = "Your session has expired. Sign in again.",
                )
                return@launch
            }
            runCatching {
                repository.proposeUpdate(
                    centreId,
                    form.toRequest(
                        requestedByPhone = settings.phone,
                        supersedesRequestId = proposal.id,
                    ),
                )
            }.onSuccess { created ->
                _state.value = _state.value.copy(saving = false, created = created)
            }.onFailure { error ->
                _state.value = _state.value.copy(
                    saving = false,
                    error = error.userMessage(),
                )
            }
        }
    }
}
