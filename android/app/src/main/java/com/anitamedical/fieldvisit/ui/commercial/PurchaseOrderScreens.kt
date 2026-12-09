package com.anitamedical.fieldvisit.ui.commercial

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
import com.anitamedical.fieldvisit.ui.components.InfoRow
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.util.formatTimestamp

/**
 * Capture the customer's PO against an issued/accepted quotation. Lines
 * prefill from the quotation; quantities/rates stay editable because the
 * customer's PO rarely matches the quote line-for-line — the server
 * computes the value and any mismatch is enforced at approval.
 */
@Composable
fun PurchaseOrderFormScreen(
    quotationId: String,
    viewModel: CommercialViewModel,
    onBack: () -> Unit,
    onCreated: (String) -> Unit,
) {
    val detail by viewModel.quotationDetail.collectAsStateWithLifecycle()
    val save by viewModel.purchaseOrderSave.collectAsStateWithLifecycle()

    var poNumber by rememberSaveable { mutableStateOf("") }
    var poDate by rememberSaveable { mutableStateOf<String?>(null) }
    var lines by remember(quotationId) { mutableStateOf<List<PurchaseOrderLineForm>>(emptyList()) }
    var initialized by remember(quotationId) { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(quotationId) {
        viewModel.loadQuotation(quotationId)
    }
    LaunchedEffect(detail.quotation?.id) {
        val loaded = detail.quotation
        if (loaded != null && loaded.id == quotationId && !initialized) {
            lines = loaded.lines.map { PurchaseOrderLineForm.fromQuotationLine(it) }
            initialized = true
        }
    }
    LaunchedEffect(save.saved?.id) {
        save.saved?.let { saved ->
            viewModel.consumePurchaseOrderSaved()
            onCreated(saved.id)
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "Capture customer PO",
                subtitle = detail.quotation?.number ?: "Purchase order",
                onBack = onBack,
            )
        },
    ) { padding ->
        if (!initialized) {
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
                    SectionLabel("Customer purchase order")
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = poNumber,
                        onValueChange = { poNumber = it },
                        label = "PO number",
                        placeholder = "As printed on the customer's PO",
                    )
                    Spacer(Modifier.height(12.dp))
                    AnitaDateField(
                        label = "PO date",
                        valueIso = poDate,
                        onValueChange = { poDate = it },
                        optional = true,
                    )
                }
            }

            itemsIndexed(lines) { index, line ->
                AnitaCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "Line ${index + 1}",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.weight(1f),
                        )
                        if (lines.size > 1) {
                            TextButton(onClick = { lines = lines.minusAt(index) }) {
                                Text("Remove")
                            }
                        }
                    }
                    AnitaTextField(
                        value = line.description,
                        onValueChange = { value -> lines = lines.replaceAt(index, line.copy(description = value)) },
                        label = "Description",
                    )
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = line.quantity,
                        onValueChange = { value -> lines = lines.replaceAt(index, line.copy(quantity = value)) },
                        label = "Quantity",
                        keyboardType = KeyboardType.Decimal,
                    )
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = line.rateRupees,
                        onValueChange = { value -> lines = lines.replaceAt(index, line.copy(rateRupees = value)) },
                        label = "Rate (₹)",
                        keyboardType = KeyboardType.Decimal,
                    )
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = line.discountRupees,
                        onValueChange = { value -> lines = lines.replaceAt(index, line.copy(discountRupees = value)) },
                        label = "Discount (₹, optional)",
                        keyboardType = KeyboardType.Decimal,
                    )
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = line.gstPercent,
                        onValueChange = { value -> lines = lines.replaceAt(index, line.copy(gstPercent = value)) },
                        label = "GST %",
                        keyboardType = KeyboardType.Decimal,
                    )
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = line.hsnSac,
                        onValueChange = { value -> lines = lines.replaceAt(index, line.copy(hsnSac = value)) },
                        label = "HSN/SAC",
                    )
                }
            }

            item {
                SecondaryButton(
                    text = "Add line",
                    onClick = { lines = lines.plus(PurchaseOrderLineForm()) },
                )
            }

            (localError ?: save.error)?.let { message ->
                item { WarningBanner(message) }
            }

            item {
                PrimaryButton(
                    text = "Save purchase order",
                    onClick = {
                        val form = PurchaseOrderForm(
                            poNumber = poNumber,
                            poDate = poDate,
                            lines = lines,
                        )
                        val missing = form.missingFields()
                        if (missing.isNotEmpty()) {
                            localError = "Enter ${missing.joinToString(", ")} before saving."
                        } else {
                            localError = null
                            viewModel.createPurchaseOrder(
                                requireNotNull(form.toRequest(quotationId)),
                            )
                        }
                    },
                    loading = save.saving,
                )
            }
            item {
                Text(
                    text = "The PO value and any mismatch against the quotation are calculated on save. " +
                        "A manager approves the PO before parts can be released.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
fun PurchaseOrderDetailScreen(
    poId: String,
    isApprover: Boolean,
    viewModel: CommercialViewModel,
    onBack: () -> Unit,
) {
    val state by viewModel.purchaseOrderDetail.collectAsStateWithLifecycle()
    var exceptionReason by rememberSaveable { mutableStateOf("") }

    LaunchedEffect(poId) {
        viewModel.loadPurchaseOrder(poId)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = state.purchaseOrder?.poNumber ?: "Purchase order",
                subtitle = commercialStatusLabel(state.purchaseOrder?.status ?: "Loading"),
                onBack = onBack,
            )
        },
    ) { padding ->
        val po = state.purchaseOrder
        when {
            state.loading && po == null -> Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) { CircularProgressIndicator() }
            po == null -> Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(20.dp),
            ) {
                WarningBanner(state.error ?: "The purchase order could not be loaded.")
                TextButton(onClick = { viewModel.loadPurchaseOrder(poId) }) {
                    Text("Try again")
                }
            }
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
                            Text(
                                text = po.poNumber,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                            )
                            StatusPill(
                                commercialStatusLabel(po.status),
                                tone = commercialTone(po.status),
                            )
                        }
                        Spacer(Modifier.height(10.dp))
                        InfoRow("PO value", formatPaise(po.valuePaise))
                        Spacer(Modifier.height(6.dp))
                        InfoRow("Quotation total", formatPaise(po.quotationTotalPaise))
                        Spacer(Modifier.height(6.dp))
                        InfoRow(
                            "Mismatch",
                            if (po.mismatchPaise == 0L) {
                                "None"
                            } else {
                                formatPaise(po.mismatchPaise)
                            },
                        )
                        po.poDate?.let {
                            Spacer(Modifier.height(6.dp))
                            InfoRow("PO date", it)
                        }
                        po.approvedAt?.let {
                            Spacer(Modifier.height(6.dp))
                            InfoRow("Approved", formatTimestamp(it))
                        }
                        po.exceptionReason?.let {
                            Spacer(Modifier.height(6.dp))
                            InfoRow("Exception reason", it)
                        }
                        po.gstin?.let {
                            Spacer(Modifier.height(6.dp))
                            InfoRow("GSTIN on PO", it)
                        }
                        po.panMasked?.let {
                            Spacer(Modifier.height(6.dp))
                            InfoRow("PAN (masked)", it)
                        }
                    }
                }

                if (po.lines.isNotEmpty()) {
                    item {
                        AnitaCard {
                            SectionLabel("PO lines")
                            Spacer(Modifier.height(8.dp))
                            po.lines.forEach { line ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = line.description,
                                            style = MaterialTheme.typography.bodyMedium,
                                            fontWeight = FontWeight.SemiBold,
                                        )
                                        Text(
                                            text = listOfNotNull(
                                                formatQuantity(line.quantity),
                                                "× ${formatPaise(line.ratePaise)}",
                                                line.hsnSac?.let { "HSN/SAC $it" },
                                                "GST ${bpToPercentText(line.gstRateBp)}%",
                                            ).joinToString(" · "),
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Text(
                                        text = formatPaise(line.totalPaise),
                                        style = MaterialTheme.typography.bodyMedium,
                                    )
                                }
                                Spacer(Modifier.height(10.dp))
                            }
                        }
                    }
                }

                state.approved?.let { approved ->
                    if (approved.id == po.id) {
                        item {
                            Text(
                                text = "Purchase order approved.",
                                color = MaterialTheme.colorScheme.primary,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                }
                state.error?.let { message ->
                    item { WarningBanner(message) }
                }

                if (po.status == "draft") {
                    if (isApprover) {
                        item {
                            AnitaCard {
                                SectionLabel("Approve purchase order")
                                Spacer(Modifier.height(8.dp))
                                if (po.mismatchPaise != 0L) {
                                    Text(
                                        text = "This PO differs from the quotation by " +
                                            "${formatPaise(po.mismatchPaise)}. Approval needs " +
                                            "a recorded exception reason.",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    Spacer(Modifier.height(10.dp))
                                    AnitaTextField(
                                        value = exceptionReason,
                                        onValueChange = { exceptionReason = it },
                                        label = "Exception reason",
                                        singleLine = false,
                                    )
                                    Spacer(Modifier.height(10.dp))
                                }
                                PrimaryButton(
                                    text = "Approve purchase order",
                                    onClick = {
                                        viewModel.approvePurchaseOrder(
                                            po.id,
                                            exceptionReason.takeIf { it.isNotBlank() },
                                        )
                                    },
                                    loading = state.saving,
                                )
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = "You cannot approve a PO you captured yourself.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    } else {
                        item {
                            AnitaCard {
                                Text(
                                    text = "A manager still needs to approve this PO before " +
                                        "parts can be released against it.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun <T> List<T>.minusAt(index: Int): List<T> =
    toMutableList().apply { removeAt(index) }

private fun <T> List<T>.replaceAt(index: Int, value: T): List<T> =
    toMutableList().apply { this[index] = value }
