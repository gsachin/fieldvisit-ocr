package com.anitamedical.fieldvisit.ui.review

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.anitamedical.fieldvisit.BuildConfig
import com.anitamedical.fieldvisit.data.CustomerData
import com.anitamedical.fieldvisit.ui.capture.VisitDraftViewModel
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.StepIndicator
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.rememberCameraPositionState
import com.google.maps.android.compose.rememberUpdatedMarkerState

@Composable
fun ReviewScreen(
    draftViewModel: VisitDraftViewModel,
    onBack: () -> Unit,
    onSaved: () -> Unit,
    onOpenSettings: () -> Unit,
    reviewViewModel: ReviewViewModel = viewModel(),
) {
    val context = LocalContext.current
    val draft by draftViewModel.draft.collectAsStateWithLifecycle()
    val draftUiState by draftViewModel.uiState.collectAsStateWithLifecycle()
    val location by reviewViewModel.location.collectAsStateWithLifecycle()
    val addressLookup by reviewViewModel.addressLookup.collectAsStateWithLifecycle()
    val saveState by reviewViewModel.saveState.collectAsStateWithLifecycle()

    var company by rememberSaveable { mutableStateOf(draft.customer.company.orEmpty()) }
    var city by rememberSaveable { mutableStateOf(draft.customer.city.orEmpty()) }
    var state by rememberSaveable { mutableStateOf(draft.customer.state.orEmpty()) }
    var country by rememberSaveable { mutableStateOf(draft.customer.country.orEmpty()) }
    var locality by rememberSaveable { mutableStateOf(draft.customer.locality.orEmpty()) }
    var contacts by rememberSaveable(stateSaver = ContactFormListSaver) {
        mutableStateOf(initialContacts(draft.customer))
    }
    var offices by rememberSaveable(stateSaver = OfficeFormListSaver) {
        mutableStateOf(initialOffices(draft.customer))
    }

    LaunchedEffect(draft.customer) {
        fun keep(current: String, incoming: String?): String =
            if (current.isBlank() && !incoming.isNullOrBlank()) incoming else current
        company = keep(company, draft.customer.company)
        city = keep(city, draft.customer.city)
        state = keep(state, draft.customer.state)
        country = keep(country, draft.customer.country)
        locality = keep(locality, draft.customer.locality)

        val incomingContacts = initialContacts(draft.customer)
        if (contacts.all { it.isBlank() } && incomingContacts.any { !it.isBlank() }) {
            contacts = incomingContacts
        }
        val incomingOffices = initialOffices(draft.customer)
        if (offices.all { it.isBlank() } && incomingOffices.any { !it.isBlank() }) {
            offices = incomingOffices
        }
    }

    var locationDenied by rememberSaveable { mutableStateOf(false) }
    val snackbar = remember { SnackbarHostState() }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { result ->
        val granted = result.values.any { it }
        locationDenied = !granted
        if (granted) reviewViewModel.captureLocation()
    }

    val primaryAddress = offices.firstOrNull()
        ?.addresses
        ?.firstOrNull { it.isNotBlank() }
        ?: contacts.firstOrNull()?.addresses?.firstOrNull { it.isNotBlank() }
        ?: ""

    LaunchedEffect(saveState.savedId) {
        if (saveState.savedId != null) {
            reviewViewModel.resetSaveState()
            draftViewModel.clear()
            onSaved()
        }
    }
    LaunchedEffect(saveState.error) {
        saveState.error?.let { message ->
            snackbar.showSnackbar(message)
            reviewViewModel.resetSaveState()
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            AnitaTopBar(
                title = "Review details",
                subtitle = "Step 2 of 3 · Confirm before saving",
                onBack = onBack,
            )
        },
        bottomBar = {
            Surface(
                color = MaterialTheme.colorScheme.surface,
                shadowElevation = 12.dp,
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 12.dp),
                ) {
                    PrimaryButton(
                        text = "Save visit",
                        onClick = {
                            reviewViewModel.save(
                                VisitForm(
                                    company = company,
                                    contacts = contacts.map { it.toContact() },
                                    offices = offices.map { it.toOffice() },
                                    city = city,
                                    state = state,
                                    country = country,
                                    locality = locality,
                                    verification = draft.customer.verification,
                                    autoFixes = draft.customer.autoFixes,
                                    warnings = draft.warnings,
                                    imagePath = draft.imagePath,
                                    ocrText = draft.ocrText,
                                    ocrConfidence = draft.ocrConfidence,
                                    modelName = draft.modelName,
                                    promptVersion = draft.promptVersion,
                                    mobileLat = location.latitude,
                                    mobileLon = location.longitude,
                                    mobileAccuracy = location.accuracy,
                                    addressLat = addressLookup.latitude,
                                    addressLon = addressLookup.longitude,
                                    matchedAddress = addressLookup.label ?: location.label,
                                ),
                            )
                        },
                        loading = saveState.saving,
                    )
                    TextButton(
                        onClick = {
                            draftViewModel.clear()
                            onBack()
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Discard this draft")
                    }
                }
            }
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item { StepIndicator(currentStep = 2) }

            item {
                AnitaCard {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        val bitmap = remember(draft.imagePath) {
                            draft.imagePath?.let { BitmapFactory.decodeFile(it) }
                        }
                        if (bitmap != null) {
                            Image(
                                bitmap = bitmap.asImageBitmap(),
                                contentDescription = "Captured card",
                                modifier = Modifier
                                    .size(width = 92.dp, height = 66.dp)
                                    .clip(RoundedCornerShape(10.dp)),
                                contentScale = ContentScale.Crop,
                            )
                        } else {
                            Box(
                                modifier = Modifier
                                    .size(width = 92.dp, height = 66.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(MaterialTheme.colorScheme.surfaceVariant),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.LocationOn,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Card captured",
                                style = MaterialTheme.typography.titleSmall,
                            )
                            Spacer(Modifier.height(3.dp))
                            Text(
                                text = if (draft.ocrConfidence != null) {
                                    "OCR confidence ${(draft.ocrConfidence!! * 100).toInt()}%"
                                } else {
                                    "OCR complete"
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        StatusPill("Review", Tone.Warning)
                    }
                }
            }

            if (draft.warnings.isNotEmpty() || draft.extractionError != null) {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        draft.warnings.take(3).forEach { warning ->
                            WarningBanner(warning)
                        }
                        if (draft.extractionError != null) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = { draftViewModel.retryExtraction() },
                                    enabled = !draftUiState.processing,
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text(
                                        if (draftUiState.processing) {
                                            "Retrying…"
                                        } else {
                                            "Retry extraction"
                                        },
                                    )
                                }
                                TextButton(onClick = onOpenSettings) {
                                    Text("Settings")
                                }
                            }
                        }
                    }
                }
            }

            if (draft.customer.verification.isNotEmpty()) {
                item {
                    AnitaCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            SectionLabel("Verification")
                            StatusPill("On card", Tone.Success)
                        }
                        Spacer(Modifier.height(8.dp))
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            draft.customer.verification.forEach { note ->
                                Text(
                                    text = note,
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                            }
                        }
                    }
                }
            }

            if (draft.customer.autoFixes.isNotEmpty()) {
                item {
                    AnitaCard {
                        SectionLabel("Automatic clean-up")
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = "These were corrected automatically. Review them if a field looks wrong.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(8.dp))
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            draft.customer.autoFixes.forEach { fix ->
                                Text(
                                    text = "• $fix",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Company")
                    Spacer(Modifier.height(12.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        AnitaTextField(
                            value = company,
                            onValueChange = { company = it },
                            label = "Company",
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            AnitaTextField(
                                value = city,
                                onValueChange = { city = it },
                                label = "City",
                                modifier = Modifier.weight(1f),
                            )
                            AnitaTextField(
                                value = state,
                                onValueChange = { state = it },
                                label = "State",
                                modifier = Modifier.weight(1f),
                            )
                        }
                        AnitaTextField(
                            value = locality,
                            onValueChange = { locality = it },
                            label = "Locality / area",
                        )
                        AnitaTextField(
                            value = country,
                            onValueChange = { country = it },
                            label = "Country",
                        )
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SectionLabel("Contacts")
                    TextButton(onClick = { contacts = contacts + ContactForm() }) {
                        Text("Add contact")
                    }
                }
            }

            itemsIndexed(contacts, key = { index, _ -> "contact-$index" }) { index, contact ->
                ContactEditor(
                    index = index,
                    form = contact,
                    onChange = { updated -> contacts = contacts.replacing(index, updated) },
                    onRemove = {
                        contacts = contacts.without(index)
                    },
                )
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SectionLabel("Offices")
                    TextButton(onClick = { offices = offices + OfficeForm() }) {
                        Text("Add office")
                    }
                }
            }

            if (offices.isEmpty()) {
                item {
                    Text(
                        text = "Add an office to store a labeled address such as Head Office or Pune Office.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            itemsIndexed(offices, key = { index, _ -> "office-$index" }) { index, office ->
                OfficeEditor(
                    index = index,
                    form = office,
                    onChange = { updated -> offices = offices.replacing(index, updated) },
                    onRemove = { offices = offices.without(index) },
                )
            }

            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SecondaryButton(
                        text = if (addressLookup.loading) {
                            "Locating address…"
                        } else {
                            "Locate customer address"
                        },
                        onClick = { reviewViewModel.geocodeAddress(primaryAddress) },
                        enabled = primaryAddress.isNotBlank() && !addressLookup.loading,
                    )
                    when {
                        addressLookup.error != null -> Text(
                            text = addressLookup.error.orEmpty(),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error,
                        )
                        addressLookup.latitude != null -> Text(
                            text = "Address found: ${addressLookup.latitude}, ${addressLookup.longitude}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Employee location")
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Attach where the visit happened. Location is captured only when you tap the button, never in the background.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(12.dp))

                    when {
                        location.loading -> Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                            Text("Getting a location fix…", style = MaterialTheme.typography.bodyMedium)
                        }

                        location.latitude != null -> {
                            StatusPill("Location captured", Tone.Success)
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = "${location.latitude}, ${location.longitude}" +
                                    (location.accuracy?.let { " · ±${it.toInt()} m" } ?: ""),
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            location.label?.let { label ->
                                Spacer(Modifier.height(3.dp))
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Spacer(Modifier.height(10.dp))
                            MapPreview(
                                latitude = location.latitude!!,
                                longitude = location.longitude!!,
                            )
                        }

                        else -> {
                            SecondaryButton(
                                text = "Use my location",
                                onClick = {
                                    val fine = ContextCompat.checkSelfPermission(
                                        context,
                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                    ) == PackageManager.PERMISSION_GRANTED
                                    val coarse = ContextCompat.checkSelfPermission(
                                        context,
                                        Manifest.permission.ACCESS_COARSE_LOCATION,
                                    ) == PackageManager.PERMISSION_GRANTED
                                    if (fine || coarse) {
                                        reviewViewModel.captureLocation()
                                    } else {
                                        locationPermissionLauncher.launch(
                                            arrayOf(
                                                Manifest.permission.ACCESS_FINE_LOCATION,
                                                Manifest.permission.ACCESS_COARSE_LOCATION,
                                            ),
                                        )
                                    }
                                },
                            )
                            if (locationDenied) {
                                Spacer(Modifier.height(8.dp))
                                Text(
                                    text = "Location permission was denied. You can still save the visit without GPS.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }

                    location.error?.let { error ->
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = error,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                }
            }

            item {
                Text(
                    text = "Model ${draft.modelName ?: "—"} · Prompt ${draft.promptVersion ?: "—"}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun MapPreview(latitude: Double, longitude: Double) {
    val context = LocalContext.current
    val hasMapsKey = BuildConfig.MAPS_API_KEY.isNotBlank()

    if (hasMapsKey) {
        val position = LatLng(latitude, longitude)
        val camera = rememberCameraPositionState {
            this.position = CameraPosition.fromLatLngZoom(position, 15f)
        }
        val marker = rememberUpdatedMarkerState(position = position)
        GoogleMap(
            modifier = Modifier
                .fillMaxWidth()
                .height(180.dp)
                .clip(RoundedCornerShape(14.dp)),
            cameraPositionState = camera,
        ) {
            Marker(state = marker, title = "Visit location")
        }
    } else {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .height(140.dp),
            shape = RoundedCornerShape(14.dp),
            color = MaterialTheme.colorScheme.primaryContainer,
            contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Icon(
                    imageVector = Icons.Filled.LocationOn,
                    contentDescription = null,
                    modifier = Modifier.size(28.dp),
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "%.5f, %.5f".format(latitude, longitude),
                    style = MaterialTheme.typography.titleSmall,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Add MAPS_API_KEY to enable the embedded map.",
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
    }

    Spacer(Modifier.height(8.dp))
    OutlinedButton(
        onClick = {
            val uri = Uri.parse("geo:$latitude,$longitude?q=$latitude,$longitude")
            context.startActivity(Intent(Intent.ACTION_VIEW, uri))
        },
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
    ) {
        Text("Open in Google Maps")
    }
}

private fun initialContacts(customer: CustomerData): List<ContactForm> {
    val nested = customer.contacts.map { it.toForm() }
    if (nested.isNotEmpty()) return nested
    return listOf(
        ContactForm(
            name = customer.name.orEmpty(),
            designation = customer.designation.orEmpty(),
            phones = customer.phoneNumbers
                .ifEmpty { listOfNotNull(customer.phoneNumber) }
                .ifEmpty { listOf("") },
            emails = customer.emails
                .ifEmpty { listOfNotNull(customer.email) }
                .ifEmpty { listOf("") },
            websites = customer.websites.ifEmpty { listOf("") },
            addresses = customer.addresses
                .ifEmpty { listOfNotNull(customer.address) }
                .ifEmpty { listOf("") },
            supportedServices = customer.supportedServices.ifEmpty { listOf("") },
        ),
    )
}

private fun initialOffices(customer: CustomerData): List<OfficeForm> {
    val nested = customer.offices.map { it.toForm() }
    if (nested.isNotEmpty()) return nested
    val addresses = customer.addresses.ifEmpty { listOfNotNull(customer.address) }
    if (addresses.isEmpty()) return emptyList()
    return listOf(OfficeForm(addresses = addresses.ifEmpty { listOf("") }))
}

private fun ContactForm.isBlank(): Boolean {
    val contact = toContact()
    return contact.name == null &&
        contact.designation == null &&
        contact.phones.isEmpty() &&
        contact.mobiles.isEmpty() &&
        contact.emails.isEmpty() &&
        contact.fax.isEmpty() &&
        contact.websites.isEmpty() &&
        contact.addresses.isEmpty() &&
        contact.supportedServices.isEmpty()
}

private fun OfficeForm.isBlank(): Boolean {
    val office = toOffice()
    return office.label == null &&
        office.phones.isEmpty() &&
        office.mobiles.isEmpty() &&
        office.emails.isEmpty() &&
        office.fax.isEmpty() &&
        office.websites.isEmpty() &&
        office.addresses.isEmpty() &&
        office.supportedServices.isEmpty()
}

private fun <T> List<T>.replacing(index: Int, value: T): List<T> =
    toMutableList().also { it[index] = value }

private fun <T> List<T>.without(index: Int): List<T> =
    filterIndexed { i, _ -> i != index }
