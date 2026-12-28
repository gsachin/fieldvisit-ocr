package com.anitamedical.fieldvisit.ui.centre

import android.app.Application
import android.graphics.Bitmap
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.CentreExtraction
import com.anitamedical.fieldvisit.data.MatchCandidate
import com.anitamedical.fieldvisit.data.MatchRequest
import com.anitamedical.fieldvisit.data.ProposalLocation
import com.anitamedical.fieldvisit.data.ProposalOut
import com.anitamedical.fieldvisit.ocr.OcrResult
import com.anitamedical.fieldvisit.util.pinValidationError
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

data class CentreDraft(
    val imagePath: String? = null,
    val ocrText: String = "",
    val ocrConfidence: Float? = null,
    val submissionId: String? = null,
    val extraction: CentreExtraction = CentreExtraction(),
    val warnings: List<String> = emptyList(),
    val autoFixes: List<String> = emptyList(),
    val missingFields: List<String> = emptyList(),
    val manual: Boolean = false,
    val resubmit: ProposalOut? = null,
)

data class CentreDraftUiState(
    val processing: Boolean = false,
    val stage: String = "",
    val ready: Boolean = false,
    val message: String? = null,
)

data class LocationUiState(
    val loading: Boolean = false,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val accuracy: Float? = null,
    val label: String? = null,
    val error: String? = null,
    /** PIN code the coordinates were resolved from, or null for a GPS fix. */
    val pin: String? = null,
)

data class MatchUiState(
    val loading: Boolean = false,
    val candidates: List<MatchCandidate> = emptyList(),
    val error: String? = null,
)

data class SubmitUiState(
    val saving: Boolean = false,
    val proposal: ProposalOut? = null,
    val error: String? = null,
)

class CentreDraftViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container

    private val _draft = MutableStateFlow(CentreDraft())
    val draft = _draft.asStateFlow()

    private val _uiState = MutableStateFlow(CentreDraftUiState())
    val uiState = _uiState.asStateFlow()

    private val _location = MutableStateFlow(LocationUiState())
    val location = _location.asStateFlow()

    private val _matches = MutableStateFlow(MatchUiState())
    val matches = _matches.asStateFlow()

    private val _submit = MutableStateFlow(SubmitUiState())
    val submit = _submit.asStateFlow()

    fun process(bitmap: Bitmap, imagePath: String) {
        if (_uiState.value.processing) return
        viewModelScope.launch {
            _uiState.value = CentreDraftUiState(processing = true, stage = "Reading the card")
            val ocr = runCatching { container.ocrService.recognize(bitmap) }
                .getOrElse { OcrResult(text = "", confidence = null, lineCount = 0) }

            val settings = container.settingsRepository.settings.first()
            if (settings.phone.isBlank() || settings.token.isBlank()) {
                _uiState.value = CentreDraftUiState(
                    message = "Your session has expired. Sign in again.",
                )
                return@launch
            }

            _uiState.value = CentreDraftUiState(
                processing = true,
                stage = "Creating the visit",
            )
            val submission = runCatching {
                container.fieldRepository.createSubmission(ocr.text, settings.phone)
            }.getOrElse { error ->
                _uiState.value = CentreDraftUiState(message = error.userMessage())
                return@launch
            }

            _uiState.value = CentreDraftUiState(
                processing = true,
                stage = "Uploading the photo",
            )
            val uploadWarning = runCatching {
                container.fieldRepository.uploadPhoto(submission.id, imagePath)
            }.exceptionOrNull()?.let {
                "The photo did not upload. ${it.userMessage()}"
            }

            _uiState.value = CentreDraftUiState(
                processing = true,
                stage = "Extracting centre details",
            )
            val result = runCatching {
                container.fieldRepository.extractCentre(submission.id)
            }

            val draft = result.fold(
                onSuccess = { response ->
                    CentreDraft(
                        imagePath = imagePath,
                        ocrText = ocr.text,
                        ocrConfidence = ocr.confidence,
                        submissionId = submission.id,
                        extraction = response.data,
                        warnings = listOfNotNull(uploadWarning) + response.warnings,
                        autoFixes = response.autoFixes,
                        missingFields = response.missingFields,
                    )
                },
                onFailure = { error ->
                    CentreDraft(
                        imagePath = imagePath,
                        ocrText = ocr.text,
                        ocrConfidence = ocr.confidence,
                        submissionId = submission.id,
                        extraction = CentreExtraction(),
                        warnings = listOfNotNull(
                            uploadWarning,
                            "Automatic extraction failed. Enter the details manually.",
                            error.userMessage(),
                        ),
                        missingFields = listOf(
                            "centre_name",
                            "phones",
                            "address.line1",
                            "address.pin",
                            "address.district",
                        ),
                        manual = true,
                    )
                },
            )

            _draft.value = draft
            _uiState.value = CentreDraftUiState(
                processing = false,
                stage = "Ready to review",
                ready = true,
            )
        }
    }

    fun startManual() {
        if (_uiState.value.processing) return
        viewModelScope.launch {
            _uiState.value = CentreDraftUiState(
                processing = true,
                stage = "Preparing the form",
            )
            val settings = container.settingsRepository.settings.first()
            if (settings.phone.isBlank() || settings.token.isBlank()) {
                _uiState.value = CentreDraftUiState(
                    message = "Your session has expired. Sign in again.",
                )
                return@launch
            }
            val submission = runCatching {
                container.fieldRepository.createSubmission(null, settings.phone)
            }.getOrElse { error ->
                _uiState.value = CentreDraftUiState(message = error.userMessage())
                return@launch
            }
            _draft.value = CentreDraft(
                submissionId = submission.id,
                manual = true,
                missingFields = listOf(
                    "centre_name",
                    "phones",
                    "address.line1",
                    "address.pin",
                    "address.district",
                ),
            )
            _uiState.value = CentreDraftUiState(
                processing = false,
                stage = "Ready to review",
                ready = true,
            )
        }
    }

    /** G3 / AND-02: pre-fill the centre form from a returned create request. */
    fun prepareResubmitCreate(proposal: ProposalOut) {
        _draft.value = CentreDraft(
            submissionId = proposal.submissionId,
            resubmit = proposal,
        )
        val location = proposal.proposedValues?.location
        _location.value = if (location?.latitude != null && location.longitude != null) {
            LocationUiState(
                latitude = location.latitude,
                longitude = location.longitude,
                label = "Location from the returned request",
            )
        } else {
            LocationUiState()
        }
        _matches.value = MatchUiState()
        _submit.value = SubmitUiState()
        _uiState.value = CentreDraftUiState(
            processing = false,
            stage = "Ready to resubmit",
            ready = true,
        )
    }

    fun captureLocation() {
        if (_location.value.loading) return
        viewModelScope.launch {
            _location.value = LocationUiState(loading = true)
            val fix = container.locationService.currentLocation()
            if (fix == null) {
                _location.value = LocationUiState(
                    error = "Could not get a location fix. Move near a window and try again.",
                )
                return@launch
            }
            val label = container.locationService.describe(fix.latitude, fix.longitude)
            _location.value = LocationUiState(
                latitude = fix.latitude,
                longitude = fix.longitude,
                accuracy = fix.accuracy,
                label = label,
            )
        }
    }

    /** Drop a PIN-derived location when the PIN is edited to an invalid value. */
    fun clearPinLocation() {
        if (_location.value.pin != null && !_location.value.loading) {
            _location.value = LocationUiState()
        }
    }

    /**
     * Resolve the geo-location field from the entered PIN code: geocode the
     * PIN to coordinates and reverse-geocode the place label for display.
     */
    fun captureLocationFromPin(rawPin: String) {
        if (_location.value.loading) return
        val pin = rawPin.trim()
        val pinError = pinValidationError(pin, required = true)
        if (pinError != null) {
            _location.value = _location.value.copy(error = pinError)
            return
        }
        if (_location.value.pin == pin && _location.value.latitude != null) return
        viewModelScope.launch {
            _location.value = _location.value.copy(loading = true, error = null)
            val place = container.locationService.geocode("$pin, India")
            if (place == null) {
                _location.value = _location.value.copy(
                    loading = false,
                    error = "Could not find a location for PIN $pin. " +
                        "Check the PIN code and try again, or use my location.",
                )
                return@launch
            }
            val label = container.locationService.describe(
                place.latitude,
                place.longitude,
            ) ?: place.label
            _location.value = LocationUiState(
                latitude = place.latitude,
                longitude = place.longitude,
                accuracy = null,
                label = label ?: "Location from PIN $pin",
                pin = pin,
            )
        }
    }

    fun findMatches(form: CentreForm) {
        if (_matches.value.loading) return
        viewModelScope.launch {
            _matches.value = MatchUiState(loading = true)
            val location = _location.value
            val request = MatchRequest(
                centreName = form.centreName.trim().ifBlank { null },
                centreCode = form.centreCode.trim().ifBlank { null },
                phones = form.phones.map { it.trim() }.filter { it.isNotEmpty() },
                pin = form.pin.trim().ifBlank { null },
                addressText = form.addressSummary().ifBlank { null },
                latitude = location.latitude,
                longitude = location.longitude,
            )
            _matches.value = runCatching {
                container.fieldRepository.match(request)
            }.fold(
                onSuccess = { MatchUiState(candidates = it.candidates) },
                onFailure = { MatchUiState(error = it.userMessage()) },
            )
        }
    }

    fun submit(form: CentreForm) {
        if (_submit.value.saving) return
        val errors = form.fieldErrors()
        if (errors.isNotEmpty()) {
            _submit.value = SubmitUiState(
                error = errors.values.joinToString(" "),
            )
            return
        }
        val submissionId = _draft.value.submissionId
        if (submissionId == null) {
            _submit.value = SubmitUiState(
                error = "The visit is not ready. Capture the card again.",
            )
            return
        }
        val resubmit = _draft.value.resubmit
        if (resubmit != null && resubmit.status != "returned") {
            _submit.value = SubmitUiState(
                error = "Only returned requests can be resubmitted.",
            )
            return
        }

        viewModelScope.launch {
            _submit.value = SubmitUiState(saving = true)
            val settings = container.settingsRepository.settings.first()
            if (settings.phone.isBlank() || settings.token.isBlank()) {
                _submit.value = SubmitUiState(
                    error = "Your session has expired. Sign in again.",
                )
                return@launch
            }
            val location = _location.value
            val proposalLocation = if (
                location.latitude != null && location.longitude != null
            ) {
                ProposalLocation(location.latitude, location.longitude)
            } else {
                null
            }

            runCatching {
                if (resubmit != null) {
                    container.fieldRepository.propose(
                        form.toProposal(
                            submissionId = submissionId,
                            requestedByPhone = settings.phone,
                            location = proposalLocation,
                            supersedesRequestId = resubmit.id,
                            reason = resubmit.reason,
                            duplicateCandidateId = resubmit.duplicateCandidateId
                                ?: resubmit.proposedValues?.duplicateCandidateId,
                        ),
                    )
                } else {
                    container.fieldRepository.patchSubmission(
                        submissionId,
                        form.toPatchData(),
                        _draft.value.warnings,
                    )
                    container.fieldRepository.propose(
                        form.toProposal(
                            submissionId = submissionId,
                            requestedByPhone = settings.phone,
                            location = proposalLocation,
                        ),
                    )
                }
            }.onSuccess { proposal ->
                _submit.value = SubmitUiState(proposal = proposal)
            }.onFailure { error ->
                _submit.value = SubmitUiState(error = error.userMessage())
            }
        }
    }

    fun consumeReady() {
        _uiState.value = _uiState.value.copy(ready = false)
    }

    fun clear() {
        _draft.value = CentreDraft()
        _uiState.value = CentreDraftUiState()
        _location.value = LocationUiState()
        _matches.value = MatchUiState()
        _submit.value = SubmitUiState()
    }
}
