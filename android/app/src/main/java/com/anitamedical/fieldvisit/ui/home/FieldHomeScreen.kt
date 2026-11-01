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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.BrandMark
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import java.util.Calendar

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FieldHomeScreen(
    name: String,
    onNewCapture: () -> Unit,
    onProposals: () -> Unit,
    onServiceVisit: () -> Unit,
    onTickets: () -> Unit,
    onSettings: () -> Unit,
) {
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
                                text = "Field service",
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
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 40.dp),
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
                        text = name.ifBlank { "Field team" },
                        style = MaterialTheme.typography.headlineMedium,
                    )
                }
            }

            item { HeroCard(onNewCapture) }

            item {
                AnitaCard {
                    SectionLabel("Installed equipment")
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Raise a service ticket against a machine at an approved centre.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(12.dp))
                    SecondaryButton(
                        text = "Start a service ticket",
                        onClick = onServiceVisit,
                    )
                    Spacer(Modifier.height(8.dp))
                    SecondaryButton(
                        text = "My tickets",
                        onClick = onTickets,
                    )
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Next")
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(
                        text = "My proposals",
                        onClick = onProposals,
                    )
                }
            }

            item {
                AnitaCard {
                    SectionLabel("How a visit works")
                    Spacer(Modifier.height(12.dp))
                    StepRow("1", "Photograph the centre", "Signboard, letterhead or service form.")
                    Spacer(Modifier.height(12.dp))
                    StepRow("2", "Confirm the details", "The app reads the photo. You correct anything that is wrong.")
                    Spacer(Modifier.height(12.dp))
                    StepRow("3", "Send for approval", "The master-data team compares it with the existing master.")
                }
            }
        }
    }
}

@Composable
private fun HeroCard(onNewCapture: () -> Unit) {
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
            Text(
                text = "NEW CENTRE",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.8f),
            )
            Spacer(Modifier.height(14.dp))
            Text(
                text = "Photograph the centre.\nConfirm the record.",
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onPrimary,
                fontWeight = FontWeight.SemiBold,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = "On-device OCR reads the sign. You check the fields before the master-data team reviews the request.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.84f),
            )
            Spacer(Modifier.height(18.dp))
            Button(
                onClick = onNewCapture,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
                shape = MaterialTheme.shapes.medium,
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.onPrimary,
                    contentColor = MaterialTheme.colorScheme.primary,
                ),
            ) {
                Text(
                    text = "Capture a centre",
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }
    }
}

@Composable
private fun StepRow(number: String, title: String, body: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(
            text = number,
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.primary,
            modifier = Modifier.padding(top = 2.dp),
        )
        Column {
            Text(text = title, style = MaterialTheme.typography.titleSmall)
            Text(
                text = body,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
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
