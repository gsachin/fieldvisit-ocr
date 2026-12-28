package com.anitamedical.fieldvisit.ui.equipment

import android.app.Application
import android.graphics.Bitmap
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.NameplateExtraction
import com.anitamedical.fieldvisit.ocr.OcrResult
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

data class EquipmentDraft(
    val imagePath: String? = null,
    val ocrText: String = "",
    val ocrConfidence: Float? = null,
    val submissionId: String? = null,
    val nameplateAttachmentId: String? = null,
    val extraction: NameplateExtraction = NameplateExtraction(),
    val warnings: List<String> = emptyList(),
    val autoFixes: List<String> = emptyList(),
    val missingFields: List<String> = emptyList(),
    val manual: Boolean = false,
)

data class EquipmentDraftUiState(
    val processing: Boolean = false,
    val stage: String = "",
    val ready: Boolean = false,
    val message: String? = null,
)

class EquipmentDraftViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container

    private val _draft = MutableStateFlow(EquipmentDraft())
    val draft = _draft.asStateFlow()

    private val _uiState = MutableStateFlow(EquipmentDraftUiState())
    val uiState = _uiState.asStateFlow()

    fun process(bitmap: Bitmap, imagePath: String) {
        if (_uiState.value.processing) return
        viewModelScope.launch {
            _uiState.value = EquipmentDraftUiState(
                processing = true,
                stage = "Reading the nameplate",
            )
            val ocr = runCatching { container.ocrService.recognize(bitmap) }
                .getOrElse { OcrResult(text = "", confidence = null, lineCount = 0) }

            val settings = container.settingsRepository.settings.first()
            if (settings.phone.isBlank() || settings.token.isBlank()) {
                _uiState.value = EquipmentDraftUiState(
                    message = "Your session has expired. Sign in again.",
                )
                return@launch
            }

            _uiState.value = EquipmentDraftUiState(
                processing = true,
                stage = "Saving the nameplate photo",
            )
            val submission = runCatching {
                container.fieldRepository.createSubmission(
                    ocrText = ocr.text,
                    senderPhone = settings.phone,
                    kind = "equipment",
                )
            }.getOrElse { error ->
                _uiState.value = EquipmentDraftUiState(message = error.userMessage())
                return@launch
            }

            val upload = runCatching {
                container.fieldRepository.uploadPhoto(
                    submissionId = submission.id,
                    imagePath = imagePath,
                    kind = "serial_photo",
                )
            }
            val uploadWarning = upload.exceptionOrNull()?.let {
                "The nameplate photo did not upload. ${it.userMessage()}"
            }
            val nameplateAttachmentId = upload.getOrNull()?.id

            _uiState.value = EquipmentDraftUiState(
                processing = true,
                stage = "Extracting make, model and serial",
            )
            val result = runCatching {
                container.fieldRepository.extractNameplate(submission.id)
            }

            val draft = result.fold(
                onSuccess = { response ->
                    EquipmentDraft(
                        imagePath = imagePath,
                        ocrText = ocr.text,
                        ocrConfidence = ocr.confidence,
                        submissionId = submission.id,
                        nameplateAttachmentId = nameplateAttachmentId,
                        extraction = response.data,
                        warnings = listOfNotNull(uploadWarning) + response.warnings,
                        autoFixes = response.autoFixes,
                        missingFields = response.missingFields,
                    )
                },
                onFailure = { error ->
                    EquipmentDraft(
                        imagePath = imagePath,
                        ocrText = ocr.text,
                        ocrConfidence = ocr.confidence,
                        submissionId = submission.id,
                        nameplateAttachmentId = nameplateAttachmentId,
                        extraction = NameplateExtraction(),
                        warnings = listOfNotNull(
                            uploadWarning,
                            "Automatic extraction failed. Enter the nameplate details manually.",
                            error.userMessage(),
                        ),
                        missingFields = listOf("make", "model", "serial_number"),
                        manual = true,
                    )
                },
            )

            _draft.value = draft
            _uiState.value = EquipmentDraftUiState(
                processing = false,
                stage = "Ready to review",
                ready = true,
            )
        }
    }

    fun startManual() {
        if (_uiState.value.processing) return
        viewModelScope.launch {
            _uiState.value = EquipmentDraftUiState(
                processing = true,
                stage = "Preparing the form",
            )
            val settings = container.settingsRepository.settings.first()
            if (settings.phone.isBlank() || settings.token.isBlank()) {
                _uiState.value = EquipmentDraftUiState(
                    message = "Your session has expired. Sign in again.",
                )
                return@launch
            }
            val submission = runCatching {
                container.fieldRepository.createSubmission(
                    ocrText = null,
                    senderPhone = settings.phone,
                    kind = "equipment",
                )
            }.getOrElse { error ->
                _uiState.value = EquipmentDraftUiState(message = error.userMessage())
                return@launch
            }
            _draft.value = EquipmentDraft(
                submissionId = submission.id,
                manual = true,
                missingFields = listOf("make", "model", "serial_number"),
            )
            _uiState.value = EquipmentDraftUiState(
                processing = false,
                stage = "Ready to review",
                ready = true,
            )
        }
    }

    fun consumeReady() {
        _uiState.value = _uiState.value.copy(ready = false)
    }

    fun clear() {
        _draft.value = EquipmentDraft()
        _uiState.value = EquipmentDraftUiState()
    }
}
