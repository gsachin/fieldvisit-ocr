package com.anitamedical.fieldvisit

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import androidx.navigation.NavType
import com.anitamedical.fieldvisit.ui.capture.CaptureScreen
import com.anitamedical.fieldvisit.ui.capture.VisitDraftViewModel
import com.anitamedical.fieldvisit.ui.detail.VisitDetailScreen
import com.anitamedical.fieldvisit.ui.edit.EditVisitScreen
import com.anitamedical.fieldvisit.ui.home.HomeScreen
import com.anitamedical.fieldvisit.ui.review.ReviewScreen
import com.anitamedical.fieldvisit.ui.settings.SettingsScreen
import com.anitamedical.fieldvisit.ui.theme.AnitaTheme

class MainActivity : ComponentActivity() {
    private val draftViewModel: VisitDraftViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            AnitaTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                ) {
                    val navController = rememberNavController()
                    NavHost(
                        navController = navController,
                        startDestination = "home",
                    ) {
                        composable("home") {
                            HomeScreen(
                                onNewVisit = { navController.navigate("capture") },
                                onOpenVisit = { id -> navController.navigate("visit/$id") },
                                onSettings = { navController.navigate("settings") },
                            )
                        }
                        composable("capture") {
                            CaptureScreen(
                                draftViewModel = draftViewModel,
                                onBack = { navController.popBackStack() },
                                onReady = {
                                    navController.navigate("review") {
                                        launchSingleTop = true
                                    }
                                },
                            )
                        }
                        composable("review") {
                            ReviewScreen(
                                draftViewModel = draftViewModel,
                                onBack = {
                                    draftViewModel.clear()
                                    navController.popBackStack()
                                },
                                onSaved = {
                                    navController.navigate("home") {
                                        popUpTo("home") { inclusive = false }
                                        launchSingleTop = true
                                    }
                                },
                                onOpenSettings = { navController.navigate("settings") },
                            )
                        }
                        composable(
                            route = "visit/{id}",
                            arguments = listOf(navArgument("id") { type = NavType.StringType }),
                        ) { entry ->
                            val visitId = entry.arguments?.getString("id").orEmpty()
                            VisitDetailScreen(
                                visitId = visitId,
                                onBack = { navController.popBackStack() },
                                onEdit = {
                                    navController.navigate("visit/$visitId/edit")
                                },
                                onDeleted = {
                                    navController.navigate("home") {
                                        popUpTo("home") { inclusive = false }
                                        launchSingleTop = true
                                    }
                                },
                            )
                        }
                        composable(
                            route = "visit/{id}/edit",
                            arguments = listOf(navArgument("id") { type = NavType.StringType }),
                        ) { entry ->
                            EditVisitScreen(
                                visitId = entry.arguments?.getString("id").orEmpty(),
                                onBack = { navController.popBackStack() },
                                onSaved = { navController.popBackStack() },
                            )
                        }
                        composable("settings") {
                            SettingsScreen(onBack = { navController.popBackStack() })
                        }
                    }
                }
            }
        }
    }
}
