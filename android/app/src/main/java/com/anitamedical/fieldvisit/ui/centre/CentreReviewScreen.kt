package com.anitamedical.fieldvisit.ui.centre

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.anitamedical.fieldvisit.data.MatchCandidate
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.InfoRow
import com.anitamedical.fieldvisit.ui.components.MultiValueField
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.util.isValidPin

private val FIELD_LABELS = mapOf(
    "centre_name" to "Centre name",
    "phones" to "Phone number",
    "address.line1" to "Address line 1",
    "address.pin" to "PIN",
    "address.district" to "District",
)

@Composable
fun CentreReviewScreen(
    draftViewModel: CentreDraftViewModel,
    onBack: () -> Unit,
    onDone: () -> Unit,
) {
    val draft by draftViewModel.draft.collectAsStateWithLifecycle()
    val location by draftViewModel.location.collectAsStateWithLifecycle()
    val matches by draftViewModel.matches.collectAsStateWithLifecycle()
    val submit by draftViewModel.submit.collectAsStateWithLifecycle()

    val resubmit = draft.resubmit
    var form by rememberSaveable(stateSaver = CentreFormSaver) {
        mutableStateOf(
            resubmit?.let { CentreForm.fromProposal(it) }
                ?: CentreForm.from(draft.extraction),
        )
    }
    LaunchedEffect(draft.submissionId, resubmit?.id) {
        if (resubmit != null) {
            form = CentreForm.fromProposal(resubmit)
        } else if (form.centreName.isBlank() && form.line1.isBlank()) {
            form = CentreForm.from(draft.extraction)
        }
    }

    val context = LocalContext.current
    val snackbar = remember { SnackbarHostState() }
    val locationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { result ->
        if (result.values.any { it }) {
            draftViewModel.captureLocation()
        }
    }

    LaunchedEffect(submit.error) {
        submit.error?.let {
            snackbar.showSnackbar(it)
        }
    }

    if (submit.proposal != null) {
        val proposal = submit.proposal!!
        SubmittedScreen(
            centreName = form.centreName,
            requestId = proposal.id,
            status = proposal.status,
            comment = proposal.decisionComment,
            resubmitting = resubmit != null,
            onDone = {
                draftViewModel.clear()
                onDone()
            },
        )
        return
    }

    val missing = form.missingFields()
    val serverMissing = draft.missingFields.filter { it !in missing }
    val fieldErrors = form.fieldErrors()

    LaunchedEffect(form.pin) {
        val pin = form.pin.trim()
        when {
            !isValidPin(pin) -> if (location.pin != null) draftViewModel.clearPinLocation()
            location.pin != null && location.pin != pin ->
                draftViewModel.captureLocationFromPin(pin)
            location.latitude == null && !location.loading ->
                draftViewModel.captureLocationFromPin(pin)
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            AnitaTopBar(
                title = if (resubmit != null) "Edit and resubmit" else "Review centre",
                subtitle = when {
                    resubmit != null -> "Returned request · update the details and send again"
                    draft.manual -> "Manual entry"
                    else -> "Extracted from the photo"
                },
                onBack = {
                    draftViewModel.clear()
                    onBack()
                },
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
                        text = if (resubmit != null) {
                            "Resubmit for approval"
                        } else {
                            "Submit for approval"
                        },
                        onClick = { draftViewModel.submit(form) },
                        loading = submit.saving,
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
            if (draft.warnings.isNotEmpty()) {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        draft.warnings.take(3).forEach { warning ->
                            WarningBanner(warning)
                        }
                    }
                }
            }

            if (draft.autoFixes.isNotEmpty()) {
                item {
                    AnitaCard {
                        SectionLabel("Automatic clean-up")
                        Spacer(Modifier.height(6.dp))
                        draft.autoFixes.forEach { fix ->
                            Text(
                                text = "• $fix",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }

            if (missing.isNotEmpty() || serverMissing.isNotEmpty()) {
                item {
                    AnitaCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            SectionLabel("Still needed")
                            StatusPill("${(missing + serverMissing).size} fields", Tone.Warning)
                        }
                        Spacer(Modifier.height(8.dp))
                        (missing + serverMissing).distinct().forEach { field ->
                            Text(
                                text = "• ${FIELD_LABELS[field] ?: field}",
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                }
            }

            item {
                AnitaCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SectionLabel("Centre")
                        StatusPill(if (draft.manual) "Manual" else "Extracted", Tone.Info)
                    }
                    Spacer(Modifier.height(12.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        AnitaTextField(
                            value = form.centreName,
                            onValueChange = { form = form.copy(centreName = it) },
                            label = "Centre name",
                            supportingText = fieldErrors["centre_name"],
                            isError = fieldErrors.containsKey("centre_name"),
                        )
                        AnitaTextField(
                            value = form.ownerName,
                            onValueChange = { form = form.copy(ownerName = it) },
                            label = "Owner",
                        )
                        AnitaTextField(
                            value = form.contactName,
                            onValueChange = { form = form.copy(contactName = it) },
                            label = "Contact person",
                        )
                        MultiValueField(
                            label = "Phone",
                            values = form.phones,
                            onValueChange = { index, value ->
                                form = form.copy(phones = form.phones.replacing(index, value))
                            },
                            onAdd = { form = form.copy(phones = form.phones + "") },
                            onRemove = { index ->
                                form = form.copy(phones = form.phones.without(index))
                            },
                            keyboardType = KeyboardType.Phone,
                        )
                        MultiValueField(
                            label = "Service",
                            values = form.services,
                            onValueChange = { index, value ->
                                form = form.copy(services = form.services.replacing(index, value))
                            },
                            onAdd = { form = form.copy(services = form.services + "") },
                            onRemove = { index ->
                                form = form.copy(services = form.services.without(index))
                            },
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            AnitaTextField(
                                value = form.workingHours,
                                onValueChange = { form = form.copy(workingHours = it) },
                                label = "Working hours",
                                modifier = Modifier.weight(1f),
                            )
                            if (form.centreCode.isBlank()) {
                                InfoRow(
                                    label = "Centre code",
                                    value = centreCodeReviewLabel(form.centreCode),
                                    modifier = Modifier.weight(1f),
                                )
                            } else {
                                AnitaTextField(
                                    value = form.centreCode,
                                    onValueChange = { form = form.copy(centreCode = it) },
                                    label = "Centre code",
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            AnitaTextField(
                                value = form.gstin,
                                onValueChange = { form = form.copy(gstin = it.uppercase()) },
                                label = "GSTIN",
                                modifier = Modifier.weight(1f),
                                supportingText = fieldErrors["gstin"],
                                isError = fieldErrors.containsKey("gstin"),
                            )
                            AnitaTextField(
                                value = form.pan,
                                onValueChange = { form = form.copy(pan = it.uppercase()) },
                                label = "PAN",
                                modifier = Modifier.weight(1f),
                                supportingText = fieldErrors["pan"],
                                isError = fieldErrors.containsKey("pan"),
                            )
                        }
                    }
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Address")
                    Spacer(Modifier.height(12.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        AnitaTextField(
                            value = form.line1,
                            onValueChange = { form = form.copy(line1 = it) },
                            label = "Address line 1",
                            supportingText = fieldErrors["address.line1"],
                            isError = fieldErrors.containsKey("address.line1"),
                        )
                        AnitaTextField(
                            value = form.line2,
                            onValueChange = { form = form.copy(line2 = it) },
                            label = "Address line 2",
                        )
                        AnitaTextField(
                            value = form.locality,
                            onValueChange = { form = form.copy(locality = it) },
                            label = "Locality / area",
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            AnitaTextField(
                                value = form.district,
                                onValueChange = { form = form.copy(district = it) },
                                label = "District",
                                modifier = Modifier.weight(1f),
                                supportingText = fieldErrors["address.district"],
                                isError = fieldErrors.containsKey("address.district"),
                            )
                            AnitaTextField(
                                value = form.state,
                                onValueChange = { form = form.copy(state = it) },
                                label = "State",
                                modifier = Modifier.weight(1f),
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            AnitaTextField(
                                value = form.pin,
                                onValueChange = { form = form.copy(pin = it) },
                                label = "PIN",
                                keyboardType = KeyboardType.Number,
                                modifier = Modifier.weight(1f),
                                supportingText = fieldErrors["address.pin"],
                                isError = fieldErrors.containsKey("address.pin"),
                            )
                            AnitaTextField(
                                value = form.postOffice,
                                onValueChange = {
                                    form = form.copy(postOffice = it, postOfficeName = "")
                                },
                                label = "Post Office",
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Location")
                    Spacer(Modifier.height(8.dp))
                    when {
                        location.loading -> Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                            )
                            Text(
                                text = if (isValidPin(form.pin)) {
                                    "Getting location from PIN ${form.pin.trim()}…"
                                } else {
                                    "Getting a location fix…"
                                },
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }

                        location.latitude != null -> {
                            StatusPill("Location captured", Tone.Success)
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = "${location.latitude}, ${location.longitude}" +
                                    (location.accuracy?.let { " · ±${it.toInt()} m" } ?: ""),
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            location.label?.let {
                                Text(
                                    text = it,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            if (location.pin != null) {
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = "Resolved from PIN code ${location.pin}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Spacer(Modifier.height(6.dp))
                            SecondaryButton(
                                text = "Refresh location",
                                onClick = { draftViewModel.captureLocation() },
                            )
                            if (isValidPin(form.pin)) {
                                Spacer(Modifier.height(6.dp))
                                SecondaryButton(
                                    text = "Use PIN code location",
                                    onClick = {
                                        draftViewModel.captureLocationFromPin(form.pin)
                                    },
                                )
                            }
                            location.error?.let {
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = it,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error,
                                )
                            }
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
                                        draftViewModel.captureLocation()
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
                            if (isValidPin(form.pin)) {
                                Spacer(Modifier.height(6.dp))
                                SecondaryButton(
                                    text = "Use PIN code location",
                                    onClick = {
                                        draftViewModel.captureLocationFromPin(form.pin)
                                    },
                                )
                            }
                            location.error?.let {
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = it,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error,
                                )
                            }
                        }
                    }
                }
            }

            item {
                AnitaCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SectionLabel("Possible duplicates")
                        if (matches.loading) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp,
                            )
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "Check the approved master before creating a new centre.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(
                        text = "Check for duplicates",
                        onClick = { draftViewModel.findMatches(form) },
                        enabled = !matches.loading,
                    )
                    matches.error?.let {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = it,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                    if (matches.candidates.isNotEmpty()) {
                        Spacer(Modifier.height(12.dp))
                        matches.candidates.forEach { candidate ->
                            MatchRow(candidate)
                            HorizontalDivider(
                                modifier = Modifier.padding(vertical = 8.dp),
                                color = MaterialTheme.colorScheme.outlineVariant,
                            )
                        }
                    } else if (!matches.loading && matches.error == null) {
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = "No close matches yet.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            item {
                Spacer(Modifier.height(8.dp))
            }
        }
    }
}

@Composable
private fun MatchRow(candidate: MatchCandidate) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = candidate.centreName,
                style = MaterialTheme.typography.titleSmall,
                modifier = Modifier.weight(1f),
            )
            Text(
                text = "${(candidate.score * 100).toInt()}%",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary,
            )
        }
        candidate.address?.let {
            Text(
                text = it,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        candidate.centreCode?.let {
            Text(
                text = "Code: $it",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (candidate.reasons.isNotEmpty()) {
            Text(
                text = candidate.reasons.joinToString(", "),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun SubmittedScreen(
    centreName: String,
    requestId: String,
    status: String,
    comment: String?,
    resubmitting: Boolean = false,
    onDone: () -> Unit,
) {
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = if (resubmitting) {
                    "Resubmitted for approval"
                } else {
                    "Submitted for approval"
                },
                subtitle = if (resubmitting) {
                    "The earlier request is linked as replaced"
                } else {
                    "The master-data team will review it"
                },
                onBack = onDone,
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(20.dp),
            verticalArrangement = Arrangement.Center,
        ) {
            AnitaCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SectionLabel("Request")
                    StatusPill(status, Tone.Warning)
                }
                Spacer(Modifier.height(12.dp))
                Text(
                    text = centreName.ifBlank { "Centre proposal" },
                    style = MaterialTheme.typography.headlineSmall,
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Request $requestId",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                comment?.let {
                    Spacer(Modifier.height(10.dp))
                    Text(it, style = MaterialTheme.typography.bodyMedium)
                }
                Spacer(Modifier.height(18.dp))
                PrimaryButton(text = "Back to home", onClick = onDone)
            }
        }
    }
}

private fun <T> List<T>.replacing(index: Int, value: T): List<T> =
    toMutableList().also { if (index in it.indices) it[index] = value }

private fun <T> List<T>.without(index: Int): List<T> =
    if (size <= 1) this else filterIndexed { i, _ -> i != index }
