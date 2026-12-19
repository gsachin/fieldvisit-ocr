package com.anitamedical.fieldvisit.ui.service

import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.anitamedical.fieldvisit.data.CentreOut
import com.anitamedical.fieldvisit.data.EquipmentOut
import com.anitamedical.fieldvisit.data.MaterialTxnOut
import com.anitamedical.fieldvisit.data.TicketEventOut
import com.anitamedical.fieldvisit.data.TicketOut
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.EmptyState
import com.anitamedical.fieldvisit.ui.components.InfoRow
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.ui.equipment.EquipmentDraftViewModel
import com.anitamedical.fieldvisit.ui.equipment.EquipmentForm
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

const val NO_EQUIPMENT = "none"

@Composable
fun ServiceCentreSearchScreen(
    onBack: () -> Unit,
    onOpenCentre: (String) -> Unit,
    viewModel: ServiceViewModel,
) {
    val state by viewModel.centres.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf(state.query) }

    LaunchedEffect(Unit) {
        if (state.items.isEmpty()) viewModel.searchCentres(query)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "Service visit",
                subtitle = "Choose an approved centre",
                onBack = onBack,
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AnitaTextField(
                    value = query,
                    onValueChange = { query = it },
                    label = "Search centre",
                    modifier = Modifier.weight(1f),
                    placeholder = "Name, phone or town",
                )
                Button(
                    onClick = { viewModel.searchCentres(query) },
                    modifier = Modifier.height(56.dp),
                ) {
                    Text("Search")
                }
            }

            when {
                state.loading && state.items.isEmpty() -> CenteredSpinner()
                state.error != null && state.items.isEmpty() -> ErrorBlock(
                    message = state.error.orEmpty(),
                    onRetry = { viewModel.searchCentres(query) },
                )
                state.items.isEmpty() -> Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = "No approved centres matched. Try another name, or ask the master-data team to approve the centre first.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                else -> LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 20.dp, end = 20.dp, bottom = 32.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (state.error != null) {
                        item { WarningBanner(state.error.orEmpty()) }
                    }
                    items(state.items, key = { it.id }) { centre ->
                        CentreCard(centre, onClick = { onOpenCentre(centre.id) })
                    }
                }
            }
        }
    }
}

