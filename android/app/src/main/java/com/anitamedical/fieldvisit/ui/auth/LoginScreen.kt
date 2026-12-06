package com.anitamedical.fieldvisit.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.launch
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.BrandMark
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.WarningBanner

@Composable
fun LoginScreen(viewModel: LoginViewModel = viewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    Scaffold(containerColor = MaterialTheme.colorScheme.background) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 32.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.Start,
        ) {
            BrandMark(size = 52.dp)
            Spacer(Modifier.height(22.dp))
            Text(
                text = "Field service",
                style = MaterialTheme.typography.headlineLarge,
                color = MaterialTheme.colorScheme.onBackground,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = "Sign in with the account issued by your service manager.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(26.dp))

            AnitaCard {
                SectionLabel("Account")
                Spacer(Modifier.height(12.dp))
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    AnitaTextField(
                        value = state.phone,
                        onValueChange = viewModel::updatePhone,
                        label = "Phone number",
                        placeholder = "+91 98123 45678",
                        keyboardType = KeyboardType.Phone,
                    )
                    AnitaTextField(
                        value = state.password,
                        onValueChange = viewModel::updatePassword,
                        label = "Password",
                        keyboardType = KeyboardType.Password,
                        visualTransformation = PasswordVisualTransformation(),
                    )
                }
                if (state.error != null) {
                    Spacer(Modifier.height(12.dp))
                    WarningBanner(state.error.orEmpty())
                }
                Spacer(Modifier.height(16.dp))
                if (state.oidcEnabled) {
                    PrimaryButton(
                        text = "Sign in with identity provider",
                        onClick = {
                            scope.launch {
                                val url = viewModel.prepareOidcLogin()
                                if (url != null) {
                                    context.startActivity(
                                        android.content.Intent(
                                            android.content.Intent.ACTION_VIEW,
                                            android.net.Uri.parse(url),
                                        ),
                                    )
                                }
                            }
                        },
                        loading = state.loading,
                    )
                    Spacer(Modifier.height(10.dp))
                }
                PrimaryButton(
                    text = "Sign in",
                    onClick = viewModel::signIn,
                    loading = state.loading,
                )
            }

            Spacer(Modifier.height(16.dp))

            AnitaCard {
                SectionLabel("Server")
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Use the server URL provided by your administrator.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(10.dp))
                AnitaTextField(
                    value = state.serverUrl,
                    onValueChange = viewModel::updateServerUrl,
                    label = "Server URL",
                    placeholder = "https://api.example.com",
                    keyboardType = KeyboardType.Uri,
                )
            }
        }
    }
}
