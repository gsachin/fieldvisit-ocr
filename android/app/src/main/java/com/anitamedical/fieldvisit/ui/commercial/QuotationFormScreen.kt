package com.anitamedical.fieldvisit.ui.commercial

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaDateField
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.WarningBanner

/**
 * Create (ticketId) or edit-draft (quotationId) a quotation. Totals are
 * always server-computed — the form collects lines only, so what the
 * engineer saves is exactly what the office submits and issues.
 */
@Composable
fun QuotationFormScreen(
    ticketId: String?,
    quotationId: String?,
    viewModel: CommercialViewModel,
    onBack: () -> Unit,
    onSaved: (String) -> Unit,
) {
    val detail by viewModel.quotationDetail.collectAsStateWithLifecycle()
    val save by viewModel.quotationSave.collectAsStateWithLifecycle()
    val search by viewModel.materialSearch.collectAsStateWithLifecycle()
    val serviceSearch by viewModel.serviceSearch.collectAsStateWithLifecycle()

    var lines by remember(quotationId, ticketId) {
        mutableStateOf(listOf(QuotationLineForm()))
    }
    var validUntil by rememberSaveable(quotationId, ticketId) {
        mutableStateOf<String?>(null)
    }
    var initialized by remember(quotationId) { mutableStateOf(quotationId == null) }
    var materialQuery by rememberSaveable { mutableStateOf("") }
    var serviceQuery by rememberSaveable { mutableStateOf("") }
    var localError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(quotationId) {
        if (quotationId != null) viewModel.loadQuotation(quotationId)
    }
    LaunchedEffect(detail.quotation?.id) {
        val loaded = detail.quotation
        if (quotationId != null && loaded != null && loaded.id == quotationId && !initialized) {
            lines = loaded.lines.map { QuotationLineForm.fromQuotationLine(it) }
                .ifEmpty { listOf(QuotationLineForm()) }
            validUntil = loaded.validUntil
            initialized = true
        }
    }
    LaunchedEffect(materialQuery) {
        val query = materialQuery.trim()
        if (query.length >= 2) viewModel.searchMaterials(query)
    }
    LaunchedEffect(serviceQuery) {
        val query = serviceQuery.trim()
        if (query.length >= 2) viewModel.searchServices(query)
    }
    LaunchedEffect(save.saved?.id) {
        save.saved?.let { saved ->
            viewModel.consumeQuotationSaved()
            onSaved(saved.id)
        }
    }

    val editing = quotationId != null
    val loadingForEdit = editing && !initialized

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = if (editing) "Edit draft quotation" else "New quotation",
                subtitle = "Lines are priced by the server on save",
                onBack = onBack,
            )
        },
    ) { padding ->
        if (loadingForEdit) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) { CircularProgressIndicator() }
            return@Scaffold
        }
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                AnitaCard {
                    SectionLabel("Add a part line")
                    Spacer(Modifier.height(8.dp))
                    AnitaTextField(
                        value = materialQuery,
                        onValueChange = { materialQuery = it },
                        label = "Search materials",
                        placeholder = "Code or name, e.g. CT filter",
                        supportingText = "Picking a part fills description, HSN/SAC, price and GST from the material master.",
                    )
                    if (search.loading) {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Searching materials…",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    search.error?.let { message ->
                        Spacer(Modifier.height(8.dp))
                        WarningBanner(message)
                    }
                    search.items.take(5).forEach { material ->
                        TextButton(
                            onClick = {
                                lines = lines.plus(QuotationLineForm.fromMaterial(material))
                                materialQuery = ""
                            },
                        ) {
                            // MW-05: material pickers show identity only;
                            // price/GST/cost are never rendered here.
                            Text(
                                text = "${material.code} · ${material.name}",
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    SecondaryButton(
                        text = "Add free-text line",
                        onClick = { lines = lines.plus(QuotationLineForm()) },
                    )
                }
            }

            item {
                AnitaCard {
                    // T13/AND-03: searchable Service Master picker. Only the
                    // service name/code are rendered — the server prices the
                    // line, so the picker never shows or collects a price.
                    SectionLabel("Add a service line")
                    Spacer(Modifier.height(8.dp))
                    AnitaTextField(
                        value = serviceQuery,
                        onValueChange = { serviceQuery = it },
                        label = "Search services",
                        placeholder = "Name, code or SAC, e.g. calibration",
                        supportingText = "Picking a service fills description, SAC, rate and GST from the Service Master. You enter the quantity only.",
                    )
                    if (serviceSearch.loading) {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Searching services…",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    serviceSearch.error?.let { message ->
                        Spacer(Modifier.height(8.dp))
                        WarningBanner(message)
                    }
                    serviceSearch.items.take(5).forEach { service ->
                        TextButton(
                            onClick = {
                                lines = lines.plus(QuotationLineForm.fromService(service))
                                serviceQuery = ""
                            },
                        ) {
                            Text(text = "${service.code} · ${service.name}")
                        }
                    }
                }
            }

            itemsIndexed(lines) { index, line ->
                AnitaCard {
                    RowText(
                        text = "Line ${index + 1} · ${commercialStatusLabel(line.kind)}",
                        onRemove = { lines = lines.minus(line) },
                        canRemove = lines.size > 1,
                    )
                    line.materialLabel?.let { label ->
                        Text(
                            text = label,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                        Spacer(Modifier.height(8.dp))
                    }
                    if (line.serviceId != null) {
                        // T13/AND-03: a Service Master line collects quantity
                        // only — rate, discount, GST and SAC are server-owned
                        // and are never rendered as inputs here.
                        Text(
                            text = line.serviceLabel ?: line.description,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                        Spacer(Modifier.height(8.dp))
                        LineField(
                            value = line.quantity,
                            onValueChange = { value -> lines = lines.replaceAt(index, line.copy(quantity = value)) },
                            label = "Quantity",
                            keyboardType = KeyboardType.Decimal,
                        )
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Rate, discount, GST and SAC come from the Service Master and are applied by the server on save.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        LineField(
                            value = line.description,
                            onValueChange = { value -> lines = lines.replaceAt(index, line.copy(description = value)) },
                            label = "Description",
                        )
                        Spacer(Modifier.height(10.dp))
                        LineField(
                            value = line.quantity,
                            onValueChange = { value -> lines = lines.replaceAt(index, line.copy(quantity = value)) },
                            label = "Quantity",
                            keyboardType = KeyboardType.Decimal,
                        )
                        Spacer(Modifier.height(10.dp))
                        LineField(
                            value = line.rateRupees,
                            onValueChange = { value -> lines = lines.replaceAt(index, line.copy(rateRupees = value)) },
                            label = "Rate (₹)",
                            keyboardType = KeyboardType.Decimal,
                        )
                        Spacer(Modifier.height(10.dp))
                        LineField(
                            value = line.discountRupees,
                            onValueChange = { value -> lines = lines.replaceAt(index, line.copy(discountRupees = value)) },
                            label = "Discount (₹, optional)",
                            keyboardType = KeyboardType.Decimal,
                        )
                        Spacer(Modifier.height(10.dp))
                        LineField(
                            value = line.gstPercent,
                            onValueChange = { value -> lines = lines.replaceAt(index, line.copy(gstPercent = value)) },
                            label = "GST %",
                            keyboardType = KeyboardType.Decimal,
                        )
                        Spacer(Modifier.height(10.dp))
                        LineField(
                            value = line.hsnSac,
                            onValueChange = { value -> lines = lines.replaceAt(index, line.copy(hsnSac = value)) },
                            label = "HSN/SAC (needed before submission)",
                        )
                    }
                }
            }

            item {
                AnitaCard {
                    AnitaDateField(
                        label = "Valid until",
                        valueIso = validUntil,
                        onValueChange = { validUntil = it },
                        optional = true,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "The customer GSTIN defaults to the centre's registered GSTIN; the place of supply and GST split are calculated by the server.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            (localError ?: save.error)?.let { message ->
                item { WarningBanner(message) }
            }

            item {
                PrimaryButton(
                    text = if (editing) "Save draft changes" else "Create draft quotation",
                    onClick = {
                        val form = QuotationForm(lines = lines, validUntil = validUntil)
                        val missing = form.missingFields()
                        if (missing.isNotEmpty()) {
                            localError = "Enter ${missing.joinToString(", ")} before saving."
                        } else {
                            localError = null
                            if (editing) {
                                viewModel.updateQuotation(
                                    quotationId!!,
                                    requireNotNull(form.toUpdateRequest()),
                                )
                            } else {
                                viewModel.createQuotation(ticketId!!, form)
                            }
                        }
                    },
                    loading = save.saving,
                )
            }
            item {
                Text(
                    text = "The quotation starts as a Draft with server-calculated totals. Issue it from the quotation screen once lines are complete.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun RowText(text: String, onRemove: () -> Unit, canRemove: Boolean) {
    androidx.compose.foundation.layout.Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.weight(1f),
        )
        if (canRemove) {
            TextButton(onClick = onRemove) { Text("Remove") }
        }
    }
}

@Composable
private fun LineField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    keyboardType: KeyboardType = KeyboardType.Text,
) {
    AnitaTextField(
        value = value,
        onValueChange = onValueChange,
        label = label,
        keyboardType = keyboardType,
    )
}

private fun <T> List<T>.replaceAt(index: Int, value: T): List<T> =
    toMutableList().apply { this[index] = value }
