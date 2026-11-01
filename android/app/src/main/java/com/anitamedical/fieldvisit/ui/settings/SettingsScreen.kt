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
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.text.input.PasswordVisualTransformation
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
    var token by rememberSaveable(settings.token) { mutableStateOf(settings.token) }
    var showReset by rememberSaveable { mutableStateOf(false) }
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
                subtitle = "Connection, model, and device",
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
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SectionLabel("Extraction API")
                    when {
                        testState is ConnectionTest.Testing -> StatusPill("Testing", Tone.Info)
                        testState is ConnectionTest.Success -> StatusPill("Connected", Tone.Success)
                        testState is ConnectionTest.Failure -> StatusPill("Check failed", Tone.Danger)
                        else -> StatusPill("Not tested", Tone.Neutral)
                    }
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "The app sends OCR text to this endpoint. Paste the current Cloudflare tunnel URL whenever it changes.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(14.dp))
                AnitaTextField(
                    value = url,
                    onValueChange = { url = it },
                    label = "API base URL",
                    placeholder = "https://example.trycloudflare.com",
                    keyboardType = KeyboardType.Uri,
                    supportingText = "HTTPS only. No path, query, or trailing slash is needed.",
                )
                Spacer(Modifier.height(10.dp))
                AnitaTextField(
                    value = token,
                    onValueChange = { token = it },
                    label = "API token",
                    placeholder = "Pilot bearer token",
                    keyboardType = KeyboardType.Password,
                    supportingText = "Stored on this device and sent as a Bearer token.",
                    visualTransformation = PasswordVisualTransformation(),
                )
                if (hostWarning != null) {
                    Spacer(Modifier.height(10.dp))
                    WarningBanner(hostWarning)
                }
                Spacer(Modifier.height(14.dp))
                SecondaryButton(
                    text = if (testState is ConnectionTest.Testing) "Testing connection…" else "Test connection",
                    onClick = { viewModel.testConnection(url, token) },
                    enabled = testState !is ConnectionTest.Testing,
                )
                Spacer(Modifier.height(10.dp))
                PrimaryButton(
                    text = "Save changes",
                    onClick = { viewModel.save(url, token) },
                )
                Spacer(Modifier.height(6.dp))
                TextButton(
                    onClick = { showReset = true },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Reset to build default")
                }

                when (val state = testState) {
                    is ConnectionTest.Success -> {
                        Spacer(Modifier.height(10.dp))
                        StatusPill("Connected", Tone.Success)
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Model: ${state.health.model.ifBlank { "—" }}\n" +
                                "Prompt: ${state.health.promptVersion.ifBlank { "—" }}\n" +
                                "Structured mode: ${state.health.structuredMode.ifBlank { "—" }}",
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
                    text = "• The captured image stays on this device until the visit is synced.\n" +
                        "• Location is captured only when you tap “Use my location”.\n" +
                        "• Provider keys are held by the API, never in this app.\n" +
                        "• Customer records sync to your API when a connection is available.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            AnitaCard {
                SectionLabel("About")
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "Anita Field Visit ${BuildConfig.VERSION_NAME}\n" +
                        "Extraction contract v1.0\n" +
                        "Camera: on-device OCR (ML Kit)",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            Spacer(Modifier.height(12.dp))
        }
    }

    if (showReset) {
        AlertDialog(
            onDismissRequest = { showReset = false },
            title = { Text("Reset connection settings?") },
            text = {
                Text("The API URL and token return to the build defaults. Saved visits stay on this device.")
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        showReset = false
                        viewModel.reset()
                    },
                ) {
                    Text("Reset")
                }
            },
            dismissButton = {
                TextButton(onClick = { showReset = false }) {
                    Text("Cancel")
                }
            },
        )
    }
}
