package com.anitamedical.fieldvisit.ui.completion

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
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

private val MISSING_LABELS = mapOf(
    "completion_notes" to "completion notes",
    "completion_evidence" to "completion evidence",
    "owner_verification" to "owner code verification",
    "material_approvals" to "material approvals",
    "manager_approval" to "manager approval",
)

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
                    AnitaTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = "Completion notes",
                        singleLine = false,
                        supportingText = "Describe the work, checks and any follow-up.",
                    )
                }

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
                        text = "Complete visit",
                        onClick = { viewModel.complete(ticketId, notes) },
                        loading = state.saving,
                    )
                }

                item {
                    Text(
                        text = "Completion checks notes, evidence, material approvals and the owner code.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}