@Composable
private fun CentreCard(centre: CentreOut, onClick: () -> Unit) {
    AnitaCard(modifier = Modifier.clickable(onClick = onClick)) {
        Text(
            text = centre.centreName,
            style = MaterialTheme.typography.titleMedium,
        )
        if (centre.addressSummary().isNotBlank()) {
            Spacer(Modifier.height(4.dp))
            Text(
                text = centre.addressSummary(),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (centre.phones.isNotEmpty()) {
            Spacer(Modifier.height(8.dp))
            Text(
                text = centre.phones.joinToString(" · "),
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

@Composable
fun ServiceCentreScreen(
    centreId: String,
    onBack: () -> Unit,
    onAddEquipment: () -> Unit,
    onStartTicket: (String) -> Unit,
    viewModel: ServiceViewModel,
) {
    val state by viewModel.centreDetail.collectAsStateWithLifecycle()

    LaunchedEffect(centreId) { viewModel.loadCentre(centreId) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = state.centre?.centreName ?: "Centre",
                subtitle = state.centre?.addressSummary()?.ifBlank { "Installed equipment" },
                onBack = onBack,
                actions = {
                    TextButton(onClick = { viewModel.loadCentre(centreId) }) {
                        Text("Refresh")
                    }
                },
            )
        },
    ) { padding ->
        val centre = state.centre
        when {
            state.loading && centre == null -> CenteredSpinner(Modifier.padding(padding))
            centre == null -> ErrorBlock(
                message = state.error ?: "The centre could not be loaded.",
                onRetry = { viewModel.loadCentre(centreId) },
                modifier = Modifier.padding(padding),
            )
            else -> LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    AnitaCard {
                        SectionLabel("Approved centre")
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = centre.centreName,
                            style = MaterialTheme.typography.titleLarge,
                        )
                        if (centre.addressSummary().isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = centre.addressSummary(),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (centre.phones.isNotEmpty()) {
                            Spacer(Modifier.height(6.dp))
                            Text(centre.phones.joinToString(" · "))
                        }
                        if (centre.services.isNotEmpty()) {
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = centre.services.joinToString(" · "),
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }

                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        SectionLabel("Installed equipment")
                        TextButton(onClick = onAddEquipment) {
                            Text("Add equipment")
                        }
                    }
                }

                if (state.error != null) {
                    item { WarningBanner(state.error.orEmpty()) }
                }

                if (state.equipment.isEmpty()) {
                    item {
                        AnitaCard {
                            EmptyState(
                                title = "No equipment recorded",
                                body = "Photograph the nameplate to add the first machine at this centre.",
                                actionLabel = "Add equipment",
                                onAction = onAddEquipment,
                            )
                        }
                    }
                } else {
                    items(state.equipment, key = { it.id }) { equipment ->
                        EquipmentCard(
                            equipment = equipment,
                            onStartTicket = { onStartTicket(equipment.id) },
                        )
                    }
                }

                item {
                    SecondaryButton(
                        text = "Create a ticket without equipment",
                        onClick = { onStartTicket(NO_EQUIPMENT) },
                    )
                }
            }
        }
    }
}

@Composable
private fun EquipmentCard(equipment: EquipmentOut, onStartTicket: () -> Unit) {
    AnitaCard {
        Text(
            text = equipment.modelName ?: equipment.modelText ?: "Equipment",
            style = MaterialTheme.typography.titleMedium,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = listOfNotNull(
                equipment.make,
                equipment.serialNumber?.let { "S/N $it" },
                equipment.assetRef?.let { "Asset $it" },
            ).joinToString(" · ").ifBlank { "No nameplate details" },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (equipment.modelReviewState == "pending") {
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Model pending review",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.tertiary,
            )
        }
        Spacer(Modifier.height(10.dp))
        SecondaryButton(text = "Start service ticket", onClick = onStartTicket)
    }
}

@Composable
fun EquipmentReviewScreen(
    centreId: String,
    draftViewModel: EquipmentDraftViewModel,
    serviceViewModel: ServiceViewModel,
    onBack: () -> Unit,
    onSaved: () -> Unit,
) {
    val draft by draftViewModel.draft.collectAsStateWithLifecycle()
    val saveState by serviceViewModel.equipmentSave.collectAsStateWithLifecycle()
    val modelState by serviceViewModel.models.collectAsStateWithLifecycle()
    var form by remember(draft.extraction, draft.nameplateAttachmentId) {
        mutableStateOf(
            EquipmentForm.from(
                draft.extraction,
                nameplateAttachmentId = draft.nameplateAttachmentId,
            ),
        )
    }
    var modelQuery by rememberSaveable { mutableStateOf("") }

    LaunchedEffect(Unit) { serviceViewModel.clearEquipmentError() }
    LaunchedEffect(saveState.saved?.id) {
        if (saveState.saved != null) {
            serviceViewModel.consumeSavedEquipment()
            onSaved()
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "Confirm equipment",
                subtitle = "Check the nameplate before saving",
                onBack = onBack,
            )
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (draft.warnings.isNotEmpty()) {
                item { WarningBanner(draft.warnings.joinToString("\n")) }
            }
            if (draft.submissionId == null) {
                item {
                    WarningBanner("The nameplate submission is missing. Capture the photo again.")
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Nameplate")
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = form.make,
                        onValueChange = { form = form.copy(make = it) },
                        label = "Make",
                    )
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = form.modelText,
                        onValueChange = { form = form.editModelText(it) },
                        label = "Model",
                        supportingText = if (form.modelId != null) {
                            "Matched to ${form.modelDisplay}"
                        } else {
                            "Choose a model below or type the printed model."
                        },
                    )
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = form.serialNumber,
                        onValueChange = { form = form.copy(serialNumber = it) },
                        label = "Serial number",
                    )
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = form.assetRef,
                        onValueChange = { form = form.copy(assetRef = it) },
                        label = "Asset reference (optional)",
                    )
                    draft.extraction.equipmentType?.let { type ->
                        Spacer(Modifier.height(12.dp))
                        InfoRow("Equipment type from the photo", type)
                    }
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Approved model master")
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        AnitaTextField(
                            value = modelQuery,
                            onValueChange = {
                                modelQuery = it
                                if (it.isBlank()) serviceViewModel.clearModelSearch()
                            },
                            label = "Search models",
                            modifier = Modifier.weight(1f),
                            placeholder = "Name or product code",
                        )
                        Button(
                            onClick = { serviceViewModel.searchModels(modelQuery) },
                            modifier = Modifier.height(56.dp),
                        ) {
                            Text("Find")
                        }
                    }
                    when {
                        modelState.loading -> {
                            Spacer(Modifier.height(10.dp))
                            CircularProgressIndicator(modifier = Modifier.size(22.dp))
                        }
                        modelState.error != null -> {
                            Spacer(Modifier.height(10.dp))
                            WarningBanner(modelState.error.orEmpty())
                        }
                        modelState.items.isNotEmpty() -> {
                            Spacer(Modifier.height(10.dp))
                            modelState.items.forEach { model ->
                                TextButton(
                                    onClick = {
                                        form = form.selectModel(model)
                                        modelQuery = ""
                                        serviceViewModel.clearModelSearch()
                                    },
                                ) {
                                    Text(
                                        text = listOfNotNull(
                                            model.name,
                                            model.brand,
                                            model.productCode,
                                        ).joinToString(" · "),
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                            }
                        }
                    }
                }
            }

            item {
                val missing = form.missingFields()
                if (missing.isNotEmpty()) {
                    WarningBanner("Enter ${missing.joinToString(", ")} before saving.")
                }
            }

            saveState.error?.let { message ->
                item { WarningBanner(message) }
            }

            item {
                PrimaryButton(
                    text = "Save equipment",
                    onClick = { serviceViewModel.saveEquipment(centreId, form) },
                    enabled = draft.submissionId != null,
                    loading = saveState.saving,
                )
            }
        }
    }
}

