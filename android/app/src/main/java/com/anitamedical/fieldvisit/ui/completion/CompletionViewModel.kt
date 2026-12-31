package com.anitamedical.fieldvisit.ui.completion

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.MaterialTxnOut
import com.anitamedical.fieldvisit.data.ProblemBody
import com.anitamedical.fieldvisit.data.TicketOut
import com.anitamedical.fieldvisit.data.VerificationStatusOut
import com.anitamedical.fieldvisit.util.userMessage
import java.time.LocalDate
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import retrofit2.HttpException

/** US-013 close-job outcomes, in picker order. */
val CLOSE_JOB_OUTCOMES = listOf(
    "complete",
    "parts_awaited",
    "under_observation",
    "incomplete",
)

fun closeJobOutcomeLabel(outcome: String): String = when (outcome) {
    "complete" -> "Job completed"
    "parts_awaited" -> "Parts awaited"
    "under_observation" -> "Under observation"
    "incomplete" -> "Incomplete"
    else -> outcome.split('_').joinToString(" ") { it.replaceFirstChar(Char::uppercase) }
}

fun closeJobOutcomeIsComplete(outcome: String): Boolean = outcome == "complete"

/** Backend rule: parts_awaited and incomplete require a reason. */
fun closeJobOutcomeRequiresReason(outcome: String): Boolean =
    outcome == "parts_awaited" || outcome == "incomplete"

/** Backend rule: under_observation requires a follow-up date. */
fun closeJobOutcomeRequiresFollowUp(outcome: String): Boolean =
    outcome == "under_observation"

/** The follow-up picker is offered where a return visit is expected. */
fun closeJobOutcomeShowsFollowUp(outcome: String): Boolean =
    outcome == "under_observation" || outcome == "parts_awaited"

/**
 * Client-side mirror of the backend completion contract: notes are
 * always required (min 3 chars); non-complete outcomes additionally
 * require the reason / follow-up date above and keep the ticket open.
 * Returns the error to show, or null when the submission is valid.
 */
fun closeJobOutcomeError(
    outcome: String,
    notes: String,
    reason: String,
    followUpDate: LocalDate?,
): String? = when {
    notes.trim().length < 3 ->
        "Add completion notes describing the work."
    closeJobOutcomeRequiresReason(outcome) && reason.isBlank() ->
        "Give a reason for this outcome. Your manager will see it."
    closeJobOutcomeRequiresFollowUp(outcome) && followUpDate == null ->
        "Choose a follow-up date for under observation."
    else -> null
}

/**
 * F-05: replaced movements that still need their own replacement photo.
 * Matches the backend completion gate (approved REPLACED without evidence),
 * and also surfaces proposed replacements so the photo can be attached early.
 */
fun replacementEvidenceRequired(materials: List<MaterialTxnOut>): List<MaterialTxnOut> =
    materials.filter {
        it.transactionType == "replaced" &&
            it.status != "rejected" &&
            it.evidenceAttachmentId.isNullOrBlank()
    }

data class CompletionUiState(
    val loading: Boolean = false,
    val ticket: TicketOut? = null,
    val verification: VerificationStatusOut? = null,
    val materials: List<MaterialTxnOut> = emptyList(),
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
    val uploadingReplacementTransactionId: String? = null,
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
            val materials = runCatching { repository.ticketMaterials(ticketId) }
            _state.value = CompletionUiState(
                ticket = ticket.getOrNull(),
                verification = verification.getOrNull(),
                materials = materials.getOrDefault(emptyList()),
                error = ticket.exceptionOrNull()?.userMessage()
                    ?: verification.exceptionOrNull()?.userMessage()
                    ?: materials.exceptionOrNull()?.userMessage(),
            )
        }
    }

    /** Upload a replacement photo and link it to an existing ticket movement. */
    fun uploadReplacementEvidence(ticketId: String, transactionId: String, path: String) {
        if (_state.value.uploadingReplacementTransactionId != null) return
        viewModelScope.launch {
            _state.value = _state.value.copy(
                uploadingReplacementTransactionId = transactionId,
                error = null,
                message = null,
            )
            runCatching {
                val attachment = repository.uploadTicketAttachment(
                    ticketId = ticketId,
                    imagePath = path,
                    kind = "material_slip",
                )
                repository.attachTicketMaterialEvidence(
                    ticketId = ticketId,
                    transactionId = transactionId,
                    evidenceAttachmentId = attachment.id,
                )
            }.onSuccess { updated ->
                val materials = _state.value.materials.map {
                    if (it.id == updated.id) updated else it
                }
                val stillMissing = replacementEvidenceRequired(materials).isNotEmpty()
                _state.value = _state.value.copy(
                    uploadingReplacementTransactionId = null,
                    materials = materials,
                    missingFields = if (stillMissing) {
                        _state.value.missingFields
                    } else {
                        _state.value.missingFields.filterNot { it == "replacement_photo" }
                    },
                    message = "Replacement photo attached.",
                )
            }.onFailure {
                _state.value = _state.value.copy(
                    uploadingReplacementTransactionId = null,
                    error = it.userMessage(),
                )
            }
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

    fun complete(
        ticketId: String,
        notes: String,
        outcome: String = "complete",
        reason: String = "",
        followUpDate: String? = null,
    ) {
        if (_state.value.saving) return
        val followUp = followUpDate?.let {
            runCatching { LocalDate.parse(it) }.getOrNull()
        }
        closeJobOutcomeError(outcome, notes, reason, followUp)?.let { message ->
            _state.value = _state.value.copy(error = message)
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(
                saving = true,
                error = null,
                missingFields = emptyList(),
            )
            runCatching {
                if (closeJobOutcomeIsComplete(outcome)) {
                    repository.completeTicket(ticketId, notes.trim())
                } else {
                    // US-013: non-complete outcomes keep the ticket open
                    // and bypass the completion gate on the server.
                    repository.completeTicket(
                        ticketId = ticketId,
                        notes = notes.trim(),
                        outcome = outcome,
                        reason = reason,
                        followUpDate = followUp?.toString(),
                    )
                }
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
