package com.anitamedical.fieldvisit.ui.edit

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.ui.review.ContactEditor
import com.anitamedical.fieldvisit.ui.review.ContactForm
import com.anitamedical.fieldvisit.ui.review.ContactFormListSaver
import com.anitamedical.fieldvisit.ui.review.OfficeEditor
import com.anitamedical.fieldvisit.ui.review.OfficeForm
import com.anitamedical.fieldvisit.ui.review.OfficeFormListSaver

@Composable
fun EditVisitScreen(
    visitId: String,
    onBack: () -> Unit,
    onSaved: () -> Unit,
    editViewModel: EditVisitViewModel = viewModel(),
) {
    val uiState by editViewModel.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }

    var company by rememberSaveable(visitId) { mutableStateOf("") }
    var city by rememberSaveable(visitId) { mutableStateOf("") }
    var region by rememberSaveable(visitId) { mutableStateOf("") }
    var country by rememberSaveable(visitId) { mutableStateOf("") }
    var locality by rememberSaveable(visitId) { mutableStateOf("") }
    var contacts by rememberSaveable(visitId, stateSaver = ContactFormListSaver) {
        mutableStateOf(emptyList<ContactForm>())
    }
    var offices by rememberSaveable(visitId, stateSaver = OfficeFormListSaver) {
        mutableStateOf(emptyList<OfficeForm>())
    }
    var initialized by rememberSaveable(visitId) { mutableStateOf(false) }

    LaunchedEffect(visitId) {
        editViewModel.load(visitId)
    }

    LaunchedEffect(uiState.form) {
        val form = uiState.form ?: return@LaunchedEffect
        if (!initialized) {
            company = form.company
            city = form.city
            region = form.state
            country = form.country
            locality = form.locality
            contacts = form.contacts
            offices = form.offices
            initialized = true
        }
    }

    LaunchedEffect(uiState.saved) {
        if (uiState.saved) {
            editViewModel.consumeSaved()
            onSaved()
        }
    }

    LaunchedEffect(uiState.saveError) {
        uiState.saveError?.let { snackbar.showSnackbar(it) }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            AnitaTopBar(
                title = "Edit visit",
                subtitle = "Update or remove details",
                onBack = onBack,
            )
        },
        bottomBar = {
            if (uiState.visit != null) {
                Surface(
                    color = MaterialTheme.colorScheme.surface,
                    shadowElevation = 12.dp,
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 12.dp),
                    ) {
                        PrimaryButton(
                            text = "Save changes",
                            onClick = {
                                editViewModel.save(
                                    EditVisitForm(
                                        company = company,
                                        contacts = contacts,
                                        offices = offices,
                                        city = city,
                                        state = region,
                                        country = country,
                                        locality = locality,
                                        verification = uiState.form?.verification.orEmpty(),
                                        warnings = emptyList(),
                                    ),
                                )
                            },
                            loading = uiState.saving,
                        )
                        TextButton(
                            onClick = onBack,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Cancel")
                        }
                    }
                }
            }
        },
    ) { padding ->
        when {
            uiState.loading -> Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) {
                CircularProgressIndicator()
            }

            uiState.visit == null -> Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Spacer(Modifier.height(40.dp))
                Text(
                    text = uiState.error ?: "This visit could not be found.",
                    style = MaterialTheme.typography.bodyMedium,
                )
                Spacer(Modifier.height(16.dp))
                SecondaryButton(text = "Go back", onClick = onBack)
            }

            else -> LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(
                    start = 20.dp,
                    end = 20.dp,
                    top = 8.dp,
                    bottom = 28.dp,
                ),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                item {
                    AnitaCard {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            val bitmap = remember(uiState.visit?.imagePath) {
                                uiState.visit?.imagePath?.let { BitmapFactory.decodeFile(it) }
                            }
                            if (bitmap != null) {
                                Image(
                                    bitmap = bitmap.asImageBitmap(),
                                    contentDescription = "Captured card",
                                    modifier = Modifier
                                        .size(width = 92.dp, height = 66.dp)
                                        .clip(RoundedCornerShape(10.dp)),
                                    contentScale = ContentScale.Crop,
                                )
                            } else {
                                Box(
                                    modifier = Modifier
                                        .size(width = 92.dp, height = 66.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(MaterialTheme.colorScheme.surfaceVariant),
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Editing saved visit",
                                    style = MaterialTheme.typography.titleSmall,
                                )
                                Spacer(Modifier.height(3.dp))
                                Text(
                                    text = "Saving replaces the record and queues it for sync.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }

                val warnings = uiState.form?.warnings.orEmpty()
                if (warnings.isNotEmpty()) {
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            warnings.take(3).forEach { warning ->
                                WarningBanner(warning)
                            }
                        }
                    }
                }

                val verification = uiState.form?.verification.orEmpty()
                if (verification.isNotEmpty()) {
                    item {
                        AnitaCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                SectionLabel("Verification")
                                StatusPill("On card", Tone.Success)
                            }
                            Spacer(Modifier.height(8.dp))
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                verification.forEach { note ->
                                    Text(
                                        text = note,
                                        style = MaterialTheme.typography.bodyMedium,
                                    )
                                }
                            }
                        }
                    }
                }

                item {
                    AnitaCard {
                        SectionLabel("Company")
                        Spacer(Modifier.height(12.dp))
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            AnitaTextField(
                                value = company,
                                onValueChange = { company = it },
                                label = "Company",
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                AnitaTextField(
                                    value = city,
                                    onValueChange = { city = it },
                                    label = "City",
                                    modifier = Modifier.weight(1f),
                                )
                                AnitaTextField(
                                    value = region,
                                    onValueChange = { region = it },
                                    label = "State",
                                    modifier = Modifier.weight(1f),
                                )
                            }
                            AnitaTextField(
                                value = locality,
                                onValueChange = { locality = it },
                                label = "Locality / area",
                            )
                            AnitaTextField(
                                value = country,
                                onValueChange = { country = it },
                                label = "Country",
                            )
                        }
                    }
                }

                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SectionLabel("Contacts")
                        TextButton(onClick = { contacts = contacts + ContactForm() }) {
                            Text("Add contact")
                        }
                    }
                }

                itemsIndexed(
                    contacts,
                    key = { index, _ -> "edit-contact-$index" },
                ) { index, contact ->
                    ContactEditor(
                        index = index,
                        form = contact,
                        onChange = { updated ->
                            contacts = contacts.replacing(index, updated)
                        },
                        onRemove = {
                            contacts = contacts.without(index)
                        },
                    )
                }

                if (contacts.isEmpty()) {
                    item {
                        Text(
                            text = "No contacts. Add one to store a person, phone, email, or service.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SectionLabel("Offices")
                        TextButton(onClick = { offices = offices + OfficeForm() }) {
                            Text("Add office")
                        }
                    }
                }

                itemsIndexed(
                    offices,
                    key = { index, _ -> "edit-office-$index" },
                ) { index, office ->
                    OfficeEditor(
                        index = index,
                        form = office,
                        onChange = { updated ->
                            offices = offices.replacing(index, updated)
                        },
                        onRemove = { offices = offices.without(index) },
                    )
                }

                if (offices.isEmpty()) {
                    item {
                        Text(
                            text = "No offices. Add one to store a labeled address such as Head Office or Pune Office.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                item {
                    val model = uiState.visit?.modelName ?: "—"
                    val prompt = uiState.visit?.promptVersion ?: "—"
                    Text(
                        text = "Model $model · Prompt $prompt",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

private fun <T> List<T>.replacing(index: Int, value: T): List<T> =
    toMutableList().also { it[index] = value }

private fun <T> List<T>.without(index: Int): List<T> =
    filterIndexed { i, _ -> i != index }