@Composable
fun NewTicketScreen(
    centreId: String,
    equipmentId: String?,
    onBack: () -> Unit,
    onCreated: (String) -> Unit,
    viewModel: ServiceViewModel,
) {
    val detail by viewModel.centreDetail.collectAsStateWithLifecycle()
    val typesState by viewModel.serviceTypes.collectAsStateWithLifecycle()
    val createState by viewModel.ticketCreate.collectAsStateWithLifecycle()
    val location by viewModel.location.collectAsStateWithLifecycle()
    var summary by rememberSaveable { mutableStateOf("") }
    var selectedTypeId by rememberSaveable { mutableStateOf("") }

    LaunchedEffect(Unit) {
        viewModel.loadCentre(centreId)
        viewModel.loadServiceTypes()
        viewModel.clearTicketCreateError()
    }
    LaunchedEffect(typesState.items) {
        if (selectedTypeId.isBlank()) {
            selectedTypeId = typesState.items.firstOrNull { it.code == "amc" }?.id
                ?: typesState.items.firstOrNull()?.id
                ?: ""
        }
    }
    LaunchedEffect(createState.created?.id) {
        createState.created?.let {
            viewModel.consumeCreatedTicket()
            onCreated(it.id)
        }
    }

    val equipment = detail.equipment.firstOrNull { it.id == equipmentId }
    val selectedType = typesState.items.firstOrNull { it.id == selectedTypeId }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "New service ticket",
                subtitle = detail.centre?.centreName,
                onBack = onBack,
            )
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                AnitaCard {
                    SectionLabel("Visit")
                    Spacer(Modifier.height(8.dp))
                    InfoRow("Centre", detail.centre?.centreName ?: "Loading…")
                    if (equipment != null) {
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Equipment", equipment.label())
                    } else {
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Equipment", "No equipment selected")
                    }
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Service purpose")
                    Spacer(Modifier.height(8.dp))
                    if (typesState.loading) {
                        CircularProgressIndicator(modifier = Modifier.size(22.dp))
                    } else if (typesState.error != null) {
                        WarningBanner(typesState.error.orEmpty())
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            typesState.items.forEach { type ->
                                FilterChip(
                                    selected = type.id == selectedTypeId,
                                    onClick = { selectedTypeId = type.id },
                                    label = { Text(type.label) },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                        selectedType?.let {
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = if (it.requiresApproval) {
                                    "This purpose needs manager approval before work starts."
                                } else {
                                    "This purpose does not need approval."
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }

            item {
                AnitaTextField(
                    value = summary,
                    onValueChange = { summary = it },
                    label = "What is the visit for? (optional)",
                    singleLine = false,
                )
            }

            item {
                AnitaCard {
                    SectionLabel("Location")
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = location.label ?: "No location captured.",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    location.error?.let {
                        Spacer(Modifier.height(6.dp))
                        WarningBanner(it)
                    }
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(
                        text = if (location.label == null) "Add current location" else "Update location",
                        onClick = viewModel::captureLocation,
                        enabled = !location.loading,
                    )
                }
            }

            createState.error?.let { message ->
                item { WarningBanner(message) }
            }

            item {
                PrimaryButton(
                    text = "Create service ticket",
                    onClick = {
                        viewModel.createTicket(
                            centreId = centreId,
                            equipmentId = equipmentId,
                            serviceTypeId = selectedTypeId,
                            summary = summary,
                        )
                    },
                    enabled = selectedTypeId.isNotBlank(),
                    loading = createState.saving,
                )
            }
        }
    }
}

@Composable
fun TicketsScreen(
    isApprover: Boolean,
    onBack: () -> Unit,
    onOpenTicket: (String) -> Unit,
    viewModel: ServiceViewModel,
) {
    val state by viewModel.tickets.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) { viewModel.loadTickets() }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = if (isApprover) "Ticket queue" else "My tickets",
                subtitle = if (isApprover) {
                    "Tickets across the field team"
                } else {
                    "Service visits you have raised"
                },
                onBack = onBack,
                actions = {
                    TextButton(onClick = viewModel::loadTickets) { Text("Refresh") }
                },
            )
        },
    ) { padding ->
        when {
            state.loading && state.items.isEmpty() -> CenteredSpinner(Modifier.padding(padding))
            state.error != null && state.items.isEmpty() -> ErrorBlock(
                message = state.error.orEmpty(),
                onRetry = viewModel::loadTickets,
                modifier = Modifier.padding(padding),
            )
            state.items.isEmpty() -> Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(20.dp),
            ) {
                AnitaCard(contentPadding = PaddingValues(0.dp)) {
                    EmptyState(
                        title = "No tickets yet",
                        body = "Find a centre, add equipment and raise a service ticket.",
                        actionLabel = "Refresh",
                        onAction = viewModel::loadTickets,
                    )
                }
            }
            else -> LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (state.error != null) {
                    item { WarningBanner(state.error.orEmpty()) }
                }
                items(state.items, key = { it.id }) { ticket ->
                    TicketCard(
                        ticket = ticket,
                        showVisitor = isApprover,
                        onClick = { onOpenTicket(ticket.id) },
                    )
                }
            }
        }
    }
}

