package com.anitamedical.fieldvisit.ui.home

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.anitamedical.fieldvisit.db.VisitEntity
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.BrandMark
import com.anitamedical.fieldvisit.ui.components.EmptyState
import com.anitamedical.fieldvisit.ui.components.MetricTile
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.VisitListItem
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import java.util.Calendar

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    onNewVisit: () -> Unit,
    onOpenVisit: (String) -> Unit,
    onSettings: () -> Unit,
    viewModel: HomeViewModel = viewModel(),
) {
    val visits by viewModel.visits.collectAsStateWithLifecycle()
    val todayCount by viewModel.todayCount.collectAsStateWithLifecycle()
    val pendingCount by viewModel.pendingCount.collectAsStateWithLifecycle()

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        BrandMark()
                        Column {
                            Text(
                                text = "Anita Medical",
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Text(
                                text = "Field visits",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                },
                actions = {
                    IconButton(onClick = onSettings) {
                        Icon(
                            imageVector = Icons.Filled.Settings,
                            contentDescription = "Settings",
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                ),
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = onNewVisit,
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
                icon = { Icon(Icons.Filled.Add, contentDescription = null) },
                text = { Text("New visit") },
            )
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 110.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item {
                Column {
                    Text(
                        text = greeting(),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        text = "Ready for the next conversation?",
                        style = MaterialTheme.typography.headlineMedium,
                    )
                }
            }

            item { HeroCard(onNewVisit) }

            item {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    MetricTile(
                        label = "Visits today",
                        value = todayCount.toString(),
                        hint = "Saved on this device",
                        modifier = Modifier.weight(1f),
                    )
                    MetricTile(
                        label = "Pending sync",
                        value = pendingCount.toString(),
                        hint = if (pendingCount == 0) "All caught up" else "Uploads when online",
                        modifier = Modifier.weight(1f),
                    )
                }
            }

            if (pendingCount > 0) {
                item {
                    WarningBanner(
                        text = "$pendingCount visit${if (pendingCount == 1) "" else "s"} " +
                            "saved locally and waiting to sync. You can keep working offline.",
                    )
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SectionLabel("Recent visits")
                    if (visits.isNotEmpty()) {
                        StatusPill("${visits.size} total", Tone.Neutral)
                    }
                }
            }

            if (visits.isEmpty()) {
                item {
                    AnitaCard(contentPadding = PaddingValues(0.dp)) {
                        EmptyState(
                            title = "No visits yet",
                            body = "Capture a visiting card and the customer details will be ready to review.",
                            actionLabel = "Start a visit",
                            onAction = onNewVisit,
                        )
                    }
                }
            } else {
                items(visits, key = { it.id }) { visit ->
                    VisitListItem(
                        visit = visit,
                        onClick = { onOpenVisit(visit.id) },
                    )
                }
            }
        }
    }
}

@Composable
private fun HeroCard(onNewVisit: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(
                brush = Brush.linearGradient(
                    colors = listOf(
                        MaterialTheme.colorScheme.primary,
                        MaterialTheme.colorScheme.secondary,
                    ),
                ),
                shape = RoundedCornerShape(24.dp),
            )
            .padding(22.dp),
    ) {
        Column {
            StatusPill("Field capture", Tone.Info)
            Spacer(Modifier.height(18.dp))
            Text(
                text = "A clean card.\nA complete record.",
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onPrimary,
                fontWeight = FontWeight.SemiBold,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = "Photograph the card, review the extracted fields, and attach your location in one visit.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.82f),
            )
            Spacer(Modifier.height(18.dp))
            Button(
                onClick = onNewVisit,
                shape = MaterialTheme.shapes.medium,
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.onPrimary,
                    contentColor = MaterialTheme.colorScheme.primary,
                ),
            ) {
                Text("Start a visit")
            }
        }
    }
}

private fun greeting(): String {
    val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    return when (hour) {
        in 5..11 -> "Good morning"
        in 12..16 -> "Good afternoon"
        in 17..20 -> "Good evening"
        else -> "Working late"
    }
}

@Suppress("unused")
private fun previewVisit(): VisitEntity = VisitEntity(
    id = "preview",
    name = "Rahul Sharma",
    designation = "Sales Manager",
    phoneNumber = "+91 98765 43210",
)
