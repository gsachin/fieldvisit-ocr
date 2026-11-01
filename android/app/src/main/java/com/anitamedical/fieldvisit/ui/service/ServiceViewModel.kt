package com.anitamedical.fieldvisit.ui.service

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.CentreOut
import com.anitamedical.fieldvisit.data.EquipmentModelOut
import com.anitamedical.fieldvisit.data.EquipmentOut
import com.anitamedical.fieldvisit.data.LocationInput
import com.anitamedical.fieldvisit.data.MaterialTxnOut
import com.anitamedical.fieldvisit.data.ServiceTypeOut
import com.anitamedical.fieldvisit.data.TicketCreate
import com.anitamedical.fieldvisit.data.TicketOut
import com.anitamedical.fieldvisit.ui.centre.LocationUiState
import com.anitamedical.fieldvisit.ui.equipment.EquipmentForm
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

private val APPROVER_ROLES = setOf(
    "reporting_manager",
    "master_data_admin",
    "system_admin",
)

fun rolesIncludeApprover(roles: String): Boolean =
    roles.split(",").map { it.trim() }.any { it in APPROVER_ROLES }

data class CentreSearchUiState(
    val loading: Boolean = false,
    val query: String = "",
    val items: List<CentreOut> = emptyList(),
    val error: String? = null,
)

data class CentreDetailUiState(
    val loading: Boolean = false,
    val centre: CentreOut? = null,
    val equipment: List<EquipmentOut> = emptyList(),
    val error: String? = null,
)

data class ModelSearchUiState(
    val loading: Boolean = false,
    val items: List<EquipmentModelOut> = emptyList(),
    val error: String? = null,
)

data class ServiceTypesUiState(
    val loading: Boolean = false,
    val items: List<ServiceTypeOut> = emptyList(),
    val error: String? = null,
)

data class EquipmentSaveUiState(
    val saving: Boolean = false,
    val saved: EquipmentOut? = null,
    val error: String? = null,
)

data class TicketCreateUiState(
    val saving: Boolean = false,
    val created: TicketOut? = null,
    val error: String? = null,
)

data class TicketsUiState(
    val loading: Boolean = true,
    val items: List<TicketOut> = emptyList(),
    val error: String? = null,
)

data class TicketDetailUiState(
    val loading: Boolean = false,
    val ticket: TicketOut? = null,
    val saving: Boolean = false,
    val error: String? = null,
)

data class TicketMaterialsUiState(
    val loading: Boolean = true,
    val items: List<MaterialTxnOut> = emptyList(),
    val error: String? = null,
)

data class FeedbackUiState(
    val saving: Boolean = false,
    val submitted: Boolean = false,
    val error: String? = null,
)

class ServiceViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container
    private val repository = container.fieldRepository

    private val _centres = MutableStateFlow(CentreSearchUiState())
    val centres = _centres.asStateFlow()

    private val _centreDetail = MutableStateFlow(CentreDetailUiState())
    val centreDetail = _centreDetail.asStateFlow()

    private val _models = MutableStateFlow(ModelSearchUiState())
    val models = _models.asStateFlow()

    private val _serviceTypes = MutableStateFlow(ServiceTypesUiState())
    val serviceTypes = _serviceTypes.asStateFlow()

    private val _equipmentSave = MutableStateFlow(EquipmentSaveUiState())
    val equipmentSave = _equipmentSave.asStateFlow()

    private val _ticketCreate = MutableStateFlow(TicketCreateUiState())
    val ticketCreate = _ticketCreate.asStateFlow()

    private val _tickets = MutableStateFlow(TicketsUiState())
    val tickets = _tickets.asStateFlow()

    private val _ticketDetail = MutableStateFlow(TicketDetailUiState())
    val ticketDetail = _ticketDetail.asStateFlow()

    private val _ticketMaterials = MutableStateFlow(TicketMaterialsUiState())
    val ticketMaterials = _ticketMaterials.asStateFlow()

    private val _feedback = MutableStateFlow(FeedbackUiState())
    val feedback = _feedback.asStateFlow()

    private val _location = MutableStateFlow(LocationUiState())
    val location = _location.asStateFlow()

    fun searchCentres(query: String) {
        viewModelScope.launch {
            _centres.value = CentreSearchUiState(loading = true, query = query)
            runCatching { repository.searchCentres(query) }
                .onSuccess { items ->
                    _centres.value = CentreSearchUiState(query = query, items = items)
                }
                .onFailure { error ->
                    _centres.value = CentreSearchUiState(
                        query = query,
                        error = error.userMessage(),
                    )
                }
        }
    }

    fun loadCentre(centreId: String) {
        viewModelScope.launch {
            _centreDetail.value = CentreDetailUiState(loading = true)
            val centre = runCatching { repository.centre(centreId) }
            val equipment = runCatching { repository.equipment(centreId) }
            val centreError = centre.exceptionOrNull()?.userMessage()
            val equipmentError = equipment.exceptionOrNull()?.userMessage()
            _centreDetail.value = CentreDetailUiState(
                centre = centre.getOrNull() ?: _centreDetail.value.centre,
                equipment = equipment.getOrNull() ?: _centreDetail.value.equipment,
                error = centreError ?: equipmentError,
            )
        }
    }

    fun loadServiceTypes() {
        viewModelScope.launch {
            _serviceTypes.value = ServiceTypesUiState(loading = true)
            runCatching { repository.serviceTypes() }
                .onSuccess { _serviceTypes.value = ServiceTypesUiState(items = it) }
                .onFailure {
                    _serviceTypes.value = ServiceTypesUiState(error = it.userMessage())
                }
        }
    }

    fun searchModels(query: String) {
        if (query.isBlank()) {
            _models.value = ModelSearchUiState()
            return
        }
        viewModelScope.launch {
            _models.value = ModelSearchUiState(loading = true)
            runCatching { repository.searchModels(query) }
                .onSuccess { _models.value = ModelSearchUiState(items = it) }
                .onFailure { _models.value = ModelSearchUiState(error = it.userMessage()) }
        }
    }

    fun clearModelSearch() {
        _models.value = ModelSearchUiState()
    }

    fun saveEquipment(centreId: String, form: EquipmentForm) {
        if (_equipmentSave.value.saving) return
        val missing = form.missingFields()
        if (missing.isNotEmpty()) {
            _equipmentSave.value = EquipmentSaveUiState(
                error = "Enter ${missing.joinToString(", ")} before saving.",
            )
            return
        }
        viewModelScope.launch {
            _equipmentSave.value = EquipmentSaveUiState(saving = true)
            runCatching { repository.createEquipment(form.toRequest(centreId)) }
                .onSuccess { _equipmentSave.value = EquipmentSaveUiState(saved = it) }
                .onFailure {
                    _equipmentSave.value = EquipmentSaveUiState(error = it.userMessage())
                }
        }
    }

    fun consumeSavedEquipment() {
        _equipmentSave.value = EquipmentSaveUiState()
    }

    fun clearEquipmentError() {
        _equipmentSave.value = EquipmentSaveUiState()
    }

    fun createTicket(
        centreId: String,
        equipmentId: String?,
        serviceTypeId: String,
        summary: String,
    ) {
        if (_ticketCreate.value.saving) return
        if (serviceTypeId.isBlank()) {
            _ticketCreate.value = TicketCreateUiState(
                error = "Choose the service purpose.",
            )
            return
        }
        viewModelScope.launch {
            _ticketCreate.value = TicketCreateUiState(saving = true)
            val fix = _location.value
            val location = if (fix.latitude != null && fix.longitude != null) {
                LocationInput(
                    latitude = fix.latitude,
                    longitude = fix.longitude,
                    accuracy = fix.accuracy,
                )
            } else {
                null
            }
            val phone = container.settingsRepository.settings.first().phone
                .takeIf { it.isNotBlank() }
            runCatching {
                repository.createTicket(
                    TicketCreate(
                        centreId = centreId,
                        equipmentId = equipmentId,
                        serviceTypeId = serviceTypeId,
                        summary = summary.trim().ifBlank { null },
                        visitorPhone = phone,
                        location = location,
                    ),
                )
            }.onSuccess {
                _ticketCreate.value = TicketCreateUiState(created = it)
            }.onFailure {
                _ticketCreate.value = TicketCreateUiState(error = it.userMessage())
            }
        }
    }

    fun consumeCreatedTicket() {
        _ticketCreate.value = TicketCreateUiState()
    }

    fun clearTicketCreateError() {
        _ticketCreate.value = TicketCreateUiState()
    }

    fun loadTickets() {
        viewModelScope.launch {
            _tickets.value = _tickets.value.copy(loading = true, error = null)
            runCatching { repository.tickets() }
                .onSuccess { _tickets.value = TicketsUiState(items = it) }
                .onFailure { _tickets.value = TicketsUiState(error = it.userMessage()) }
        }
    }

    fun loadTicket(ticketId: String) {
        viewModelScope.launch {
            _ticketDetail.value = TicketDetailUiState(loading = true)
            _ticketMaterials.value = TicketMaterialsUiState(loading = true)
            val ticket = runCatching { repository.ticket(ticketId) }
            val materials = runCatching { repository.ticketMaterials(ticketId) }
            _ticketDetail.value = ticket.fold(
                onSuccess = { TicketDetailUiState(ticket = it) },
                onFailure = { TicketDetailUiState(error = it.userMessage()) },
            )
            _ticketMaterials.value = materials.fold(
                onSuccess = { TicketMaterialsUiState(loading = false, items = it) },
                onFailure = {
                    TicketMaterialsUiState(loading = false, error = it.userMessage())
                },
            )
        }
    }

    fun decideTicket(ticketId: String, decision: String, comment: String) {
        if (_ticketDetail.value.saving) return
        viewModelScope.launch {
            _ticketDetail.value = _ticketDetail.value.copy(saving = true, error = null)
            runCatching {
                repository.decideTicket(
                    ticketId = ticketId,
                    decision = decision,
                    comment = comment.trim().ifBlank { null },
                )
            }.onSuccess { ticket ->
                _ticketDetail.value = TicketDetailUiState(ticket = ticket)
            }.onFailure { error ->
                _ticketDetail.value = _ticketDetail.value.copy(
                    saving = false,
                    error = error.userMessage(),
                )
            }
        }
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
            _location.value = LocationUiState(
                latitude = fix.latitude,
                longitude = fix.longitude,
                accuracy = fix.accuracy,
                label = container.locationService.describe(fix.latitude, fix.longitude),
            )
        }
    }

    fun startTicket(ticketId: String) {
        if (_ticketDetail.value.saving) return
        viewModelScope.launch {
            _ticketDetail.value = _ticketDetail.value.copy(saving = true, error = null)
            runCatching { repository.updateTicketStatus(ticketId, "in_progress") }
                .onSuccess { ticket ->
                    _ticketDetail.value = TicketDetailUiState(ticket = ticket)
                    val materials = runCatching { repository.ticketMaterials(ticketId) }
                    _ticketMaterials.value = TicketMaterialsUiState(
                        loading = false,
                        items = materials.getOrDefault(emptyList()),
                    )
                }
                .onFailure { error ->
                    _ticketDetail.value = _ticketDetail.value.copy(
                        saving = false,
                        error = error.userMessage(),
                    )
                }
        }
    }

    fun submitFeedback(ticketId: String, rating: Int, text: String) {
        if (_feedback.value.saving) return
        if (rating !in 1..5) {
            _feedback.value = FeedbackUiState(error = "Choose a rating from 1 to 5.")
            return
        }
        viewModelScope.launch {
            _feedback.value = FeedbackUiState(saving = true)
            runCatching {
                repository.submitFeedback(
                    ticketId = ticketId,
                    rating = rating,
                    text = text.trim().ifBlank { null },
                )
            }.onSuccess { ticket ->
                _ticketDetail.value = TicketDetailUiState(ticket = ticket)
                _feedback.value = FeedbackUiState(submitted = true)
            }.onFailure {
                _feedback.value = FeedbackUiState(error = it.userMessage())
            }
        }
    }

    fun clearFeedback() {
        _feedback.value = FeedbackUiState()
    }
}