@Composable
private fun TicketCard(
    ticket: TicketOut,
    showVisitor: Boolean,
    onClick: () -> Unit,
) {
    AnitaCard(modifier = Modifier.clickable(onClick = onClick)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = ticket.code,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            StatusPill(displayStatus(ticket.status), toneFor(ticket.status))
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = ticket.centreName ?: "Centre",
            style = MaterialTheme.typography.titleMedium,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = listOfNotNull(
                ticket.serviceTypeLabel,
                ticket.equipmentLabel,
                if (showVisitor) ticket.visitorName else null,
            ).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = formatDate(ticket.createdAt),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
fun TicketDetailScreen(
    ticketId: String,
    isApprover: Boolean,
    onBack: () -> Unit,
    onAddMaterial: () -> Unit,
    onCompleteVisit: () -> Unit,
    onViewServiceReport: () -> Unit,
    onOpenQuotations: () -> Unit,
    viewModel: ServiceViewModel,
) {
    val state by viewModel.ticketDetail.collectAsStateWithLifecycle()
    val materials by viewModel.ticketMaterials.collectAsStateWithLifecycle()
    val feedbackState by viewModel.feedback.collectAsStateWithLifecycle()
    var comment by rememberSaveable { mutableStateOf("") }
    var rating by rememberSaveable { mutableStateOf(0) }
    var feedbackText by rememberSaveable { mutableStateOf("") }

    LaunchedEffect(ticketId) {
        viewModel.clearFeedback()
        viewModel.loadTicket(ticketId)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = state.ticket?.code ?: "Ticket",
                subtitle = state.ticket?.centreName,
                onBack = onBack,
                actions = {
                    TextButton(onClick = { viewModel.loadTicket(ticketId) }) {
                        Text("Refresh")
                    }
                },
            )
        },
    ) { padding ->
        val ticket = state.ticket
        when {
            state.loading && ticket == null -> CenteredSpinner(Modifier.padding(padding))
            ticket == null -> ErrorBlock(
                message = state.error ?: "The ticket could not be loaded.",
                onRetry = { viewModel.loadTicket(ticketId) },
                modifier = Modifier.padding(padding),
            )
            else -> LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    AnitaCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(ticket.code, style = MaterialTheme.typography.titleMedium)
                            StatusPill(displayStatus(ticket.status), toneFor(ticket.status))
                        }
                        Spacer(Modifier.height(12.dp))
                        InfoRow("Centre", ticket.centreName ?: "—")
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Service", ticket.serviceTypeLabel ?: "—")
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Equipment", ticket.equipmentLabel ?: "Not linked")
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Raised by", ticket.visitorName ?: "—")
                        Spacer(Modifier.height(8.dp))
                        InfoRow(
                            "Owner verification",
                            displayStatus(ticket.verificationStatus),
                        )
                        ticket.jobOutcome?.takeIf { it.isNotBlank() }?.let { outcome ->
                            Spacer(Modifier.height(8.dp))
                            InfoRow("Outcome", displayStatus(outcome))
                            ticket.jobOutcomeReason?.takeIf { it.isNotBlank() }?.let { reason ->
                                Spacer(Modifier.height(8.dp))
                                InfoRow("Outcome reason", reason)
                            }
                            ticket.followUpDate?.takeIf { it.isNotBlank() }?.let { followUp ->
                                Spacer(Modifier.height(8.dp))
                                InfoRow("Follow up", followUp)
                            }
                        }
                        if (!ticket.summary.isNullOrBlank()) {
                            Spacer(Modifier.height(8.dp))
                            InfoRow("Visit note", ticket.summary)
                        }
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Raised", formatDate(ticket.createdAt))
                    }
                }

                item {
                    AnitaCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            SectionLabel("Materials")
                            if (ticket.status == "in_progress") {
                                TextButton(onClick = onAddMaterial) {
                                    Text("Add")
                                }
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        when {
                            materials.loading -> CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                            )
                            materials.error != null -> {
                                WarningBanner(materials.error.orEmpty())
                            }
                            materials.items.isEmpty() -> Text(
                                text = "No materials recorded for this visit.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            else -> materials.items.forEach { material ->
                                MaterialRow(material)
                                Spacer(Modifier.height(8.dp))
                            }
                        }
                    }
                }

                if (ticket.status == "approved") {
                    item {
                        PrimaryButton(
                            text = "Start visit",
                            onClick = { viewModel.startTicket(ticketId) },
                            loading = state.saving,
                        )
                    }
                }

                if (ticket.status == "in_progress") {
                    item {
                        PrimaryButton(
                            text = "Complete visit",
                            onClick = onCompleteVisit,
                        )
                    }
                }

                if (ticket.status in setOf("approved", "in_progress", "completed")) {
                    item {
                        AnitaCard {
                            SectionLabel("Commercial")
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = "Quotations and the customer PO for this visit.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(10.dp))
                            SecondaryButton(
                                text = "View quotations",
                                onClick = onOpenQuotations,
                            )
                        }
                    }
                }

                if (!ticket.completionNotes.isNullOrBlank()) {
                    item {
                        AnitaCard {
                            SectionLabel("Completion notes")
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = ticket.completionNotes.orEmpty(),
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                }

                if (state.error != null) {
                    item { WarningBanner(state.error.orEmpty()) }
                }

                if (ticket.status == "pending_approval" && isApprover) {
                    item {
                        AnitaCard {
                            SectionLabel("Manager decision")
                            Spacer(Modifier.height(8.dp))
                            AnitaTextField(
                                value = comment,
                                onValueChange = { comment = it },
                                label = "Comment (optional)",
                                singleLine = false,
                            )
                            Spacer(Modifier.height(12.dp))
                            PrimaryButton(
                                text = "Approve visit",
                                onClick = {
                                    viewModel.decideTicket(ticketId, "approve", comment)
                                },
                                loading = state.saving,
                            )
                            Spacer(Modifier.height(8.dp))
                            SecondaryButton(
                                text = "Return for correction",
                                onClick = {
                                    viewModel.decideTicket(ticketId, "return", comment)
                                },
                                enabled = !state.saving,
                            )
                            TextButton(
                                onClick = {
                                    viewModel.decideTicket(ticketId, "reject", comment)
                                },
                                enabled = !state.saving,
                            ) {
                                Text(
                                    text = "Reject ticket",
                                    color = MaterialTheme.colorScheme.error,
                                )
                            }
                        }
                    }
                } else if (ticket.status == "pending_approval") {
                    item {
                        AnitaCard {
                            Text(
                                text = "Waiting for a manager to approve this visit. Work can start after approval.",
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                }

                if (ticket.status == "completed") {
                    item {
                        AnitaCard {
                            SectionLabel("Service report")
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = "The service report for this visit is " +
                                    "available as a PDF.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(10.dp))
                            SecondaryButton(
                                text = "View service report",
                                onClick = onViewServiceReport,
                            )
                        }
                    }
                }

                if (ticket.status == "completed") {
                    item {
                        AnitaCard {
                            SectionLabel("Feedback")
                            Spacer(Modifier.height(8.dp))
                            if (ticket.feedbackRating != null) {
                                Text(
                                    text = "Rated ${ticket.feedbackRating} out of 5",
                                    style = MaterialTheme.typography.titleMedium,
                                )
                                ticket.feedbackText?.takeIf { it.isNotBlank() }?.let {
                                    Spacer(Modifier.height(6.dp))
                                    Text(text = it, style = MaterialTheme.typography.bodyMedium)
                                }
                            } else {
                                Text(
                                    text = "Ask the centre contact how the visit went.",
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                                Spacer(Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    (1..5).forEach { score ->
                                        FilterChip(
                                            selected = rating == score,
                                            onClick = { rating = score },
                                            label = { Text("$score") },
                                        )
                                    }
                                }
                                Spacer(Modifier.height(10.dp))
                                AnitaTextField(
                                    value = feedbackText,
                                    onValueChange = { feedbackText = it },
                                    label = "Comment (optional)",
                                    singleLine = false,
                                )
                                feedbackState.error?.let {
                                    Spacer(Modifier.height(8.dp))
                                    WarningBanner(it)
                                }
                                Spacer(Modifier.height(10.dp))
                                PrimaryButton(
                                    text = "Send feedback",
                                    onClick = {
                                        viewModel.submitFeedback(
                                            ticketId,
                                            rating,
                                            feedbackText,
                                        )
                                    },
                                    enabled = rating in 1..5,
                                    loading = feedbackState.saving,
                                )
                            }
                        }
                    }
                }

                item { SectionLabel("History") }

                if (ticket.events.isEmpty()) {
                    item {
                        Text(
                            text = "No history yet.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                } else {
                    items(ticket.events, key = { it.id }) { event ->
                        TicketEventRow(event)
                    }
                }
            }
        }
    }
}

@Composable
private fun MaterialRow(material: MaterialTxnOut) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = material.materialName
                    ?: material.materialCode
                    ?: "Material",
                style = MaterialTheme.typography.bodyMedium,
            )
            Text(
                text = "${displayStatus(material.transactionType)} · " +
                    "${material.quantity} ${material.unit}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        StatusPill(
            text = displayStatus(material.status),
            tone = when (material.status) {
                "approved" -> Tone.Success
                "rejected" -> Tone.Danger
                else -> Tone.Warning
            },
        )
    }
}

@Composable
private fun TicketEventRow(event: TicketEventOut) {
    AnitaCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = eventLabel(event.eventType),
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                text = formatDate(event.createdAt),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (event.fromStatus != null || event.toStatus != null) {
            Spacer(Modifier.height(4.dp))
            Text(
                text = listOfNotNull(
                    event.fromStatus?.let(::displayStatus),
                    event.toStatus?.let(::displayStatus),
                ).joinToString(" → "),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        event.comment?.takeIf { it.isNotBlank() }?.let {
            Spacer(Modifier.height(6.dp))
            Text(text = it, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

private fun eventLabel(eventType: String): String = when (eventType) {
    "ticket.created" -> "Ticket created"
    "ticket.status_changed" -> "Status changed"
    "ticket.approve" -> "Approved"
    "ticket.reject" -> "Rejected"
    "ticket.return" -> "Returned for correction"
    "ticket.material_proposed" -> "Material proposed"
    "ticket.material_approve" -> "Material approved"
    "ticket.material_reject" -> "Material rejected"
    "ticket.verification_issued" -> "Owner code issued"
    "ticket.verification_verified" -> "Owner verified"
    "ticket.verification_failed" -> "Owner verification failed"
    "ticket.completed" -> "Visit completed"
    "ticket.outcome_recorded" -> "Outcome recorded"
    "ticket.feedback" -> "Feedback received"
    else -> eventType.removePrefix("ticket.").replace('_', ' ')
        .replaceFirstChar { it.uppercase() }
}

private fun displayStatus(status: String): String =
    status.split('_').joinToString(" ") { part ->
        part.replaceFirstChar { it.uppercase() }
    }

private fun toneFor(status: String): Tone = when (status) {
    "approved", "completed" -> Tone.Success
    "rejected", "cancelled" -> Tone.Danger
    "in_progress", "submitted" -> Tone.Info
    "pending_approval", "awaiting_information" -> Tone.Warning
    else -> Tone.Neutral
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

@Composable
private fun CenteredSpinner(modifier: Modifier = Modifier) {
    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.Center,
    ) {
        CircularProgressIndicator()
    }
}

@Composable
private fun ErrorBlock(
    message: String,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(20.dp),
    ) {
        WarningBanner(message)
        Spacer(Modifier.height(8.dp))
        TextButton(onClick = onRetry) { Text("Try again") }
    }
}
