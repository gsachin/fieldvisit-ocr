package com.anitamedical.fieldvisit.ui.inventory

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.data.MaterialTxnOut
import com.anitamedical.fieldvisit.data.MaterialWithAvailability
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import retrofit2.HttpException

data class MaterialSearchUiState(
    val loading: Boolean = false,
    val query: String = "",
    val items: List<MaterialOut> = emptyList(),
    val error: String? = null,
)

data class BarcodeLookupUiState(
    val loading: Boolean = false,
    val result: MaterialWithAvailability? = null,
    val notFound: Boolean = false,
    val error: String? = null,
)

data class MaterialSubmitUiState(
    val saving: Boolean = false,
    val saved: MaterialTxnOut? = null,
    val evidencePath: String? = null,
    val error: String? = null,
)

class MaterialViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = (application as AnitaApp).container.fieldRepository

    private val _search = MutableStateFlow(MaterialSearchUiState())
    val search = _search.asStateFlow()

    private val _lookup = MutableStateFlow(BarcodeLookupUiState())
    val lookup = _lookup.asStateFlow()

    private val _submit = MutableStateFlow(MaterialSubmitUiState())
    val submit = _submit.asStateFlow()

    fun lookupBarcode(raw: String) {
        val code = barcodeValue(raw)
        if (code == null) {
            _lookup.value = BarcodeLookupUiState(error = "Scan or enter a barcode.")
            return
        }
        viewModelScope.launch {
            _lookup.value = BarcodeLookupUiState(loading = true)
            runCatching { repository.materialByBarcode(code) }
                .onSuccess { _lookup.value = BarcodeLookupUiState(result = it) }
                .onFailure { error ->
                    _lookup.value = if (error is HttpException && error.code() == 404) {
                        BarcodeLookupUiState(notFound = true)
                    } else {
                        BarcodeLookupUiState(error = error.userMessage())
                    }
                }
        }
    }

    fun clearLookup() {
        _lookup.value = BarcodeLookupUiState()
    }

    fun search(query: String) {
        viewModelScope.launch {
            _search.value = MaterialSearchUiState(loading = true, query = query)
            runCatching { repository.materials(query) }
                .onSuccess {
                    _search.value = MaterialSearchUiState(query = query, items = it)
                }
                .onFailure {
                    _search.value = MaterialSearchUiState(
                        query = query,
                        error = it.userMessage(),
                    )
                }
        }
    }

    fun attachEvidence(path: String) {
        _submit.value = _submit.value.copy(evidencePath = path, error = null)
    }

    fun clearEvidence() {
        _submit.value = _submit.value.copy(evidencePath = null)
    }

    fun submit(ticketId: String, form: MaterialForm) {
        if (_submit.value.saving) return
        val missing = form.missingFields()
        if (missing.isNotEmpty()) {
            _submit.value = MaterialSubmitUiState(
                evidencePath = form.evidencePath,
                error = "Enter ${missing.joinToString(", ")} before saving.",
            )
            return
        }
        viewModelScope.launch {
            _submit.value = MaterialSubmitUiState(
                saving = true,
                evidencePath = form.evidencePath,
            )
            runCatching {
                val evidenceId = form.evidencePath?.let { path ->
                    repository.uploadTicketAttachment(
                        ticketId = ticketId,
                        imagePath = path,
                        kind = "material_slip",
                    ).id
                }
                val request = requireNotNull(form.toRequest(evidenceId))
                repository.addTicketMaterial(ticketId, request)
            }.onSuccess {
                _submit.value = MaterialSubmitUiState(saved = it)
            }.onFailure {
                _submit.value = MaterialSubmitUiState(
                    evidencePath = form.evidencePath,
                    error = it.userMessage(),
                )
            }
        }
    }

    fun consumeSaved() {
        _submit.value = MaterialSubmitUiState()
    }

    fun clear() {
        _search.value = MaterialSearchUiState()
        _lookup.value = BarcodeLookupUiState()
        _submit.value = MaterialSubmitUiState()
    }
}
