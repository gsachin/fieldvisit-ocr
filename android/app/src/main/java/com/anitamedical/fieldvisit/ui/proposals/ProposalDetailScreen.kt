package com.anitamedical.fieldvisit.ui.proposals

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.anitamedical.fieldvisit.data.ProposalOut
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.InfoRow
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.WarningBanner

/**
 * G3 / AND-01 / AND-02: read-only view of a submitted centre request. Every
 * field the detail response holds is shown. Only a returned request that has
 * not already been replaced offers "Edit and resubmit"; a replaced request
 * links to its replacement.
 */
@Composable
fun ProposalDetailScreen(
    requestId: String,
    onBack: () -> Unit,
    onEditAndResubmit: (ProposalOut) -> Unit = {},
    onOpenProposal: (String) -> Unit = {},
    viewModel: ProposalDetailViewModel = viewModel(),
) {
    val state by viewModel.state.collectAsStateWithLifecycle()

    LaunchedEffect(requestId) { viewModel.load(requestId) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            val proposal = state.proposal
            AnitaTopBar(
                title = proposal?.centreName() ?: "Centre request",
                subtitle = proposal?.let {
                    "${proposalKindLabel(it.kind)} · ${proposalStatusLabel(it.status)}"
                } ?: "Centre request",
                onBack = onBack,
                actions = {
                    TextButton(onClick = { viewModel.load(requestId) }) {
                        Text("Refresh")
                    }
                },
            )
        },
    ) { padding ->
        val proposal = state.proposal
        when {
            state.loading && proposal == null -> Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) {
                CircularProgressIndicator()
            }

            proposal == null -> Column(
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

            else -> LazyColumn(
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
                item(key = "proposal-header") {
                    AnitaCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                SectionLabel(proposalKindLabel(proposal.kind))
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = proposal.centreName(),
                                    style = MaterialTheme.typography.titleLarge,
                                )
                            }
                            val replaced = proposal.supersededByRequestId != null
                            StatusPill(
                                text = if (replaced) {
                                    "Resubmitted"
                                } else {
                                    proposalStatusLabel(proposal.status)
                                },
                                tone = if (replaced) {
                                    Tone.Info
                                } else {
                                    proposalTone(proposal.status)
                                },
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Submitted ${formatDate(proposal.createdAt).ifBlank { DETAIL_NONE }}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        proposal.decisionComment?.takeIf { it.isNotBlank() }?.let { comment ->
                            Spacer(Modifier.height(12.dp))
                            WarningBanner("Reviewer: “$comment”")
                        }
                    }
                }
                if (proposal.supersededByRequestId != null) {
                    item(key = "proposal-resubmitted") {
                        AnitaCard {
                            SectionLabel("Replaced")
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = "This request was resubmitted as a new request.",
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            Spacer(Modifier.height(10.dp))
                            PrimaryButton(
                                text = "Open new request",
                                onClick = {
                                    onOpenProposal(proposal.supersededByRequestId.orEmpty())
                                },
                            )
                        }
                    }
                }
                if (canEditAndResubmit(proposal)) {
                    item(key = "proposal-edit-resubmit") {
                        AnitaCard {
                            PrimaryButton(
                                text = "Edit and resubmit",
                                onClick = { onEditAndResubmit(proposal) },
                            )
                        }
                    }
                }
                if (state.error != null) {
                    item(key = "proposal-error") {
                        WarningBanner(state.error.orEmpty())
                    }
                }
                proposalDetailSections(proposal).forEach { section ->
                    item(key = "section-${section.title}") {
                        AnitaCard {
                            SectionLabel(section.title)
                            Spacer(Modifier.height(8.dp))
                            section.fields.forEachIndexed { index, field ->
                                if (index > 0) Spacer(Modifier.height(8.dp))
                                InfoRow(field.label, field.value)
                            }
                        }
                    }
                }
            }
        }
    }
}
