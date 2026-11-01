package com.anitamedical.fieldvisit.ui.edit

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.decodeContacts
import com.anitamedical.fieldvisit.data.decodeList
import com.anitamedical.fieldvisit.data.decodeOffices
import com.anitamedical.fieldvisit.db.VisitEntity
import com.anitamedical.fieldvisit.sync.SyncScheduler
import com.anitamedical.fieldvisit.ui.review.ContactForm
import com.anitamedical.fieldvisit.ui.review.OfficeForm
import com.anitamedical.fieldvisit.ui.review.VisitForm
import com.anitamedical.fieldvisit.ui.review.toEntity
import com.anitamedical.fieldvisit.ui.review.toForm
import com.anitamedical.fieldvisit.util.userMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class EditVisitForm(
    val company: String = "",
    val contacts: List<ContactForm> = emptyList(),
    val offices: List<OfficeForm> = emptyList(),
    val city: String = "",
    val state: String = "",
    val country: String = "",
    val locality: String = "",
    val verification: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
)

data class EditVisitUiState(
    val loading: Boolean = true,
    val visit: VisitEntity? = null,
    val form: EditVisitForm? = null,
    val error: String? = null,
    val saving: Boolean = false,
    val saveError: String? = null,
    val saved: Boolean = false,
)

class EditVisitViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container

    private val _state = MutableStateFlow(EditVisitUiState())
    val state = _state.asStateFlow()

    fun load(visitId: String) {
        if (_state.value.visit?.id == visitId) return
        viewModelScope.launch {
            _state.value = EditVisitUiState(loading = true)
            val visit = container.visitRepository.get(visitId)
            _state.value = if (visit == null) {
                EditVisitUiState(loading = false, error = "This visit could not be found.")
            } else {
                EditVisitUiState(
                    loading = false,
                    visit = visit,
                    form = visit.toEditForm(),
                )
            }
        }
    }

    fun save(form: EditVisitForm) {
        val visit = _state.value.visit ?: return
        if (_state.value.saving) return
        viewModelScope.launch {
            _state.value = _state.value.copy(saving = true, saveError = null)
            runCatching {
                val payload = VisitForm(
                    company = form.company,
                    contacts = form.contacts.map { it.toContact() },
                    offices = form.offices.map { it.toOffice() },
                    city = form.city,
                    state = form.state,
                    country = form.country,
                    locality = form.locality,
                    warnings = emptyList(),
                    verification = form.verification,
                    autoFixes = emptyList(),
                    imagePath = visit.imagePath,
                    ocrText = visit.rawOcr.orEmpty(),
                    ocrConfidence = visit.ocrConfidence,
                    modelName = visit.modelName,
                    promptVersion = visit.promptVersion,
                    mobileLat = visit.mobileLat,
                    mobileLon = visit.mobileLon,
                    mobileAccuracy = visit.mobileAccuracy,
                    addressLat = visit.addressLat,
                    addressLon = visit.addressLon,
                    matchedAddress = visit.matchedAddress,
                )
                container.visitRepository.save(
                    payload.toEntity(visit.id, existing = visit),
                )
                SyncScheduler.enqueue(getApplication(), replace = true)
            }.onSuccess {
                _state.value = _state.value.copy(saving = false, saved = true)
            }.onFailure { error ->
                _state.value = _state.value.copy(
                    saving = false,
                    saveError = error.userMessage(),
                )
            }
        }
    }

    fun consumeSaved() {
        _state.value = _state.value.copy(saved = false)
    }
}

private fun VisitEntity.toEditForm(): EditVisitForm {
    val contacts = decodeContacts(contactsJson)
        .map { it.toForm() }
        .ifEmpty { fallbackContactForms() }
    val offices = decodeOffices(officesJson).map { it.toForm() }
    return EditVisitForm(
        company = company.orEmpty(),
        contacts = contacts,
        offices = offices,
        city = city.orEmpty(),
        state = state.orEmpty(),
        country = country.orEmpty(),
        locality = locality.orEmpty(),
        verification = decodeList(verificationJson),
        warnings = decodeList(warningsJson),
    )
}

private fun VisitEntity.fallbackContactForms(): List<ContactForm> {
    val mobiles = decodeList(mobileNumbersJson)
    val phones = decodeList(phoneNumbersJson)
        .filterNot { it in mobiles }
        .ifEmpty { listOfNotNull(phoneNumber).filterNot { it in mobiles } }
    val emails = decodeList(emailsJson).ifEmpty { listOfNotNull(email) }
    val fax = decodeList(faxNumbersJson)
    val websites = decodeList(websitesJson)
    val addresses = decodeList(addressesJson).ifEmpty { listOfNotNull(address) }
    val services = decodeList(supportedServicesJson)

    val hasAnyValue = !name.isNullOrBlank() ||
        !designation.isNullOrBlank() ||
        phones.isNotEmpty() ||
        mobiles.isNotEmpty() ||
        emails.isNotEmpty() ||
        fax.isNotEmpty() ||
        websites.isNotEmpty() ||
        addresses.isNotEmpty() ||
        services.isNotEmpty()
    if (!hasAnyValue) return emptyList()

    return listOf(
        ContactForm(
            name = name.orEmpty(),
            designation = designation.orEmpty(),
            phones = phones.ifEmpty { listOf("") },
            mobiles = mobiles.ifEmpty { listOf("") },
            emails = emails.ifEmpty { listOf("") },
            fax = fax.ifEmpty { listOf("") },
            websites = websites.ifEmpty { listOf("") },
            addresses = addresses.ifEmpty { listOf("") },
            supportedServices = services.ifEmpty { listOf("") },
        ),
    )
}
