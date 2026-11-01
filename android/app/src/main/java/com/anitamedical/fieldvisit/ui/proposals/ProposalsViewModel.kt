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

data class ProposalsUiState(
    val loading: Boolean = false,
    val items: List<ProposalOut> = emptyList(),
    val error: String? = null,
)

class ProposalsViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = (application as AnitaApp).container.fieldRepository
    private val _state = MutableStateFlow(ProposalsUiState(loading = true))
    val state = _state.asStateFlow()

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            runCatching { repository.myRequests() }
                .onSuccess { items ->
                    _state.value = ProposalsUiState(items = items)
                }
                .onFailure { error ->
                    _state.value = ProposalsUiState(error = error.userMessage())
                }
        }
    }
}
