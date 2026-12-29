package com.anitamedical.fieldvisit.ui.commercial

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.ApprovalChainOut
import com.anitamedical.fieldvisit.data.CommercialRegisterItemOut
import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.data.ProblemBody
import com.anitamedical.fieldvisit.data.PurchaseOrderCreateRequest
import com.anitamedical.fieldvisit.data.PurchaseOrderOut
import com.anitamedical.fieldvisit.data.QuotationOut
import com.anitamedical.fieldvisit.data.ServiceCatalogue
import com.anitamedical.fieldvisit.util.userMessage
import java.io.File
import java.util.UUID
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import retrofit2.HttpException

data class TicketQuotationsUiState(
    val loading: Boolean = false,
    val items: List<CommercialRegisterItemOut> = emptyList(),
    val error: String? = null,
)

data class QuotationDetailUiState(
    val loading: Boolean = false,
    val quotation: QuotationOut? = null,
    val registerItem: CommercialRegisterItemOut? = null,
    val approvals: ApprovalChainOut? = null,
    val savingAction: Boolean = false,
    val amended: QuotationOut? = null,
    val error: String? = null,
    val message: String? = null,
)

data class QuotationSaveUiState(
    val saving: Boolean = false,
    val saved: QuotationOut? = null,
    val error: String? = null,
    val progress: QuotationSaveProgress? = null,
    val failedFileLocalId: String? = null,
)

data class MaterialSearchUiState(
    val loading: Boolean = false,
    val query: String = "",
    val items: List<MaterialOut> = emptyList(),
    val error: String? = null,
)

// T13/AND-03: Service Master picker state for the quotation form. Results are
// identity-only — charge/GST are masked for field users and never rendered.
data class ServiceSearchUiState(
    val loading: Boolean = false,
    val query: String = "",
    val items: List<ServiceCatalogue> = emptyList(),
    val error: String? = null,
)

data class PurchaseOrderDetailUiState(
    val loading: Boolean = false,
    val purchaseOrder: PurchaseOrderOut? = null,
    val saving: Boolean = false,
    val error: String? = null,
)

data class PurchaseOrderSaveUiState(
    val saving: Boolean = false,
    val saved: PurchaseOrderOut? = null,
    val error: String? = null,
)

class CommercialViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = (application as AnitaApp).container.fieldRepository
    private val json = Json { ignoreUnknownKeys = true }

    private val _ticketQuotations = MutableStateFlow(TicketQuotationsUiState())
    val ticketQuotations = _ticketQuotations.asStateFlow()

    private val _quotationDetail = MutableStateFlow(QuotationDetailUiState())
    val quotationDetail = _quotationDetail.asStateFlow()

    private val _quotationSave = MutableStateFlow(QuotationSaveUiState())
    val quotationSave = _quotationSave.asStateFlow()

    // CQW/Step 5 (R11): form state (lines, valid-until, note, pending files,
    // existing attachments) lives in the ViewModel so rotation/process
    // recreation keeps a typed note and picked files.
    private val _quotationForm = MutableStateFlow(QuotationForm())
    val quotationForm = _quotationForm.asStateFlow()
    private var quotationFormKey: String? = null
    private var quotationFormLoaded = false
    private var quotationSubmissionKey: String? = null

    private val _materialSearch = MutableStateFlow(MaterialSearchUiState())
    val materialSearch = _materialSearch.asStateFlow()

    private val _serviceSearch = MutableStateFlow(ServiceSearchUiState())
    val serviceSearch = _serviceSearch.asStateFlow()

    private val _purchaseOrderDetail = MutableStateFlow(PurchaseOrderDetailUiState())
    val purchaseOrderDetail = _purchaseOrderDetail.asStateFlow()

    private val _purchaseOrderSave = MutableStateFlow(PurchaseOrderSaveUiState())
    val purchaseOrderSave = _purchaseOrderSave.asStateFlow()

    fun loadTicketQuotations(ticketId: String) {
        viewModelScope.launch {
            _ticketQuotations.value = TicketQuotationsUiState(loading = true)
            runCatching { repository.quotationsForTicket(ticketId) }
                .onSuccess { items ->
                    _ticketQuotations.value = TicketQuotationsUiState(items = items)
                }
                .onFailure { error ->
                    _ticketQuotations.value =
                        TicketQuotationsUiState(error = error.userMessage())
                }
        }
    }

    fun loadQuotation(quotationId: String) {
        viewModelScope.launch {
            _quotationDetail.value = QuotationDetailUiState(loading = true)
            val quotation = runCatching { repository.quotation(quotationId) }
            val quote = quotation.getOrNull()
            val registerItem = quote?.let { loaded ->
                runCatching {
                    repository.quotationsForTicket(loaded.ticketId)
                }.getOrNull()?.firstOrNull { it.id == quotationId }
            }
            val approvals = if (quote?.status == "pending_approval") {
                runCatching { repository.quotationApprovals(quotationId) }.getOrNull()
            } else {
                null
            }
            _quotationDetail.value = QuotationDetailUiState(
                quotation = quote,
                registerItem = registerItem,
                approvals = approvals,
                error = quotation.exceptionOrNull()?.let(::problemMessage),
            )
        }
    }

    fun acceptQuotation(quotationId: String) = quotationAction(quotationId, "Acceptance recorded.") {
        repository.acceptQuotation(quotationId)
    }

    fun rejectQuotation(quotationId: String, reason: String) {
        val reasonError = quotationRejectReasonError(reason)
        if (reasonError != null) {
            _quotationDetail.value = _quotationDetail.value.copy(error = reasonError)
            return
        }
        quotationAction(quotationId, "Quotation rejected.") {
            repository.rejectQuotation(quotationId, reason.trim())
        }
    }

    fun amendQuotation(quotationId: String) {
        if (_quotationDetail.value.savingAction) return
        viewModelScope.launch {
            _quotationDetail.value = _quotationDetail.value.copy(
                savingAction = true,
                error = null,
                message = null,
                amended = null,
            )
            runCatching { repository.amendQuotation(quotationId) }
                .onSuccess { amended ->
                    _quotationDetail.value = _quotationDetail.value.copy(
                        savingAction = false,
                        amended = amended,
                    )
                }
                .onFailure { error ->
                    _quotationDetail.value = _quotationDetail.value.copy(
                        savingAction = false,
                        error = problemMessage(error),
                    )
                }
        }
    }

    private fun quotationAction(
        quotationId: String,
        successMessage: String,
        action: suspend () -> QuotationOut,
    ) {
        if (_quotationDetail.value.savingAction) return
        viewModelScope.launch {
            _quotationDetail.value = _quotationDetail.value.copy(
                savingAction = true,
                error = null,
                message = null,
            )
            runCatching { action() }
                .onSuccess { quote ->
                    _quotationDetail.value = _quotationDetail.value.copy(
                        savingAction = false,
                        quotation = quote,
                        message = successMessage,
                    )
                    loadQuotation(quotationId)
                }
                .onFailure { error ->
                    _quotationDetail.value = _quotationDetail.value.copy(
                        savingAction = false,
                        error = problemMessage(error),
                    )
                }
        }
    }

    fun consumeAmended() {
        _quotationDetail.value = _quotationDetail.value.copy(amended = null)
    }

    fun searchMaterials(query: String) {
        viewModelScope.launch {
            _materialSearch.value = MaterialSearchUiState(loading = true, query = query)
            runCatching { repository.materials(query) }
                .onSuccess { items ->
                    _materialSearch.value = MaterialSearchUiState(query = query, items = items)
                }
                .onFailure { error ->
                    _materialSearch.value = MaterialSearchUiState(
                        query = query,
                        error = error.userMessage(),
                    )
                }
        }
    }

    /** T13/AND-03: search the Service Master for the quotation service picker. */
    fun searchServices(query: String) {
        viewModelScope.launch {
            _serviceSearch.value = ServiceSearchUiState(loading = true, query = query)
            runCatching { repository.services(query) }
                .onSuccess { items ->
                    _serviceSearch.value = ServiceSearchUiState(query = query, items = items)
                }
                .onFailure { error ->
                    _serviceSearch.value = ServiceSearchUiState(
                        query = query,
                        error = error.userMessage(),
                    )
                }
        }
    }

    /** Reset/prepare the form state only when navigating to a different route. */
    fun beginQuotationForm(key: String, forceReset: Boolean = false) {
        if (quotationFormKey == key && !forceReset) return
        quotationFormKey = key
        quotationFormLoaded = false
        quotationSubmissionKey = null
        _quotationForm.value = QuotationForm()
        _quotationSave.value = QuotationSaveUiState()
    }

    /** Edit mode: seed the form once from the loaded draft (R6 prefill). */
    fun seedQuotationForm(quotationId: String, seed: QuotationForm) {
        if (quotationFormKey == "edit:$quotationId" && !quotationFormLoaded) {
            _quotationForm.value = seed
            quotationFormLoaded = true
        }
    }

    fun updateQuotationForm(transform: (QuotationForm) -> QuotationForm) {
        _quotationForm.value = transform(_quotationForm.value)
    }

    /**
     * CQW/Step 5 submit flow: upload pending files sequentially (each keeps
     * its pick-time idempotency key and returned attachment id across
     * retries), then create/update the quotation with one stable submission
     * key. Any failure aborts the quotation write and keeps the pending set.
     */
    fun submitQuotation(ticketId: String?, quotationId: String?) {
        if (_quotationSave.value.saving) return
        val form = _quotationForm.value
        val messages = form.validationMessages()
        if (messages.isNotEmpty()) {
            _quotationSave.value = QuotationSaveUiState(error = messages.joinToString("\n"))
            return
        }
        val resolvedTicketId = ticketId ?: _quotationDetail.value.quotation?.ticketId
        val filesToUpload = form.pendingFiles.filter { it.uploadedAttachmentId == null }
        if (filesToUpload.isNotEmpty() && resolvedTicketId == null) {
            _quotationSave.value = QuotationSaveUiState(
                error = "Could not find the visit for these files. Reopen the quotation and try again.",
            )
            return
        }
        val submissionKey = quotationSubmissionKey ?: UUID.randomUUID().toString().also {
            quotationSubmissionKey = it
        }
        viewModelScope.launch {
            var current = _quotationForm.value
            val total = filesToUpload.size
            filesToUpload.forEachIndexed { index, file ->
                current = current.copy(
                    pendingFiles = current.pendingFiles.map {
                        if (it.localId == file.localId) {
                            it.copy(state = PendingFileState.UPLOADING)
                        } else {
                            it
                        }
                    },
                )
                _quotationForm.value = current
                _quotationSave.value = QuotationSaveUiState(
                    saving = true,
                    progress = QuotationSaveProgress(
                        uploadingIndex = index + 1,
                        uploadingTotal = total,
                        saving = true,
                    ),
                )
                val upload = runCatching {
                    repository.uploadTicketAttachment(
                        ticketId = requireNotNull(resolvedTicketId),
                        imagePath = file.path,
                        kind = KIND_QUOTATION_NOTE,
                        idempotencyKey = file.idempotencyKey,
                        mimeType = file.mime,
                        uploadName = file.displayName,
                    )
                }
                val uploaded = upload.getOrNull()
                if (uploaded == null) {
                    current = current.copy(
                        pendingFiles = current.pendingFiles.map {
                            if (it.localId == file.localId) {
                                it.copy(state = PendingFileState.UPLOAD_FAILED)
                            } else {
                                it
                            }
                        },
                    )
                    _quotationForm.value = current
                    _quotationSave.value = QuotationSaveUiState(
                        error = "Could not upload “${file.displayName}”. Check your connection " +
                            "and try again. Your note and files are still here.",
                        failedFileLocalId = file.localId,
                    )
                    return@launch
                }
                current = current.copy(
                    pendingFiles = current.pendingFiles.map {
                        if (it.localId == file.localId) {
                            it.copy(
                                state = PendingFileState.READY,
                                uploadedAttachmentId = uploaded.id,
                            )
                        } else {
                            it
                        }
                    },
                )
                _quotationForm.value = current
            }
            _quotationSave.value = QuotationSaveUiState(
                saving = true,
                progress = QuotationSaveProgress(saving = true),
            )
            val finalForm = _quotationForm.value
            runCatching {
                if (quotationId != null) {
                    val request = requireNotNull(finalForm.toUpdateRequest()) {
                        "Add at least one part or service before saving."
                    }
                    repository.updateQuotation(
                        quotationId = quotationId,
                        body = request,
                        idempotencyKey = submissionKey,
                    )
                } else {
                    val request = requireNotNull(finalForm.toCreateRequest(requireNotNull(resolvedTicketId))) {
                        "Add at least one part or service before saving."
                    }
                    repository.createQuotation(
                        body = request,
                        idempotencyKey = submissionKey,
                    )
                }
            }.onSuccess { saved ->
                finalForm.pendingFiles.forEach { pending ->
                    runCatching { File(pending.path).delete() }
                }
                quotationFormKey = null
                quotationFormLoaded = false
                quotationSubmissionKey = null
                _quotationForm.value = QuotationForm()
                _quotationSave.value = QuotationSaveUiState(saved = saved)
            }.onFailure { error ->
                _quotationSave.value = QuotationSaveUiState(
                    error = problemMessage(error),
                    // Keep the already-uploaded ids and the stable submission
                    // key so a retry cannot double-upload or double-create.
                )
            }
        }
    }

    fun consumeQuotationSaved() {
        _quotationSave.value = QuotationSaveUiState()
    }

    fun clearSearchResults() {
        _materialSearch.value = MaterialSearchUiState()
        _serviceSearch.value = ServiceSearchUiState()
    }

    fun clearMaterialSearch() {
        if (_materialSearch.value.query.isNotEmpty() || _materialSearch.value.items.isNotEmpty()) {
            _materialSearch.value = MaterialSearchUiState()
        }
    }

    fun clearServiceSearch() {
        if (_serviceSearch.value.query.isNotEmpty() || _serviceSearch.value.items.isNotEmpty()) {
            _serviceSearch.value = ServiceSearchUiState()
        }
    }

    fun createPurchaseOrder(request: PurchaseOrderCreateRequest) {
        if (_purchaseOrderSave.value.saving) return
        viewModelScope.launch {
            _purchaseOrderSave.value = PurchaseOrderSaveUiState(saving = true)
            runCatching { repository.createPurchaseOrder(request) }
                .onSuccess { saved ->
                    _purchaseOrderSave.value = PurchaseOrderSaveUiState(saved = saved)
                }
                .onFailure { error ->
                    _purchaseOrderSave.value =
                        PurchaseOrderSaveUiState(error = problemMessage(error))
                }
        }
    }

    fun consumePurchaseOrderSaved() {
        _purchaseOrderSave.value = PurchaseOrderSaveUiState()
    }

    fun loadPurchaseOrder(poId: String) {
        viewModelScope.launch {
            _purchaseOrderDetail.value = PurchaseOrderDetailUiState(loading = true)
            runCatching { repository.purchaseOrder(poId) }
                .onSuccess { po ->
                    _purchaseOrderDetail.value = PurchaseOrderDetailUiState(purchaseOrder = po)
                }
                .onFailure { error ->
                    _purchaseOrderDetail.value =
                        PurchaseOrderDetailUiState(error = problemMessage(error))
                }
        }
    }

    /**
     * Backend problem detail (e.g. GSTIN_INVALID, HSN_REQUIRED,
     * PO_MISMATCH) beats the generic status text — field engineers need
     * the actual reason a commercial action was refused.
     */
    private fun problemMessage(error: Throwable): String {
        if (error is HttpException) {
            val raw = runCatching {
                error.response()?.errorBody()?.string()
            }.getOrNull()
            val problem = raw?.let {
                runCatching { json.decodeFromString<ProblemBody>(it) }.getOrNull()
            }
            val fieldMessages = problem?.fields
                ?.mapNotNull { field -> field["message"]?.takeIf { it.isNotBlank() } }
                ?.distinct()
                .orEmpty()
            val detail = problem?.detail?.takeIf { it.isNotBlank() }
            if (detail != null || fieldMessages.isNotEmpty()) {
                return detail?.let { base ->
                    if (fieldMessages.isEmpty()) base else "$base ${fieldMessages.joinToString(" ")}"
                } ?: fieldMessages.joinToString(" ")
            }
        }
        return error.userMessage()
    }

    fun clear() {
        _ticketQuotations.value = TicketQuotationsUiState()
        _quotationDetail.value = QuotationDetailUiState()
        _quotationSave.value = QuotationSaveUiState()
        _quotationForm.value = QuotationForm()
        quotationFormKey = null
        quotationFormLoaded = false
        quotationSubmissionKey = null
        _materialSearch.value = MaterialSearchUiState()
        _serviceSearch.value = ServiceSearchUiState()
        _purchaseOrderDetail.value = PurchaseOrderDetailUiState()
        _purchaseOrderSave.value = PurchaseOrderSaveUiState()
    }
}
