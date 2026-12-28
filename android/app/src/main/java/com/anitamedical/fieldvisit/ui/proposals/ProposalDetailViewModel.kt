package com.anitamedical.fieldvisit.ui.proposals

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.ProposalOut
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class ProposalDetailUiState(
    val loading: Boolean = false,
    val proposal: ProposalOut? = null,
    val error: String? = null,
)

class ProposalDetailViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = (application as AnitaApp).container.fieldRepository
    private val _state = MutableStateFlow(ProposalDetailUiState())
    val state = _state.asStateFlow()

    fun load(requestId: String) {
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            runCatching { repository.myRequest(requestId) }
                .onSuccess { proposal ->
                    _state.value = ProposalDetailUiState(proposal = proposal)
                }
                .onFailure { error ->
                    _state.value = _state.value.copy(
                        loading = false,
                        error = error.userMessage(),
                    )
                }
        }
    }
}
