package com.anitamedical.fieldvisit.ui.completion

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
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
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.InfoRow
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.util.copyEvidenceToCache
import com.anitamedical.fieldvisit.util.formatTimestamp
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

private val MISSING_LABELS = mapOf(
    "completion_notes" to "completion notes",
    "completion_evidence" to "completion evidence",
    "owner_verification" to "owner code verification",
    "material_approvals" to "material approvals",
    "manager_approval" to "manager approval",
    "replacement_photo" to "replacement photo",
)

private val OUTCOME_HELPERS = mapOf(
    "complete" to "Finish the job — evidence and owner code required.",
    "parts_awaited" to "Waiting for a part; the ticket stays open.",
    "under_observation" to "Monitoring after the visit; the ticket stays open.",
    "incomplete" to "The job could not be finished; the ticket stays open.",
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CompletionScreen(
    ticketId: String,
    viewModel: CompletionViewModel,
    onBack: () -> Unit,
    onCompleted: () -> Unit,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var notes by rememberSaveable { mutableStateOf("") }
    var code by rememberSaveable { mutableStateOf("") }
    var pickerError by remember { mutableStateOf<String?>(null) }
    var replacementTargetId by remember { mutableStateOf<String?>(null) }
    var replacementPickerError by remember { mutableStateOf<String?>(null) }
    var outcome by rememberSaveable { mutableStateOf("complete") }
    var outcomeReason by rememberSaveable { mutableStateOf("") }
    var followUpDate by rememberSaveable { mutableStateOf<String?>(null) }
    var showFollowUpPicker by remember { mutableStateOf(false) }
    val isComplete = closeJobOutcomeIsComplete(outcome)
    val replacedPending = replacementEvidenceRequired(state.materials)

    LaunchedEffect(ticketId) {
        viewModel.clear()
        viewModel.load(ticketId)
    }
    LaunchedEffect(state.completed?.id) {
        if (state.completed != null) {
            viewModel.consumeCompleted()
            onCompleted()
        }
    }

    val picker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val path = copyEvidenceToCache(context, uri)
        if (path == null) {
            pickerError = "Could not read that image. Try another photo."
        } else {
            pickerError = null
            viewModel.uploadEvidence(ticketId, path)
        }
    }

    val replacementPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        val target = replacementTargetId
        replacementTargetId = null
        if (uri == null || target == null) return@rememberLauncherForActivityResult
        val path = copyEvidenceToCache(context, uri)
        if (path == null) {
            replacementPickerError = "Could not read that image. Try another photo."
        } else {
            replacementPickerError = null
            viewModel.uploadReplacementEvidence(ticketId, target, path)
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "Complete visit",
                subtitle = state.ticket?.code ?: "Close the service ticket",
                onBack = onBack,
            )
        },
    ) { padding ->
        val ticket = state.ticket
        when {
            state.loading && ticket == null -> Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) {
                CircularProgressIndicator()
            }
            ticket == null -> Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(20.dp),
            ) {
                WarningBanner(state.error ?: "The ticket could not be loaded.")
                TextButton(onClick = { viewModel.load(ticketId) }) {
                    Text("Try again")
                }
            }
            else -> LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    AnitaCard {
                        SectionLabel("Visit")
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Centre", ticket.centreName ?: "—")
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Service", ticket.serviceTypeLabel ?: "—")
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Equipment", ticket.equipmentLabel ?: "Not linked")
                        Spacer(Modifier.height(8.dp))
                        InfoRow(
                            "Owner verification",
                            (state.verification?.status ?: ticket.verificationStatus)
                                .replace('_', ' ')
                                .replaceFirstChar { it.uppercase() },
                        )
                    }
                }

                item {
                    AnitaCard {
                        SectionLabel("Visit outcome")
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = if (isComplete) {
                                "The job is finished. The completion checks below must pass."
                            } else {
                                "The ticket stays open for follow-up. Evidence and " +
                                    "owner verification are not required for this outcome."
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(10.dp))
                        CLOSE_JOB_OUTCOMES.forEach { option ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { outcome = option }
                                    .padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                RadioButton(
                                    selected = outcome == option,
                                    onClick = { outcome = option },
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = closeJobOutcomeLabel(option),
                                        style = MaterialTheme.typography.bodyLarge,
                                        fontWeight = if (outcome == option) {
                                            FontWeight.SemiBold
                                        } else {
                                            FontWeight.Normal
                                        },
                                    )
                                    Text(
                                        text = OUTCOME_HELPERS[option].orEmpty(),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                        if (!isComplete) {
                            Spacer(Modifier.height(12.dp))
                            AnitaTextField(
                                value = outcomeReason,
                                onValueChange = { outcomeReason = it },
                                label = if (closeJobOutcomeRequiresReason(outcome)) {
                                    "Reason"
                                } else {
                                    "Reason (optional)"
                                },
                                singleLine = false,
                                supportingText = "Your manager will see this reason.",
                            )
                            if (closeJobOutcomeShowsFollowUp(outcome)) {
                                Spacer(Modifier.height(12.dp))
                                Text(
                                    text = if (closeJobOutcomeRequiresFollowUp(outcome)) {
                                        "Follow-up date"
                                    } else {
                                        "Follow-up date (optional)"
                                    },
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Spacer(Modifier.height(6.dp))
                                SecondaryButton(
                                    text = followUpDate?.let { formatFollowUpDate(it) }
                                        ?: "Choose follow-up date",
                                    onClick = { showFollowUpPicker = true },
                                )
                                if (followUpDate != null &&
                                    !closeJobOutcomeRequiresFollowUp(outcome)
                                ) {
                                    TextButton(onClick = { followUpDate = null }) {
                                        Text("Clear follow-up date")
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    AnitaTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = if (isComplete) "Completion notes" else "Visit notes",
                        singleLine = false,
                        supportingText = "Describe the work, checks and any follow-up.",
                    )
                }

                if (!isComplete) {
                    item {
                        AnitaCard {
                            Text(
                                text = "Evidence and owner verification are not " +
                                    "required for this outcome.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }

                if (isComplete) {
                item {
                    AnitaCard {
                        SectionLabel("Completion evidence")
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = when {
                                state.uploadingEvidence -> "Uploading evidence…"
                                state.evidenceId != null -> "Evidence attached."
                                else -> "Attach a photo of the completed work."
                            },
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        pickerError?.let {
                            Spacer(Modifier.height(6.dp))
                            WarningBanner(it)
                        }
                        Spacer(Modifier.height(10.dp))
                        SecondaryButton(
                            text = if (state.evidenceId == null) {
                                "Attach completion photo"
                            } else {
                                "Replace photo"
                            },
                            onClick = {
                                picker.launch(
                                    PickVisualMediaRequest(
                                        ActivityResultContracts.PickVisualMedia.ImageOnly,
                                    ),
                                )
                            },
                            enabled = !state.uploadingEvidence,
                        )
                    }
                }

                if (replacedPending.isNotEmpty()) {
                    item {
                        AnitaCard {
                            SectionLabel("Replacement evidence")
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = "Upload a replacement photo for each replaced part. " +
                                    "Completion is blocked until every replaced part has one.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            replacementPickerError?.let {
                                Spacer(Modifier.height(6.dp))
                                WarningBanner(it)
                            }
                            replacedPending.forEach { txn ->
                                Spacer(Modifier.height(12.dp))
                                Text(
                                    text = txn.materialName
                                        ?: txn.materialCode
                                        ?: "Replaced part",
                                    style = MaterialTheme.typography.bodyLarge,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    text = listOfNotNull(
                                        txn.materialCode,
                                        "${txn.quantity.let { if (it == it.toLong().toDouble()) it.toLong().toString() else it.toString() }} ${txn.unit}".trim(),
                                        txn.status.replaceFirstChar { it.uppercase() },
                                    ).joinToString(" · "),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Spacer(Modifier.height(6.dp))
                                SecondaryButton(
                                    text = if (
                                        state.uploadingReplacementTransactionId == txn.id
                                    ) {
                                        "Uploading…"
                                    } else {
                                        "Attach replacement photo"
                                    },
                                    onClick = {
                                        replacementTargetId = txn.id
                                        replacementPicker.launch(
                                            PickVisualMediaRequest(
                                                ActivityResultContracts.PickVisualMedia.ImageOnly,
                                            ),
                                        )
                                    },
                                    enabled = state.uploadingReplacementTransactionId == null,
                                )
                            }
                        }
                    }
                }

                item {
                    AnitaCard {
                        SectionLabel("Owner verification")
                        Spacer(Modifier.height(8.dp))
                        val verified = state.verification?.status == "verified" ||
                            ticket.verificationStatus == "verified"
                        if (verified) {
                            Text(
                                text = "Owner verified.",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.SemiBold,
                            )
                        } else {
                            val maskedRecipient = state.verification?.maskedRecipient
                                ?: state.issuedMaskedRecipient
                            val deliveryStatus = state.verification?.deliveryStatus
                                ?: state.issuedDeliveryStatus
                            Text(
                                text = when {
                                    state.issuedCode != null ->
                                        "Show this code to the centre owner, then enter it below."
                                    maskedRecipient != null ->
                                        "A six-digit code is being sent to the centre " +
                                            "contact ending $maskedRecipient. Ask them to " +
                                            "read it to you, then enter it below."
                                    else ->
                                        "Get a six-digit code for the centre contact. " +
                                            "They will read it back to you."
                                },
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            state.issuedCode?.let { issued ->
                                Spacer(Modifier.height(12.dp))
                                Text(
                                    text = issued,
                                    style = MaterialTheme.typography.headlineLarge.copy(
                                        fontWeight = FontWeight.Bold,
                                        letterSpacing = 6.sp,
                                    ),
                                    color = MaterialTheme.colorScheme.primary,
                                )
                                Text(
                                    text = "Expires ${formatTimestamp(state.issuedExpiresAt)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Spacer(Modifier.height(10.dp))
                            if (state.issuedCode == null && maskedRecipient != null) {
                                Text(
                                    text = "Delivery: ${(deliveryStatus ?: "queued").replace('_', ' ')}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Spacer(Modifier.height(8.dp))
                                SecondaryButton(
                                    text = "Check code delivery",
                                    onClick = { viewModel.refreshStatus(ticketId) },
                                    enabled = !state.refreshing,
                                )
                                if (deliveryStatus == "failed" || deliveryStatus == "expired") {
                                    TextButton(
                                        onClick = { viewModel.issueCode(ticketId) },
                                        enabled = !state.issuing,
                                    ) {
                                        Text("Request a new code")
                                    }
                                }
                            } else {
                                SecondaryButton(
                                    text = if (state.issuedCode == null) {
                                        "Get owner code"
                                    } else {
                                        "Get a new code"
                                    },
                                    onClick = { viewModel.issueCode(ticketId) },
                                    enabled = !state.issuing,
                                )
                            }
                            Spacer(Modifier.height(10.dp))
                            AnitaTextField(
                                value = code,
                                onValueChange = { value ->
                                    code = value.filter(Char::isDigit).take(6)
                                },
                                label = "Owner code",
                                placeholder = "6 digits",
                            )
                            Spacer(Modifier.height(8.dp))
                            Button(
                                onClick = { viewModel.verifyCode(ticketId, code) },
                                enabled = code.length == 6 && !state.verifying,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                if (state.verifying) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                    )
                                } else {
                                    Text("Verify code")
                                }
                            }
                        }
                    }
                }
                } // isComplete: evidence + owner verification cards

                state.message?.let { message ->
                    item {
                        Text(
                            text = message,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }

                if (state.missingFields.isNotEmpty()) {
                    item {
                        WarningBanner(
                            "Still required: " + state.missingFields.joinToString(", ") {
                                MISSING_LABELS[it] ?: it.replace('_', ' ')
                            },
                        )
                    }
                }

                state.error?.let { message ->
                    item { WarningBanner(message) }
                }

                item {
                    PrimaryButton(
                        text = if (isComplete) "Complete visit" else "Record outcome",
                        onClick = {
                            viewModel.complete(
                                ticketId = ticketId,
                                notes = notes,
                                outcome = outcome,
                                reason = outcomeReason,
                                followUpDate = followUpDate,
                            )
                        },
                        loading = state.saving,
                    )
                }

                item {
                    Text(
                        text = if (isComplete) {
                            "Completion checks notes, evidence, material approvals " +
                                "and the owner code."
                        } else {
                            "Recording an outcome keeps this ticket open. Your " +
                                "manager is notified."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        if (showFollowUpPicker) {
            val initialMillis = followUpDate?.let { iso ->
                runCatching {
                    LocalDate.parse(iso)
                        .atStartOfDay(ZoneOffset.UTC)
                        .toInstant()
                        .toEpochMilli()
                }.getOrNull()
            }
            val dateState = rememberDatePickerState(
                initialSelectedDateMillis = initialMillis,
            )
            DatePickerDialog(
                onDismissRequest = { showFollowUpPicker = false },
                confirmButton = {
                    TextButton(
                        onClick = {
                            dateState.selectedDateMillis?.let { millis ->
                                followUpDate = Instant.ofEpochMilli(millis)
                                    .atZone(ZoneOffset.UTC)
                                    .toLocalDate()
                                    .toString()
                            }
                            showFollowUpPicker = false
                        },
                    ) { Text("OK") }
                },
                dismissButton = {
                    TextButton(onClick = { showFollowUpPicker = false }) {
                        Text("Cancel")
                    }
                },
            ) {
                DatePicker(state = dateState)
            }
        }
    }
}

private fun formatFollowUpDate(iso: String): String =
    runCatching {
        LocalDate.parse(iso).format(
            DateTimeFormatter.ofPattern("d MMM yyyy", Locale.getDefault()),
        )
    }.getOrDefault(iso)
