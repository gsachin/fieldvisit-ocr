package com.anitamedical.fieldvisit.ui.review

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.Contact
import com.anitamedical.fieldvisit.data.Office
import com.anitamedical.fieldvisit.sync.SyncScheduler
import com.anitamedical.fieldvisit.util.userMessage
import java.util.UUID
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class VisitForm(
    val company: String = "",
    val contacts: List<Contact> = emptyList(),
    val offices: List<Office> = emptyList(),
    val city: String = "",
    val state: String = "",
    val country: String = "",
    val locality: String = "",
    val verification: List<String> = emptyList(),
    val autoFixes: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
    val imagePath: String? = null,
    val ocrText: String = "",
    val ocrConfidence: Float? = null,
    val modelName: String? = null,
    val promptVersion: String? = null,
    val mobileLat: Double? = null,
    val mobileLon: Double? = null,
    val mobileAccuracy: Float? = null,
    val addressLat: Double? = null,
    val addressLon: Double? = null,
    val matchedAddress: String? = null,
)

data class LocationUiState(
    val loading: Boolean = false,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val accuracy: Float? = null,
    val label: String? = null,
    val error: String? = null,
)

data class AddressLookupState(
    val loading: Boolean = false,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val label: String? = null,
    val error: String? = null,
)

data class SaveUiState(
    val saving: Boolean = false,
    val savedId: String? = null,
    val error: String? = null,
)

class ReviewViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as AnitaApp).container

    private val _location = MutableStateFlow(LocationUiState())
    val location = _location.asStateFlow()

    private val _addressLookup = MutableStateFlow(AddressLookupState())
    val addressLookup = _addressLookup.asStateFlow()

    private val _saveState = MutableStateFlow(SaveUiState())
    val saveState = _saveState.asStateFlow()

    fun captureLocation() {
        if (_location.value.loading) return
        viewModelScope.launch {
            _location.value = LocationUiState(loading = true)
            val location = container.locationService.currentLocation()
            if (location == null) {
                _location.value = LocationUiState(
                    error = "Could not get a location fix. Move near a window and try again.",
                )
                return@launch
            }
            val label = container.locationService.describe(
                location.latitude,
                location.longitude,
            )
            _location.value = LocationUiState(
                latitude = location.latitude,
                longitude = location.longitude,
                accuracy = location.accuracy,
                label = label,
            )
        }
    }

    fun geocodeAddress(address: String) {
        if (address.isBlank() || _addressLookup.value.loading) return
        viewModelScope.launch {
            _addressLookup.value = AddressLookupState(loading = true)
            val place = container.locationService.geocode(address)
            _addressLookup.value = if (place == null) {
                AddressLookupState(error = "Address not found. Add a landmark or pincode and try again.")
            } else {
                AddressLookupState(
                    latitude = place.latitude,
                    longitude = place.longitude,
                    label = place.label,
                )
            }
        }
    }

    fun save(form: VisitForm) {
        if (_saveState.value.saving) return
        viewModelScope.launch {
            _saveState.value = SaveUiState(saving = true)
            runCatching {
                val entity = form.toEntity(UUID.randomUUID().toString())
                container.visitRepository.save(entity)
                SyncScheduler.enqueue(getApplication())
                entity.id
            }.onSuccess { id ->
                _saveState.value = SaveUiState(savedId = id)
            }.onFailure { error ->
                _saveState.value = SaveUiState(error = error.userMessage())
            }
        }
    }

    fun resetSaveState() {
        _saveState.value = SaveUiState()
    }
}
