package com.anitamedical.fieldvisit.ui.completion

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.ProblemBody
import com.anitamedical.fieldvisit.data.TicketOut
import com.anitamedical.fieldvisit.data.VerificationStatusOut
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import retrofit2.HttpException

data class CompletionUiState(
    val loading: Boolean = false,
    val ticket: TicketOut? = null,
    val verification: VerificationStatusOut? = null,
    val issuing: Boolean = false,
    val issuedCode: String? = null,
    val issuedExpiresAt: String? = null,
    val issuedRequested: Boolean = false,
    val issuedDeliveryStatus: String? = null,
    val issuedMaskedRecipient: String? = null,
    val refreshing: Boolean = false,
    val verifying: Boolean = false,
    val uploadingEvidence: Boolean = false,
    val evidenceId: String? = null,
    val evidencePath: String? = null,
    val saving: Boolean = false,
    val message: String? = null,
    val error: String? = null,
    val missingFields: List<String> = emptyList(),
    val completed: TicketOut? = null,
)

class CompletionViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = (application as AnitaApp).container.fieldRepository
    private val json = Json { ignoreUnknownKeys = true }

    private val _state = MutableStateFlow(CompletionUiState())
    val state = _state.asStateFlow()

    fun load(ticketId: String) {
        viewModelScope.launch {
            _state.value = CompletionUiState(loading = true)
            val ticket = runCatching { repository.ticket(ticketId) }
            val verification = runCatching { repository.ticketVerification(ticketId) }
            _state.value = CompletionUiState(
                ticket = ticket.getOrNull(),
                verification = verification.getOrNull(),
                error = ticket.exceptionOrNull()?.userMessage()
                    ?: verification.exceptionOrNull()?.userMessage(),
            )
        }
    }

    fun issueCode(ticketId: String) {
        if (_state.value.issuing) return
        viewModelScope.launch {
            _state.value = _state.value.copy(
                issuing = true,
                error = null,
                message = null,
            )
            runCatching { repository.issueTicketVerification(ticketId) }
                .onSuccess { response ->
                    _state.value = _state.value.copy(
                        issuing = false,
                        issuedCode = response.code,
                        issuedExpiresAt = response.expiresAt,
                        issuedRequested = true,
                        issuedDeliveryStatus = response.deliveryStatus,
                        issuedMaskedRecipient = response.maskedRecipient,
                        message = response.code?.let {
                            "Show this code to the centre owner, then enter it below."
                        } ?: response.maskedRecipient?.let { masked ->
                            "Code sent to the centre contact ending $masked. " +
                                "Ask them to read it to you."
                        } ?: "The code will be delivered to the customer.",
                        error = null,
                    )
                }
                .onFailure {
                    _state.value = _state.value.copy(
                        issuing = false,
                        error = it.userMessage(),
                    )
                }
        }
    }

    fun refreshStatus(ticketId: String) {
        if (_state.value.refreshing) return
        viewModelScope.launch {
            _state.value = _state.value.copy(refreshing = true, error = null)
            runCatching { repository.ticketVerification(ticketId) }
                .onSuccess { status ->
                    _state.value = _state.value.copy(
                        refreshing = false,
                        verification = status,
                        issuedDeliveryStatus = status.deliveryStatus,
                        issuedMaskedRecipient = status.maskedRecipient,
                        error = null,
                    )
                }
                .onFailure {
                    _state.value = _state.value.copy(
                        refreshing = false,
                        error = it.userMessage(),
                    )
                }
        }
    }

    fun verifyCode(ticketId: String, code: String) {
        if (_state.value.verifying) return
        if (code.length != 6 || !code.all(Char::isDigit)) {
            _state.value = _state.value.copy(error = "Enter the six-digit owner code.")
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(
                verifying = true,
                error = null,
                message = null,
            )
            runCatching { repository.verifyTicketCode(ticketId, code) }
                .onSuccess { response ->
                    val status = runCatching {
                        repository.ticketVerification(ticketId)
                    }.getOrNull()
                    _state.value = _state.value.copy(
                        verifying = false,
                        verification = status ?: _state.value.verification,
                        message = when {
                            response.verified -> "Owner verified."
                            response.result == "expired" ->
                                "The code expired. Get a new owner code."
                            response.result == "locked" ->
                                "Too many attempts. Get a new owner code."
                            else ->
                                "Code did not match. ${response.attemptsRemaining} attempts left."
                        },
                    )
                }
                .onFailure {
                    _state.value = _state.value.copy(
                        verifying = false,
                        error = it.userMessage(),
                    )
                }
        }
    }

    fun uploadEvidence(ticketId: String, path: String) {
        if (_state.value.uploadingEvidence) return
        viewModelScope.launch {
            _state.value = _state.value.copy(
                uploadingEvidence = true,
                evidencePath = path,
                error = null,
            )
            runCatching {
                repository.uploadTicketAttachment(
                    ticketId = ticketId,
                    imagePath = path,
                    kind = "completion_evidence",
                )
            }.onSuccess { attachment ->
                _state.value = _state.value.copy(
                    uploadingEvidence = false,
                    evidenceId = attachment.id,
                    message = "Completion evidence attached.",
                )
            }.onFailure {
                _state.value = _state.value.copy(
                    uploadingEvidence = false,
                    evidencePath = null,
                    error = it.userMessage(),
                )
            }
        }
    }

    fun complete(ticketId: String, notes: String) {
        if (_state.value.saving) return
        if (notes.trim().length < 3) {
            _state.value = _state.value.copy(
                error = "Add completion notes describing the work.",
            )
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(
                saving = true,
                error = null,
                missingFields = emptyList(),
            )
            runCatching {
                repository.completeTicket(ticketId, notes.trim())
            }.onSuccess { ticket ->
                _state.value = _state.value.copy(
                    saving = false,
                    completed = ticket,
                )
            }.onFailure { error ->
                val (message, missing) = completionFailure(error)
                _state.value = _state.value.copy(
                    saving = false,
                    error = message,
                    missingFields = missing,
                )
            }
        }
    }

    fun consumeCompleted() {
        _state.value = _state.value.copy(completed = null)
    }

    private fun completionFailure(error: Throwable): Pair<String, List<String>> {
        if (error is HttpException && error.code() == 422) {
            val raw = runCatching {
                error.response()?.errorBody()?.string()
            }.getOrNull()
            val problem = raw?.let {
                runCatching { json.decodeFromString<ProblemBody>(it) }.getOrNull()
            }
            if (problem?.detail != null || problem?.missingFields?.isNotEmpty() == true) {
                return (problem?.detail ?: error.userMessage()) to
                    (problem?.missingFields ?: emptyList())
            }
        }
        return error.userMessage() to emptyList()
    }

    fun clear() {
        _state.value = CompletionUiState()
    }
}
