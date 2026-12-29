package com.anitamedical.fieldvisit

import android.content.Intent
import android.net.Uri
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
import com.anitamedical.fieldvisit.ui.commercial.CommercialViewModel
import com.anitamedical.fieldvisit.ui.commercial.PurchaseOrderDetailScreen
import com.anitamedical.fieldvisit.ui.commercial.PurchaseOrderFormScreen
import com.anitamedical.fieldvisit.ui.commercial.QuotationDetailScreen
import com.anitamedical.fieldvisit.ui.commercial.QuotationFormScreen
import com.anitamedical.fieldvisit.ui.commercial.TicketQuotationsScreen
import com.anitamedical.fieldvisit.ui.completion.CompletionScreen
import com.anitamedical.fieldvisit.ui.completion.CompletionViewModel
import com.anitamedical.fieldvisit.ui.equipment.EquipmentDraftViewModel
import com.anitamedical.fieldvisit.ui.home.FieldHomeScreen
import com.anitamedical.fieldvisit.ui.inventory.MaterialScreen
import com.anitamedical.fieldvisit.ui.inventory.MaterialViewModel
import com.anitamedical.fieldvisit.ui.proposals.ProposalDetailScreen
import com.anitamedical.fieldvisit.ui.proposals.ProposalUpdateResubmitScreen
import com.anitamedical.fieldvisit.ui.proposals.ProposalsScreen
import com.anitamedical.fieldvisit.ui.report.ServiceReportScreen
import com.anitamedical.fieldvisit.ui.report.ServiceReportViewModel
import com.anitamedical.fieldvisit.ui.service.EquipmentReviewScreen
import com.anitamedical.fieldvisit.ui.service.NO_EQUIPMENT
import com.anitamedical.fieldvisit.ui.service.NewTicketScreen
import com.anitamedical.fieldvisit.ui.service.ServiceCentreScreen
import com.anitamedical.fieldvisit.ui.service.ServiceCentreSearchScreen
import com.anitamedical.fieldvisit.ui.service.ServiceViewModel
import com.anitamedical.fieldvisit.ui.service.TicketDetailScreen
import com.anitamedical.fieldvisit.ui.service.TicketsScreen
import com.anitamedical.fieldvisit.ui.service.rolesIncludeApprover
import com.anitamedical.fieldvisit.ui.settings.SettingsScreen
import com.anitamedical.fieldvisit.core.ui.theme.AnitaTheme

