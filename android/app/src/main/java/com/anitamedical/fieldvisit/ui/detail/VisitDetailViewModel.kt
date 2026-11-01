package com.anitamedical.fieldvisit.ui.detail

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.db.VisitEntity
import com.anitamedical.fieldvisit.sync.SyncScheduler
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class DeleteVisitState(
    val deleting: Boolean = false,
    val deleted: Boolean = false,
    val error: String? = null,
)

class VisitDetailViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container
    private val _deleteState = MutableStateFlow(DeleteVisitState())
    val deleteState = _deleteState.asStateFlow()

    fun delete(visit: VisitEntity) {
        if (_deleteState.value.deleting || _deleteState.value.deleted) return
        viewModelScope.launch {
            _deleteState.value = DeleteVisitState(deleting = true)
            runCatching {
                container.visitRepository.delete(visit.id)
            }.onSuccess {
                runCatching {
                    SyncScheduler.enqueueDelete(getApplication(), visit.id)
                }
                _deleteState.value = DeleteVisitState(deleted = true)
            }.onFailure { error ->
                _deleteState.value = DeleteVisitState(error = error.userMessage())
            }
        }
    }
}
