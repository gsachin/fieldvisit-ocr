package com.anitamedical.fieldvisit.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.anitamedical.fieldvisit.BuildConfig
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.util.EndpointValidator

@Composable
fun SettingsScreen(
    onBack: () -> Unit,
    viewModel: SettingsViewModel = viewModel(),
) {
    val settings by viewModel.settings.collectAsStateWithLifecycle()
    val testState by viewModel.test.collectAsStateWithLifecycle()
    val message by viewModel.message.collectAsStateWithLifecycle()

    var url by rememberSaveable(settings.baseUrl) { mutableStateOf(settings.baseUrl) }
    val snackbar = remember { SnackbarHostState() }
    val hostWarning = EndpointValidator.hostWarning(url)

    LaunchedEffect(message.text) {
        message.text?.let {
            snackbar.showSnackbar(it)
            viewModel.dismissMessage()
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "Settings",
                subtitle = "Account and server",
                onBack = onBack,
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            AnitaCard {
                SectionLabel("Signed in")
                Spacer(Modifier.height(8.dp))
                Text(
                    text = settings.name.ifBlank { "Field user" },
                    style = MaterialTheme.typography.titleMedium,
                )
                Text(
                    text = settings.phone,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (settings.roles.isNotBlank()) {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = settings.roles.split(",")
                            .filter { it.isNotBlank() }
                            .joinToString(" · ") { roleLabel(it.trim()) },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Spacer(Modifier.height(14.dp))
                SecondaryButton(
                    text = "Sign out",
                    onClick = viewModel::signOut,
                )
            }

            AnitaCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SectionLabel("Server")
                    when (testState) {
                        is ConnectionTest.Testing -> StatusPill("Testing", Tone.Info)
                        is ConnectionTest.Success -> StatusPill("Connected", Tone.Success)
                        is ConnectionTest.Failure -> StatusPill("Check failed", Tone.Danger)
                        else -> StatusPill("Not tested", Tone.Neutral)
                    }
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "The app sends centre photos and extracted fields to this server.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(14.dp))
                AnitaTextField(
                    value = url,
                    onValueChange = { url = it },
                    label = "Server URL",
                    placeholder = "https://api.example.com",
                    keyboardType = KeyboardType.Uri,
                    supportingText = "HTTPS only. No path, query, or trailing slash is needed.",
                )
                if (hostWarning != null) {
                    Spacer(Modifier.height(10.dp))
                    WarningBanner(hostWarning)
                }
                Spacer(Modifier.height(14.dp))
                SecondaryButton(
                    text = if (testState is ConnectionTest.Testing) {
                        "Testing connection…"
                    } else {
                        "Test connection"
                    },
                    onClick = { viewModel.testConnection(url) },
                    enabled = testState !is ConnectionTest.Testing,
                )
                Spacer(Modifier.height(10.dp))
                PrimaryButton(
                    text = "Save server URL",
                    onClick = { viewModel.saveEndpoint(url) },
                )
                Spacer(Modifier.height(6.dp))
                TextButton(
                    onClick = viewModel::resetEndpoint,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Reset to build default")
                }

                when (val state = testState) {
                    is ConnectionTest.Success -> {
                        Spacer(Modifier.height(10.dp))
                        Text(
                            text = "Connected to ${state.health.service.ifBlank { "the API" }}.\n" +
                                "Model: ${state.health.model.ifBlank { "—" }}\n" +
                                "Prompt: ${state.health.promptVersion.ifBlank { "—" }}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    is ConnectionTest.Failure -> {
                        Spacer(Modifier.height(10.dp))
                        WarningBanner(state.message)
                    }
                    else -> Unit
                }
            }

            AnitaCard {
                SectionLabel("Data handling")
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "• The captured photo is uploaded as evidence for the centre record.\n" +
                        "• Location is captured only when you tap “Use my location”.\n" +
                        "• The session token is stored on this device. Sign out to remove it.\n" +
                        "• Centre records sync to your server when a connection is available.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            AnitaCard {
                SectionLabel("About")
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "Anita Field Service ${BuildConfig.VERSION_NAME}\n" +
                        "API v1 · Android client",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            Spacer(Modifier.height(12.dp))
        }
    }
}

private fun roleLabel(role: String): String = when (role) {
    "field_visitor" -> "Field visitor"
    "reporting_manager" -> "Reporting manager"
    "master_data_admin" -> "Master data"
    "inventory_user" -> "Inventory"
    "website_admin" -> "Website"
    "system_admin" -> "System admin"
    else -> role
}