class MainActivity : ComponentActivity() {
    private val draftViewModel: CentreDraftViewModel by viewModels()
    private val equipmentDraftViewModel: EquipmentDraftViewModel by viewModels()
    private val serviceViewModel: ServiceViewModel by viewModels()
    private val materialViewModel: MaterialViewModel by viewModels()
    private val completionViewModel: CompletionViewModel by viewModels()
    private val serviceReportViewModel: ServiceReportViewModel by viewModels()
    private val commercialViewModel: CommercialViewModel by viewModels()

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleOidcRedirect(intent)
    }

    /** OIDC browser-flow return: anita://auth/callback?code=...&state=... */
    private fun handleOidcRedirect(intent: Intent?) {
        val uri: Uri = intent?.data ?: return
        if (uri.scheme != "anita" || uri.host != "auth") return
        val code = uri.getQueryParameter("code").orEmpty()
        val state = uri.getQueryParameter("state").orEmpty()
        val container = (application as AnitaApp).container
        container.oidcRedirects.tryEmit(code to state)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as AnitaApp).container
        handleOidcRedirect(intent)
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
                                equipmentDraftViewModel = equipmentDraftViewModel,
                                serviceViewModel = serviceViewModel,
                                materialViewModel = materialViewModel,
                                completionViewModel = completionViewModel,
                                serviceReportViewModel = serviceReportViewModel,
                                commercialViewModel = commercialViewModel,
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
    equipmentDraftViewModel: EquipmentDraftViewModel,
    serviceViewModel: ServiceViewModel,
    materialViewModel: MaterialViewModel,
    completionViewModel: CompletionViewModel,
    serviceReportViewModel: ServiceReportViewModel,
    commercialViewModel: CommercialViewModel,
) {
    val navController = rememberNavController()
    val uiState by draftViewModel.uiState.collectAsStateWithLifecycle()
    val equipmentUiState by equipmentDraftViewModel.uiState.collectAsStateWithLifecycle()
    val isApprover = rolesIncludeApprover(settings.roles)

    NavHost(
        navController = navController,
        startDestination = "home",
    ) {
        composable("home") {
            FieldHomeScreen(
                name = settings.name.ifBlank { "Field team" },
                onNewCapture = { navController.navigate("capture") },
                onProposals = { navController.navigate("proposals") },
                onServiceVisit = { navController.navigate("service-centres") },
                onTickets = { navController.navigate("tickets") },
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
                onOpenProposal = { proposalId ->
                    navController.navigate("proposal/$proposalId")
                },
            )
        }
        composable("proposal/{proposalId}") { backStackEntry ->
            val proposalId = backStackEntry.arguments?.getString("proposalId").orEmpty()
            ProposalDetailScreen(
                requestId = proposalId,
                onBack = { navController.popBackStack() },
                onEditAndResubmit = { proposal ->
                    if (proposal.kind == "update") {
                        navController.navigate("proposal/${proposal.id}/edit")
                    } else {
                        draftViewModel.prepareResubmitCreate(proposal)
                        navController.navigate("centre-review")
                    }
                },
                onOpenProposal = { newProposalId ->
                    navController.navigate("proposal/$newProposalId")
                },
            )
        }
        composable("proposal/{proposalId}/edit") { backStackEntry ->
            val proposalId = backStackEntry.arguments?.getString("proposalId").orEmpty()
            ProposalUpdateResubmitScreen(
                requestId = proposalId,
                onBack = { navController.popBackStack() },
                onResubmitted = { newProposalId ->
                    navController.navigate("proposal/$newProposalId") {
                        popUpTo("proposal/$proposalId/edit") { inclusive = true }
                    }
                },
            )
        }
        composable("service-centres") {
            ServiceCentreSearchScreen(
                onBack = { navController.popBackStack() },
                onOpenCentre = { centreId ->
                    navController.navigate("service-centre/$centreId")
                },
                viewModel = serviceViewModel,
            )
        }
        composable("service-centre/{centreId}") { backStackEntry ->
            val centreId = backStackEntry.arguments?.getString("centreId").orEmpty()
            ServiceCentreScreen(
                centreId = centreId,
                onBack = { navController.popBackStack() },
                onAddEquipment = {
                    equipmentDraftViewModel.clear()
                    navController.navigate("nameplate-capture/$centreId")
                },
                onStartTicket = { equipmentId ->
                    navController.navigate("new-ticket/$centreId/$equipmentId")
                },
                viewModel = serviceViewModel,
            )
        }
        composable("nameplate-capture/{centreId}") { backStackEntry ->
            val centreId = backStackEntry.arguments?.getString("centreId").orEmpty()
            CaptureScreen(
                processing = equipmentUiState.processing,
                stage = equipmentUiState.stage,
                ready = equipmentUiState.ready,
                message = equipmentUiState.message,
                onConsumeReady = equipmentDraftViewModel::consumeReady,
                onImage = equipmentDraftViewModel::process,
                onManualEntry = equipmentDraftViewModel::startManual,
                onBack = { navController.popBackStack() },
                onReady = {
                    navController.navigate("equipment-review/$centreId") {
                        launchSingleTop = true
                    }
                },
                title = "Capture nameplate",
                subtitle = "Serial tag or manufacturer plate",
                frameLabel = "NAMEPLATE",
                frameTitle = "Place the nameplate inside the frame",
                frameBody = "Keep the make, model and serial number readable.",
            )
        }
        composable("equipment-review/{centreId}") { backStackEntry ->
            val centreId = backStackEntry.arguments?.getString("centreId").orEmpty()
            EquipmentReviewScreen(
                centreId = centreId,
                draftViewModel = equipmentDraftViewModel,
                serviceViewModel = serviceViewModel,
                onBack = { navController.popBackStack() },
                onSaved = {
                    equipmentDraftViewModel.clear()
                    serviceViewModel.loadCentre(centreId)
                    navController.popBackStack(
                        route = "service-centre/$centreId",
                        inclusive = false,
                    )
                },
            )
        }
        composable("new-ticket/{centreId}/{equipmentId}") { backStackEntry ->
            val centreId = backStackEntry.arguments?.getString("centreId").orEmpty()
            val equipmentArg = backStackEntry.arguments?.getString("equipmentId").orEmpty()
            NewTicketScreen(
                centreId = centreId,
                equipmentId = equipmentArg.takeIf { it != NO_EQUIPMENT },
                onBack = { navController.popBackStack() },
                onCreated = { ticketId ->
                    navController.navigate("ticket/$ticketId") {
                        popUpTo("service-centre/$centreId") { inclusive = false }
                        launchSingleTop = true
                    }
                },
                viewModel = serviceViewModel,
            )
        }
        composable("tickets") {
            TicketsScreen(
                isApprover = isApprover,
                onBack = { navController.popBackStack() },
                onOpenTicket = { ticketId ->
                    navController.navigate("ticket/$ticketId")
                },
                viewModel = serviceViewModel,
            )
        }
        composable("ticket/{ticketId}") { backStackEntry ->
            val ticketId = backStackEntry.arguments?.getString("ticketId").orEmpty()
            TicketDetailScreen(
                ticketId = ticketId,
                isApprover = isApprover,
                onBack = { navController.popBackStack() },
                onAddMaterial = {
                    navController.navigate("ticket/$ticketId/material")
                },
                onCompleteVisit = {
                    navController.navigate("ticket/$ticketId/complete")
                },
                onViewServiceReport = {
                    navController.navigate("ticket/$ticketId/service-report")
                },
                onOpenQuotations = {
                    navController.navigate("ticket/$ticketId/quotations")
                },
                viewModel = serviceViewModel,
            )
        }
        composable("ticket/{ticketId}/quotations") { backStackEntry ->
            val ticketId = backStackEntry.arguments?.getString("ticketId").orEmpty()
            TicketQuotationsScreen(
                ticketId = ticketId,
                viewModel = commercialViewModel,
                onBack = { navController.popBackStack() },
                onNewQuotation = {
                    navController.navigate("ticket/$ticketId/quotations/new")
                },
                onOpenQuotation = { quotationId ->
                    navController.navigate("quotation/$quotationId")
                },
            )
        }
        composable("ticket/{ticketId}/quotations/new") { backStackEntry ->
            val ticketId = backStackEntry.arguments?.getString("ticketId").orEmpty()
            QuotationFormScreen(
                ticketId = ticketId,
                quotationId = null,
                rolesCsv = settings.roles,
                viewModel = commercialViewModel,
                onBack = { navController.popBackStack() },
                onSaved = { quotationId ->
                    navController.navigate("quotation/$quotationId") {
                        popUpTo("ticket/$ticketId/quotations") { inclusive = false }
                        launchSingleTop = true
                    }
                },
            )
        }
        composable("quotation/{quotationId}") { backStackEntry ->
            val quotationId = backStackEntry.arguments?.getString("quotationId").orEmpty()
            QuotationDetailScreen(
                quotationId = quotationId,
                viewModel = commercialViewModel,
                onBack = { navController.popBackStack() },
                onEdit = { id ->
                    navController.navigate("quotation/$id/edit")
                },
                onCapturePurchaseOrder = { id ->
                    navController.navigate("quotation/$id/purchase-order/new")
                },
                onViewPurchaseOrder = { poId ->
                    navController.navigate("purchase-order/$poId")
                },
                onAmended = { newId ->
                    navController.navigate("quotation/$newId") {
                        popUpTo("quotation/$quotationId") { inclusive = true }
                        launchSingleTop = true
                    }
                },
            )
        }
        composable("quotation/{quotationId}/edit") { backStackEntry ->
            val quotationId = backStackEntry.arguments?.getString("quotationId").orEmpty()
            QuotationFormScreen(
                ticketId = null,
                quotationId = quotationId,
                rolesCsv = settings.roles,
                viewModel = commercialViewModel,
                onBack = { navController.popBackStack() },
                onSaved = {
                    navController.popBackStack()
                },
            )
        }
        composable("quotation/{quotationId}/purchase-order/new") { backStackEntry ->
            val quotationId = backStackEntry.arguments?.getString("quotationId").orEmpty()
            PurchaseOrderFormScreen(
                quotationId = quotationId,
                viewModel = commercialViewModel,
                onBack = { navController.popBackStack() },
                onCreated = { poId ->
                    navController.navigate("purchase-order/$poId") {
                        popUpTo("quotation/$quotationId") { inclusive = false }
                        launchSingleTop = true
                    }
                },
            )
        }
        composable("purchase-order/{poId}") { backStackEntry ->
            val poId = backStackEntry.arguments?.getString("poId").orEmpty()
            PurchaseOrderDetailScreen(
                poId = poId,
                viewModel = commercialViewModel,
                onBack = { navController.popBackStack() },
            )
        }
        composable("ticket/{ticketId}/service-report") { backStackEntry ->
            val ticketId = backStackEntry.arguments?.getString("ticketId").orEmpty()
            ServiceReportScreen(
                ticketId = ticketId,
                viewModel = serviceReportViewModel,
                onBack = { navController.popBackStack() },
            )
        }
        composable("ticket/{ticketId}/material") { backStackEntry ->
            val ticketId = backStackEntry.arguments?.getString("ticketId").orEmpty()
            MaterialScreen(
                ticketId = ticketId,
                viewModel = materialViewModel,
                onBack = { navController.popBackStack() },
                onSaved = {
                    serviceViewModel.loadTicket(ticketId)
                    navController.popBackStack()
                },
            )
        }
        composable("ticket/{ticketId}/complete") { backStackEntry ->
            val ticketId = backStackEntry.arguments?.getString("ticketId").orEmpty()
            CompletionScreen(
                ticketId = ticketId,
                viewModel = completionViewModel,
                onBack = { navController.popBackStack() },
                onCompleted = {
                    serviceViewModel.loadTicket(ticketId)
                    navController.popBackStack()
                },
            )
        }
        composable("settings") {
            SettingsScreen(onBack = { navController.popBackStack() })
        }
    }
}
