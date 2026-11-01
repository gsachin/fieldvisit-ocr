package com.anitamedical.fieldvisit.ui.detail

import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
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
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.anitamedical.fieldvisit.AnitaApp
import com.anitamedical.fieldvisit.data.Contact
import com.anitamedical.fieldvisit.data.Office
import com.anitamedical.fieldvisit.data.decodeContacts
import com.anitamedical.fieldvisit.data.decodeList
import com.anitamedical.fieldvisit.data.decodeOffices
import com.anitamedical.fieldvisit.db.SyncState
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.InfoRow
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.ui.components.formatVisitDate
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json

@Composable
fun VisitDetailScreen(
    visitId: String,
    onBack: () -> Unit,
    onEdit: () -> Unit,
    onDeleted: () -> Unit,
    detailViewModel: VisitDetailViewModel = viewModel(),
) {
    val context = LocalContext.current
    val container = (context.applicationContext as AnitaApp).container
    val visitFlow = remember(visitId) { container.visitRepository.observeVisit(visitId) }
    val visit by visitFlow.collectAsStateWithLifecycle(initialValue = null)
    val deleteState by detailViewModel.deleteState.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var showDeleteDialog by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(deleteState.deleted) {
        if (deleteState.deleted) onDeleted()
    }
    LaunchedEffect(deleteState.error) {
        deleteState.error?.let { snackbar.showSnackbar(it) }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            AnitaTopBar(
                title = "Visit details",
                subtitle = visit?.let { formatVisitDate(it.createdAt) } ?: "Loading",
                onBack = onBack,
                actions = {
                    IconButton(onClick = onEdit, enabled = visit != null) {
                        Icon(Icons.Filled.Edit, contentDescription = "Edit visit")
                    }
                    IconButton(
                        onClick = { showDeleteDialog = true },
                        enabled = visit != null,
                    ) {
                        Icon(Icons.Filled.Delete, contentDescription = "Delete visit")
                    }
                },
            )
        },
    ) { padding ->
        val current = visit
        if (current == null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) {
                CircularProgressIndicator()
            }
            return@Scaffold
        }

        val verification = decodeList(current.verificationJson)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            AnitaCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = current.name ?: "Unnamed customer",
                            style = MaterialTheme.typography.headlineSmall,
                        )
                        current.designation?.let {
                            Text(
                                text = it,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                    StatusPill(
                        text = if (current.syncState == SyncState.SYNCED) "Synced" else "Pending",
                        tone = if (current.syncState == SyncState.SYNCED) Tone.Success else Tone.Warning,
                    )
                }

                current.imagePath?.let { path ->
                    val bitmap = remember(path) { BitmapFactory.decodeFile(path) }
                    if (bitmap != null) {
                        Spacer(Modifier.height(14.dp))
                        Image(
                            bitmap = bitmap.asImageBitmap(),
                            contentDescription = "Captured card",
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(170.dp)
                                .clip(RoundedCornerShape(12.dp)),
                            contentScale = ContentScale.Crop,
                        )
                    }
                }
            }

            if (!current.warningsJson.isNullOrBlank()) {
                val warnings = runCatching {
                    Json.decodeFromString<List<String>>(current.warningsJson!!)
                }.getOrDefault(emptyList())
                warnings.forEach { WarningBanner(it) }
            }

            if (verification.isNotEmpty()) {
                AnitaCard {
                    SectionLabel("Verification")
                    Spacer(Modifier.height(8.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        verification.forEach { note ->
                            Text(
                                text = "• $note",
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                }
            }

            AnitaCard {
                SectionLabel("Customer")
                Spacer(Modifier.height(12.dp))
                val phones = decodeList(current.phoneNumbersJson)
                    .ifEmpty { listOfNotNull(current.phoneNumber) }
                val emails = decodeList(current.emailsJson)
                    .ifEmpty { listOfNotNull(current.email) }
                val addresses = decodeList(current.addressesJson)
                    .ifEmpty { listOfNotNull(current.address) }
                val websites = decodeList(current.websitesJson)
                val contacts = decodeContacts(current.contactsJson)
                val offices = decodeOffices(current.officesJson)

                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    current.company?.let { InfoRow("Company", it) }

                    if (contacts.isNotEmpty()) {
                        SectionLabel("Contacts")
                        contacts.forEach { contact -> ContactBlock(contact) }
                    }
                    if (offices.isNotEmpty()) {
                        SectionLabel("Offices")
                        offices.forEach { office -> OfficeBlock(office) }
                    }

                    if (contacts.isEmpty() && offices.isEmpty()) {
                        phones.forEach { InfoRow("Phone", it) }
                        emails.forEach { InfoRow("Email", it) }
                        addresses.forEach { InfoRow("Address", it) }
                        websites.forEach { InfoRow("Website", it) }
                        current.locality?.let { InfoRow("Locality", it) }
                        current.city?.let { InfoRow("City", it) }
                        current.state?.let { InfoRow("State", it) }
                        current.country?.let { InfoRow("Country", it) }
                        if (phones.isEmpty() && emails.isEmpty() && addresses.isEmpty() && websites.isEmpty()) {
                            Text(
                                text = "No contact fields were saved.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    } else {
                        current.locality?.let { InfoRow("Locality", it) }
                        current.city?.let { InfoRow("City", it) }
                        current.state?.let { InfoRow("State", it) }
                        current.country?.let { InfoRow("Country", it) }
                    }
                }
            }

            if (current.mobileLat != null && current.mobileLon != null) {
                AnitaCard {
                    SectionLabel("Employee location")
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "${current.mobileLat}, ${current.mobileLon}" +
                            (current.mobileAccuracy?.let { " · ±${it.toInt()} m" } ?: ""),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    current.matchedAddress?.let {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = it,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    OutlinedButton(
                        onClick = {
                            val uri = Uri.parse(
                                "geo:${current.mobileLat},${current.mobileLon}" +
                                    "?q=${current.mobileLat},${current.mobileLon}",
                            )
                            context.startActivity(Intent(Intent.ACTION_VIEW, uri))
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Open in Google Maps")
                    }
                }
            }

            if (!current.rawOcr.isNullOrBlank()) {
                AnitaCard {
                    var expanded by remember { mutableStateOf(false) }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SectionLabel("Original OCR text")
                        TextButton(onClick = { expanded = !expanded }) {
                            Text(if (expanded) "Hide" else "Show")
                        }
                    }
                    if (expanded) {
                        Text(
                            text = current.rawOcr.orEmpty(),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            current.modelName?.let { model ->
                Text(
                    text = "Model $model" +
                        (current.promptVersion?.let { " · Prompt $it" } ?: ""),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            Spacer(Modifier.height(20.dp))
        }
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false },
            title = { Text("Delete this visit?") },
            text = {
                Text(
                    "This removes the visit from this device and deletes the synced copy. This cannot be undone.",
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        showDeleteDialog = false
                        visit?.let(detailViewModel::delete)
                    },
                ) {
                    Text("Delete", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }) {
                    Text("Cancel")
                }
            },
        )
    }
}

@Composable
private fun ContactBlock(contact: Contact) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = contact.name ?: "Contact",
            style = MaterialTheme.typography.titleSmall,
        )
        contact.designation?.let {
            Text(
                text = it,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        contact.phones.forEach { InfoRow("Phone", it) }
        contact.mobiles.forEach { InfoRow("Mobile", it) }
        contact.emails.forEach { InfoRow("Email", it) }
        contact.fax.forEach { InfoRow("Fax", it) }
        contact.websites.forEach { InfoRow("Website", it) }
        contact.addresses.forEach { InfoRow("Address", it) }
        contact.supportedServices.forEach { InfoRow("Service", it) }
    }
}

@Composable
private fun OfficeBlock(office: Office) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = office.label ?: "Office",
            style = MaterialTheme.typography.titleSmall,
        )
        office.addresses.forEach { InfoRow("Address", it) }
        office.phones.forEach { InfoRow("Phone", it) }
        office.mobiles.forEach { InfoRow("Mobile", it) }
        office.emails.forEach { InfoRow("Email", it) }
        office.fax.forEach { InfoRow("Fax", it) }
        office.websites.forEach { InfoRow("Website", it) }
        office.supportedServices.forEach { InfoRow("Service", it) }
    }
}
