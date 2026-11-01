package com.anitamedical.fieldvisit

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.anitamedical.fieldvisit.data.AppSettings
import com.anitamedical.fieldvisit.ui.auth.LoginScreen
import com.anitamedical.fieldvisit.ui.capture.CaptureScreen
import com.anitamedical.fieldvisit.ui.centre.CentreDraftViewModel
import com.anitamedical.fieldvisit.ui.centre.CentreReviewScreen
import com.anitamedical.fieldvisit.ui.home.FieldHomeScreen
import com.anitamedical.fieldvisit.ui.proposals.ProposalsScreen
import com.anitamedical.fieldvisit.ui.settings.SettingsScreen
import com.anitamedical.fieldvisit.ui.theme.AnitaTheme

class MainActivity : ComponentActivity() {
    private val draftViewModel: CentreDraftViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as AnitaApp).container
        setContent {
            AnitaTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                ) {
                    val settings by container.settingsRepository.settings
                        .collectAsStateWithLifecycle(initialValue = null)
                    when (val current = settings) {
                        null -> LoadingScreen()
                        else -> if (current.token.isBlank() || current.phone.isBlank()) {
                            LoginScreen()
                        } else {
                            FieldNavHost(
                                settings = current,
                                draftViewModel = draftViewModel,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LoadingScreen() {
    Box(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.Center,
    ) {
        CircularProgressIndicator()
    }
}

@Composable
private fun FieldNavHost(
    settings: AppSettings,
    draftViewModel: CentreDraftViewModel,
) {
    val navController = rememberNavController()
    val uiState by draftViewModel.uiState.collectAsStateWithLifecycle()

    NavHost(
        navController = navController,
        startDestination = "home",
    ) {
        composable("home") {
            FieldHomeScreen(
                name = settings.name.ifBlank { "Field team" },
                onNewCapture = { navController.navigate("capture") },
                onProposals = { navController.navigate("proposals") },
                onSettings = { navController.navigate("settings") },
            )
        }
        composable("capture") {
            CaptureScreen(
                processing = uiState.processing,
                stage = uiState.stage,
                ready = uiState.ready,
                message = uiState.message,
                onConsumeReady = draftViewModel::consumeReady,
                onImage = draftViewModel::process,
                onManualEntry = draftViewModel::startManual,
                onBack = { navController.popBackStack() },
                onReady = {
                    navController.navigate("centre-review") {
                        launchSingleTop = true
                    }
                },
            )
        }
        composable("centre-review") {
            CentreReviewScreen(
                draftViewModel = draftViewModel,
                onBack = { navController.popBackStack() },
                onDone = {
                    navController.navigate("home") {
                        popUpTo("home") { inclusive = false }
                        launchSingleTop = true
                    }
                },
            )
        }
        composable("proposals") {
            ProposalsScreen(
                onBack = { navController.popBackStack() },
                onNewCapture = { navController.navigate("capture") },
            )
        }
        composable("settings") {
            SettingsScreen(onBack = { navController.popBackStack() })
        }
    }
}
