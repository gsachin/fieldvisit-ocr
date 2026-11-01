package com.anitamedical.fieldvisit.ui.proposals

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.anitamedical.fieldvisit.data.ProposalOut
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.EmptyState
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

@Composable
fun ProposalsScreen(
    onBack: () -> Unit,
    onNewCapture: () -> Unit,
    viewModel: ProposalsViewModel = viewModel(),
) {
    val state by viewModel.state.collectAsStateWithLifecycle()

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "My proposals",
                subtitle = "Centre requests you have sent",
                onBack = onBack,
                actions = {
                    TextButton(onClick = viewModel::refresh) {
                        Text("Refresh")
                    }
                },
            )
        },
    ) { padding ->
        when {
            state.loading && state.items.isEmpty() -> {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    CircularProgressIndicator()
                }
            }

            state.error != null && state.items.isEmpty() -> {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding)
                        .padding(20.dp),
                ) {
                    WarningBanner(state.error.orEmpty())
                    Spacer(Modifier.height(12.dp))
                    TextButton(onClick = viewModel::refresh) {
                        Text("Try again")
                    }
                }
            }

            state.items.isEmpty() -> {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding)
                        .padding(20.dp),
                ) {
                    AnitaCard(contentPadding = PaddingValues(0.dp)) {
                        EmptyState(
                            title = "No proposals yet",
                            body = "Capture a centre and send it for approval. It will appear here.",
                            actionLabel = "Capture a centre",
                            onAction = onNewCapture,
                        )
                    }
                }
            }

            else -> {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding),
                    contentPadding = PaddingValues(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (state.error != null) {
                        item {
                            WarningBanner(state.error.orEmpty())
                        }
                    }
                    items(state.items, key = { it.id }) { proposal ->
                        ProposalCard(proposal)
                    }
                }
            }
        }
    }
}

@Composable
private fun ProposalCard(proposal: ProposalOut) {
    AnitaCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = if (proposal.kind == "create") "New centre" else "Update",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            StatusPill(
                proposal.status.replaceFirstChar { it.uppercase() },
                toneFor(proposal.status),
            )
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = proposal.centreName(),
            style = MaterialTheme.typography.titleMedium,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = formatDate(proposal.createdAt),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        proposal.decisionComment?.let { comment ->
            Spacer(Modifier.height(8.dp))
            Text(
                text = comment,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

private fun toneFor(status: String): Tone = when (status) {
    "approved" -> Tone.Success
    "rejected" -> Tone.Danger
    "returned" -> Tone.Neutral
    else -> Tone.Warning
}

private fun formatDate(value: String): String {
    if (value.isBlank()) return ""
    val instant = runCatching { OffsetDateTime.parse(value).toInstant() }.getOrNull()
        ?: runCatching {
            LocalDateTime.parse(value).toInstant(ZoneOffset.UTC)
        }.getOrNull()
        ?: return value
    return instant
        .atZone(ZoneId.systemDefault())
        .format(DateTimeFormatter.ofPattern("d MMM yyyy, h:mm a"))
}
