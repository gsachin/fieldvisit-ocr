package com.anitamedical.fieldvisit.ui.proposals

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.MultiValueField
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.WarningBanner

/**
 * G3 / AND-02 (T6): edit and resubmit a returned centre-update request.
 * The form is pre-filled with every field the original request carried and
 * posts the same shape to the centre change-requests endpoint with
 * supersedes_request_id set to the returned request.
 */
@Composable
fun ProposalUpdateResubmitScreen(
    requestId: String,
    onBack: () -> Unit,
    onResubmitted: (String) -> Unit,
    viewModel: ProposalResubmitViewModel = viewModel(),
) {
    val state by viewModel.state.collectAsStateWithLifecycle()

    LaunchedEffect(requestId) { viewModel.load(requestId) }
    LaunchedEffect(state.created?.id) {
        state.created?.let { onResubmitted(it.id) }
    }

    val proposal = state.proposal
    var form by remember(proposal?.id) {
        mutableStateOf(proposal?.let { UpdateResubmitForm.from(it) })
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "Edit and resubmit",
                subtitle = proposal?.let {
                    "${it.centreName()} · ${proposalStatusLabel(it.status)}"
                } ?: "Centre update request",
                onBack = onBack,
                actions = {
                    TextButton(onClick = { viewModel.load(requestId) }) {
                        Text("Refresh")
                    }
                },
            )
        },
    ) { padding ->
        when {
            state.loading && proposal == null -> Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) {
                CircularProgressIndicator()
            }

            proposal == null || form == null -> Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(20.dp),
            ) {
                WarningBanner(state.error ?: "The request could not be loaded.")
                Spacer(Modifier.height(8.dp))
                TextButton(onClick = { viewModel.load(requestId) }) {
                    Text("Try again")
                }
            }

            else -> {
                val editable = canEditAndResubmit(proposal)
                val current = form!!
                val fieldErrors = current.validationErrors()
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding),
                    contentPadding = PaddingValues(
                        start = 20.dp,
                        end = 20.dp,
                        top = 12.dp,
                        bottom = 32.dp,
                    ),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (proposal.decisionComment?.isNotBlank() == true) {
                        item(key = "resubmit-reviewer-comment") {
                            WarningBanner("Reviewer: “${proposal.decisionComment}”")
                        }
                    }
                    if (!editable) {
                        item(key = "resubmit-not-editable") {
                            AnitaCard {
                                Text(
                                    text = if (proposal.supersededByRequestId != null) {
                                        "This request has already been resubmitted."
                                    } else {
                                        "Only returned requests can be resubmitted."
                                    },
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                            }
                        }
                    }
                    if (state.error != null) {
                        item(key = "resubmit-error") {
                            WarningBanner(state.error.orEmpty())
                        }
                    }
                    if (current.hasCentreChanges) {
                        item(key = "resubmit-centre") {
                            AnitaCard {
                                SectionLabel("Centre changes")
                                Spacer(Modifier.height(8.dp))
                                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    current.centreName?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(centreName = it) },
                                            label = "Centre name",
                                        )
                                    }
                                    current.centreCode?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(centreCode = it) },
                                            label = "Centre code",
                                        )
                                    }
                                    current.ownerName?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(ownerName = it) },
                                            label = "Owner",
                                        )
                                    }
                                    current.contactName?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(contactName = it) },
                                            label = "Contact person",
                                        )
                                    }
                                    current.phones?.let { values ->
                                        MultiValueField(
                                            label = "Phone",
                                            values = values,
                                            onValueChange = { index, value ->
                                                form = current.copy(
                                                    phones = values.replacing(index, value),
                                                )
                                            },
                                            onAdd = {
                                                form = current.copy(phones = values + "")
                                            },
                                            onRemove = { index ->
                                                form = current.copy(
                                                    phones = values.withoutResubmitIndex(index),
                                                )
                                            },
                                            keyboardType = KeyboardType.Phone,
                                        )
                                    }
                                    current.services?.let { values ->
                                        MultiValueField(
                                            label = "Service",
                                            values = values,
                                            onValueChange = { index, value ->
                                                form = current.copy(
                                                    services = values.replacing(index, value),
                                                )
                                            },
                                            onAdd = {
                                                form = current.copy(services = values + "")
                                            },
                                            onRemove = { index ->
                                                form = current.copy(
                                                    services = values.withoutResubmitIndex(index),
                                                )
                                            },
                                        )
                                    }
                                    current.workingHours?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(workingHours = it) },
                                            label = "Working hours",
                                        )
                                    }
                                    current.gstin?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(gstin = it.uppercase()) },
                                            label = "GSTIN",
                                            supportingText = fieldErrors["gstin"],
                                            isError = fieldErrors.containsKey("gstin"),
                                        )
                                    }
                                }
                            }
                        }
                    }
                    if (current.hasAddressChanges) {
                        item(key = "resubmit-address") {
                            AnitaCard {
                                SectionLabel("Address changes")
                                Spacer(Modifier.height(8.dp))
                                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    current.line1?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(line1 = it) },
                                            label = "Address line 1",
                                        )
                                    }
                                    current.line2?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(line2 = it) },
                                            label = "Address line 2",
                                        )
                                    }
                                    current.locality?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(locality = it) },
                                            label = "Locality / area",
                                        )
                                    }
                                    current.district?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(district = it) },
                                            label = "District",
                                        )
                                    }
                                    current.state?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(state = it) },
                                            label = "State",
                                        )
                                    }
                                    current.pin?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = { form = current.copy(pin = it) },
                                            label = "PIN",
                                            keyboardType = KeyboardType.Number,
                                            supportingText = fieldErrors["pin"],
                                            isError = fieldErrors.containsKey("pin"),
                                        )
                                    }
                                    current.postOffice?.let { value ->
                                        AnitaTextField(
                                            value = value,
                                            onValueChange = {
                                                form = current.copy(
                                                    postOffice = it,
                                                    postOfficeName = null,
                                                )
                                            },
                                            label = "Post Office",
                                        )
                                    }
                                }
                            }
                        }
                    }
                    item(key = "resubmit-reason") {
                        AnitaCard {
                            SectionLabel("Reason")
                            Spacer(Modifier.height(8.dp))
                            AnitaTextField(
                                value = current.reason.orEmpty(),
                                onValueChange = {
                                    form = current.copy(reason = it.ifEmpty { null })
                                },
                                label = "Reason",
                            )
                        }
                    }
                    if (editable) {
                        item(key = "resubmit-submit") {
                            PrimaryButton(
                                text = "Resubmit for approval",
                                onClick = { viewModel.submit(current) },
                                loading = state.saving,
                            )
                        }
                    }
                }
            }
        }
    }
}

private fun <T> List<T>.replacing(index: Int, value: T): List<T> =
    toMutableList().also { if (index in it.indices) it[index] = value }

private fun <T> List<T>.withoutResubmitIndex(index: Int): List<T> =
    if (size <= 1) this else filterIndexed { i, _ -> i != index }
