package com.anitamedical.fieldvisit.ui.capture

import android.app.Application
import android.graphics.Bitmap
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.CustomerData
import com.anitamedical.fieldvisit.ocr.OcrResult
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class VisitDraft(
    val imagePath: String? = null,
    val ocrText: String = "",
    val ocrConfidence: Float? = null,
    val customer: CustomerData = CustomerData(),
    val warnings: List<String> = emptyList(),
    val modelName: String? = null,
    val promptVersion: String? = null,
    val extractionError: String? = null,
)

data class DraftUiState(
    val processing: Boolean = false,
    val stage: String = "",
    val ready: Boolean = false,
    val message: String? = null,
)

class VisitDraftViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container

    private val _draft = MutableStateFlow(VisitDraft())
    val draft = _draft.asStateFlow()

    private val _uiState = MutableStateFlow(DraftUiState())
    val uiState = _uiState.asStateFlow()

    fun process(bitmap: Bitmap, imagePath: String) {
        if (_uiState.value.processing) return
        viewModelScope.launch {
            _uiState.value = DraftUiState(processing = true, stage = "Reading the card")

            val ocr = runCatching { container.ocrService.recognize(bitmap) }
                .getOrElse { OcrResult(text = "", confidence = null, lineCount = 0) }

            _uiState.value = DraftUiState(
                processing = true,
                stage = "Extracting customer details",
            )

            val extraction = if (ocr.text.isBlank()) {
                Result.failure(IllegalStateException("No text found on the card."))
            } else {
                container.extractionRepository.extract(ocr.text)
            }

            val draft = extraction.fold(
                onSuccess = { response ->
                    VisitDraft(
                        imagePath = imagePath,
                        ocrText = ocr.text,
                        ocrConfidence = ocr.confidence,
                        customer = response.data,
                        warnings = response.data.warnings,
                        modelName = response.meta.model,
                        promptVersion = response.meta.promptVersion,
                    )
                },
                onFailure = { error ->
                    val message = error.userMessage()
                    val noText = ocr.text.isBlank()
                    VisitDraft(
                        imagePath = imagePath,
                        ocrText = ocr.text,
                        ocrConfidence = ocr.confidence,
                        customer = CustomerData(),
                        warnings = if (noText) {
                            listOf("No text was found on the card. Enter the details manually.")
                        } else {
                            listOf("Automatic extraction failed. Enter the details manually.", message)
                        },
                        extractionError = if (noText) null else message,
                    )
                },
            )

            _draft.value = draft
            _uiState.value = DraftUiState(
                processing = false,
                stage = "Ready to review",
                ready = true,
                message = draft.extractionError,
            )
        }
    }

    fun consumeReady() {
        _uiState.update { it.copy(ready = false) }
    }

    fun retryExtraction() {
        val current = _draft.value
        if (current.ocrText.isBlank() || _uiState.value.processing) return
        viewModelScope.launch {
            _uiState.value = DraftUiState(processing = true, stage = "Retrying extraction")
            val result = container.extractionRepository.extract(current.ocrText)
            _draft.value = result.fold(
                onSuccess = { response ->
                    current.copy(
                        customer = response.data,
                        warnings = response.data.warnings,
                        modelName = response.meta.model,
                        promptVersion = response.meta.promptVersion,
                        extractionError = null,
                    )
                },
                onFailure = { error ->
                    val message = error.userMessage()
                    current.copy(
                        warnings = listOf(
                            "Automatic extraction failed. Enter the details manually.",
                            message,
                        ),
                        extractionError = message,
                    )
                },
            )
            _uiState.value = DraftUiState(processing = false, stage = "Ready to review")
        }
    }

    fun startManual() {
        _draft.value = VisitDraft(
            warnings = listOf("Enter the customer details manually."),
        )
        _uiState.value = DraftUiState(ready = true)
    }

    fun clear() {
        _draft.value = VisitDraft()
        _uiState.value = DraftUiState()
    }
}
