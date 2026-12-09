package com.anitamedical.fieldvisit.ui.report

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.ServiceReportOut
import com.anitamedical.fieldvisit.util.userMessage
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import retrofit2.HttpException

data class ServiceReportUiState(
    val loading: Boolean = false,
    val report: ServiceReportOut? = null,
    val generating: Boolean = false,
    val loadingPdf: Boolean = false,
    val pdfPath: String? = null,
    val error: String? = null,
)

class ServiceReportViewModel(application: Application) : AndroidViewModel(application) {
    private val appContext = application
    private val repository = (application as AnitaApp).container.fieldRepository

    private val _state = MutableStateFlow(ServiceReportUiState())
    val state = _state.asStateFlow()

    fun load(ticketId: String) {
        viewModelScope.launch {
            _state.value = ServiceReportUiState(loading = true)
            runCatching { repository.serviceReport(ticketId) }
                .onSuccess { report ->
                    _state.value = ServiceReportUiState(report = report)
                }
                .onFailure { error ->
                    _state.value = ServiceReportUiState(
                        error = if (error is HttpException && error.code() == 404) {
                            "No service report exists for this ticket yet."
                        } else {
                            error.userMessage()
                        },
                    )
                }
        }
    }

    fun generate(ticketId: String, force: Boolean = false) {
        if (_state.value.generating) return
        viewModelScope.launch {
            _state.value = _state.value.copy(generating = true, error = null)
            runCatching { repository.generateServiceReportPdf(ticketId, force) }
                .onSuccess { report ->
                    _state.value = _state.value.copy(
                        generating = false,
                        report = report,
                        pdfPath = null,
                    )
                }
                .onFailure { error ->
                    _state.value = _state.value.copy(
                        generating = false,
                        error = error.userMessage(),
                    )
                }
        }
    }

    fun loadPdf(ticketId: String) {
        if (_state.value.loadingPdf) return
        viewModelScope.launch {
            _state.value = _state.value.copy(loadingPdf = true, error = null)
            runCatching { repository.downloadServiceReportPdf(ticketId) }
                .onSuccess { bytes ->
                    val dir = File(appContext.cacheDir, "reports").apply { mkdirs() }
                    val file = File(dir, "service-report-$ticketId.pdf")
                    withContext(Dispatchers.IO) { file.writeBytes(bytes) }
                    _state.value = _state.value.copy(
                        loadingPdf = false,
                        pdfPath = file.absolutePath,
                    )
                }
                .onFailure { error ->
                    _state.value = _state.value.copy(
                        loadingPdf = false,
                        error = error.userMessage(),
                    )
                }
        }
    }

    fun clear() {
        _state.value = ServiceReportUiState()
    }
}
