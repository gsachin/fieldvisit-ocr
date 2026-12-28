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
import com.anitamedical.fieldvisit.data.QuotationUpdateRequest
import com.anitamedical.fieldvisit.data.ServiceCatalogue
import com.anitamedical.fieldvisit.util.userMessage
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
    val approved: PurchaseOrderOut? = null,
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

    fun issueQuotation(quotationId: String) = quotationAction(quotationId, "Issued.") {
        repository.issueQuotation(quotationId)
    }

    fun acceptQuotation(quotationId: String) = quotationAction(quotationId, "Acceptance recorded.") {
        repository.acceptQuotation(quotationId)
    }

    fun rejectQuotation(quotationId: String, reason: String) =
        quotationAction(quotationId, "Quotation rejected.") {
            repository.rejectQuotation(quotationId, reason)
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

    fun createQuotation(ticketId: String, form: QuotationForm) {
        if (_quotationSave.value.saving) return
        val missing = form.missingFields()
        if (missing.isNotEmpty()) {
            _quotationSave.value = QuotationSaveUiState(
                error = "Enter ${missing.joinToString(", ")} before saving.",
            )
            return
        }
        val request = requireNotNull(form.toCreateRequest(ticketId))
        viewModelScope.launch {
            _quotationSave.value = QuotationSaveUiState(saving = true)
            runCatching { repository.createQuotation(request) }
                .onSuccess { saved ->
                    _quotationSave.value = QuotationSaveUiState(saved = saved)
                }
                .onFailure { error ->
                    _quotationSave.value =
                        QuotationSaveUiState(error = problemMessage(error))
                }
        }
    }

    fun updateQuotation(quotationId: String, request: QuotationUpdateRequest) {
        if (_quotationSave.value.saving) return
        viewModelScope.launch {
            _quotationSave.value = QuotationSaveUiState(saving = true)
            runCatching { repository.updateQuotation(quotationId, request) }
                .onSuccess { saved ->
                    _quotationSave.value = QuotationSaveUiState(saved = saved)
                }
                .onFailure { error ->
                    _quotationSave.value =
                        QuotationSaveUiState(error = problemMessage(error))
                }
        }
    }

    fun consumeQuotationSaved() {
        _quotationSave.value = QuotationSaveUiState()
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

    fun approvePurchaseOrder(poId: String, exceptionReason: String?) {
        if (_purchaseOrderDetail.value.saving) return
        viewModelScope.launch {
            _purchaseOrderDetail.value = _purchaseOrderDetail.value.copy(
                saving = true,
                error = null,
            )
            runCatching { repository.approvePurchaseOrder(poId, exceptionReason) }
                .onSuccess { po ->
                    _purchaseOrderDetail.value = _purchaseOrderDetail.value.copy(
                        saving = false,
                        purchaseOrder = po,
                        approved = po,
                    )
                }
                .onFailure { error ->
                    _purchaseOrderDetail.value = _purchaseOrderDetail.value.copy(
                        saving = false,
                        error = problemMessage(error),
                    )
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
        _materialSearch.value = MaterialSearchUiState()
        _serviceSearch.value = ServiceSearchUiState()
        _purchaseOrderDetail.value = PurchaseOrderDetailUiState()
        _purchaseOrderSave.value = PurchaseOrderSaveUiState()
    }
}
