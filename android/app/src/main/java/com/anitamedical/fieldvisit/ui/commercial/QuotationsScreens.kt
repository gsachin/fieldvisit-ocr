package com.anitamedical.fieldvisit.ui.commercial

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
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.anitamedical.fieldvisit.data.CommercialRegisterItemOut
import com.anitamedical.fieldvisit.data.QuotationLineOut
import com.anitamedical.fieldvisit.data.QuotationOut
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.InfoRow
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.StatusPill
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.util.formatTimestamp
import java.text.NumberFormat
import java.util.Locale

internal fun commercialStatusLabel(status: String): String =
    status.split('_').joinToString(" ") { it.replaceFirstChar(Char::uppercase) }

/** T14/D4: customer rejection remarks are mandatory server-side and here. */
internal fun quotationRejectReasonError(reason: String): String? =
    if (reason.isBlank()) "Add the customer's rejection reason." else null

internal fun commercialTone(status: String): Tone = when (status) {
    "accepted", "approved" -> Tone.Success
    "rejected" -> Tone.Danger
    // T14: commercial_approved and inventory_verified sit between approval
    // and formal issuance, so they stay in the in-progress warning tone.
    "issued", "pending_approval", "commercial_approved", "inventory_verified" -> Tone.Warning
    else -> Tone.Neutral
}

internal fun formatPaise(paise: Long): String {
    val format = NumberFormat.getCurrencyInstance(Locale("en", "IN"))
    return format.format(paise / 100.0)
}

// ---------------------------------------------------------------------------
// CQW/Q04 lifecycle-aware money display (CQW-03 §4, R7)
// The server is the control: field_visitor callers get null money until the
// quotation is issued. Null money is hidden completely (no ₹0, no placeholder).
// ---------------------------------------------------------------------------

internal fun quotationTitle(number: String?, status: String): String =
    number ?: if (status == "draft") "Draft" else "Quotation"

internal fun quotationMoneyVisible(quotation: QuotationOut): Boolean =
    quotation.totalPaise != null

internal fun pricingHiddenNotice(quotation: QuotationOut): String? =
    if (quotationMoneyVisible(quotation)) null
    else "Pricing is hidden until the office issues this quotation."

/** Summary card rows; empty list when money is masked. */
internal fun quotationSummaryRows(quotation: QuotationOut): List<Pair<String, String>> {
    if (!quotationMoneyVisible(quotation)) return emptyList()
    return buildList {
        quotation.taxablePaise?.let { add("Taxable value" to formatPaise(it)) }
        val cgst = quotation.cgstPaise
        val sgst = quotation.sgstPaise
        if (cgst != null && sgst != null) {
            add("CGST + SGST" to formatPaise(cgst + sgst))
        }
        quotation.igstPaise?.let { add("IGST" to formatPaise(it)) }
        quotation.taxPaise?.let { add("Tax total" to formatPaise(it)) }
        val total = quotation.totalPaise ?: return@buildList
        add("Total" to formatPaise(total))
        val contingency = quotation.contingencyPaise
        if (contingency != null && contingency > 0L) {
            add("Contingency" to formatPaise(contingency))
            add("Grand total" to formatPaise(total + contingency))
        }
    }
}

/** Line meta: identity/quantity only when the line's money is masked. */
internal fun quotationLineMeta(line: QuotationLineOut): String {
    val quantity = "${formatQuantity(line.quantity)} ${line.unit.orEmpty()}".trim()
    val moneyVisible = line.lineTotalPaise != null && line.ratePaise != null
    if (!moneyVisible) return quantity
    return listOfNotNull(
        quantity,
        line.ratePaise?.let { "× ${formatPaise(it)}" },
        line.hsnSac?.let { "HSN/SAC $it" },
        line.gstRateBp?.let { "GST ${bpToPercentText(it)}%" },
    ).joinToString(" · ")
}

internal fun quotationLineAmount(line: QuotationLineOut): String? =
    line.lineTotalPaise?.let(::formatPaise)

internal fun quotationRegisterTotalRow(item: CommercialRegisterItemOut): Pair<String, String>? =
    item.totalPaise?.let { "Total (incl. tax)" to formatPaise(it) }

internal fun quotationRegisterMismatch(item: CommercialRegisterItemOut): String? =
    item.mismatchPaise?.takeIf { it != 0L }?.let { "Δ ${formatPaise(kotlin.math.abs(it))}" }

@Composable
fun TicketQuotationsScreen(
    ticketId: String,
    viewModel: CommercialViewModel,
    onBack: () -> Unit,
    onNewQuotation: () -> Unit,
    onOpenQuotation: (String) -> Unit,
) {
    val state by viewModel.ticketQuotations.collectAsStateWithLifecycle()

    LaunchedEffect(ticketId) {
        viewModel.loadTicketQuotations(ticketId)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "Quotations",
                subtitle = "Commercial documents for this visit",
                onBack = onBack,
            )
        },
    ) { padding ->
        when {
            state.loading && state.items.isEmpty() -> Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) { CircularProgressIndicator() }
            state.error != null && state.items.isEmpty() -> Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(20.dp),
            ) {
                WarningBanner(state.error.orEmpty())
                TextButton(onClick = { viewModel.loadTicketQuotations(ticketId) }) {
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
                if (state.items.isEmpty()) {
                    item {
                        AnitaCard {
                            Text(
                                text = "No quotations for this visit yet. " +
                                    "Create a draft; the web office submits it for " +
                                    "commercial approval, verifies stock and issues it " +
                                    "to the customer before you record their acceptance.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
                items(state.items, key = { it.id }) { item ->
                    AnitaCard(modifier = Modifier.clickable { onOpenQuotation(item.id) }) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = quotationTitle(item.number, item.status),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                            )
                            StatusPill(
                                commercialStatusLabel(item.status),
                                tone = commercialTone(item.status),
                            )
                        }
                        quotationRegisterTotalRow(item)?.let { (label, value) ->
                            Spacer(Modifier.height(6.dp))
                            InfoRow(label, value)
                        }
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = listOfNotNull(
                                item.poNumber?.let { "PO $it" },
                                item.poStatus?.let { commercialStatusLabel(it) },
                                quotationRegisterMismatch(item),
                                "v${item.version}",
                            ).joinToString(" · ").ifBlank { "No PO yet" },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                item {
                    PrimaryButton(
                        text = "New quotation",
                        onClick = onNewQuotation,
                    )
                }
            }
        }
    }
}

@Composable
fun QuotationDetailScreen(
    quotationId: String,
    viewModel: CommercialViewModel,
    onBack: () -> Unit,
    onEdit: (String) -> Unit,
    onCapturePurchaseOrder: (String) -> Unit,
    onViewPurchaseOrder: (String) -> Unit,
    onAmended: (String) -> Unit,
) {
    val state by viewModel.quotationDetail.collectAsStateWithLifecycle()
    var rejectReason by rememberSaveable { mutableStateOf("") }

    LaunchedEffect(quotationId) {
        viewModel.loadQuotation(quotationId)
    }
    LaunchedEffect(state.amended?.id) {
        state.amended?.let { amended ->
            viewModel.consumeAmended()
            onAmended(amended.id)
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = state.quotation?.let { quotationTitle(it.number, it.status) } ?: "Quotation",
                subtitle = commercialStatusLabel(state.quotation?.status ?: "Loading"),
                onBack = onBack,
            )
        },
    ) { padding ->
        val quotation = state.quotation
        when {
            state.loading && quotation == null -> Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) { CircularProgressIndicator() }
            quotation == null -> Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(20.dp),
            ) {
                WarningBanner(state.error ?: "The quotation could not be loaded.")
                TextButton(onClick = { viewModel.loadQuotation(quotationId) }) {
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
                                text = quotationTitle(quotation.number, quotation.status),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                            )
                            StatusPill(
                                commercialStatusLabel(quotation.status),
                                tone = commercialTone(quotation.status),
                            )
                        }
                        Spacer(Modifier.height(10.dp))
                        val hiddenNotice = pricingHiddenNotice(quotation)
                        if (hiddenNotice != null) {
                            Text(
                                text = hiddenNotice,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        } else {
                            quotationSummaryRows(quotation).forEachIndexed { index, (label, value) ->
                                if (index > 0) Spacer(Modifier.height(6.dp))
                                if (label == "Total" || label == "Grand total") {
                                    Text(
                                        text = "$label $value",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary,
                                    )
                                } else {
                                    InfoRow(label, value)
                                }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        InfoRow("Version", "v${quotation.version}")
                        quotation.issuedAt?.let {
                            Spacer(Modifier.height(6.dp))
                            InfoRow("Issued", formatTimestamp(it))
                        }
                        quotation.validUntil?.let {
                            Spacer(Modifier.height(6.dp))
                            InfoRow("Valid until", it)
                        }
                        quotation.placeOfSupplyStateCode?.let {
                            Spacer(Modifier.height(6.dp))
                            InfoRow("Place of supply (state code)", it)
                        }
                        quotation.customerGstin?.let {
                            Spacer(Modifier.height(6.dp))
                            InfoRow("Customer GSTIN", it)
                        }
                        Spacer(Modifier.height(6.dp))
                        InfoRow("PDF", commercialStatusLabel(quotation.pdfStatus))
                    }
                }

                if (quotation.lines.isNotEmpty()) {
                    item {
                        AnitaCard {
                            SectionLabel("Lines")
                            Spacer(Modifier.height(8.dp))
                            quotation.lines.forEach { line ->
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
                                            text = quotationLineMeta(line),
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    quotationLineAmount(line)?.let { amount ->
                                        Text(
                                            text = amount,
                                            style = MaterialTheme.typography.bodyMedium,
                                        )
                                    }
                                }
                                Spacer(Modifier.height(10.dp))
                            }
                            if (quotationMoneyVisible(quotation)) {
                                Text(
                                    text = "Line amounts exclude tax; totals above include GST as calculated on the server.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }

                state.approvals?.let { chain ->
                    if (chain.items.isNotEmpty()) {
                        item {
                            AnitaCard {
                                SectionLabel("Approval")
                                Spacer(Modifier.height(8.dp))
                                Text(
                                    text = "Waiting for ${chain.items.firstOrNull { it.status == "pending" }?.approverRole?.replace('_', ' ') ?: "approval"}.",
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                                chain.items.forEach { decision ->
                                    Spacer(Modifier.height(6.dp))
                                    Text(
                                        text = "Step ${decision.sequenceNo}: " +
                                            "${decision.approverRole.replace('_', ' ')} — ${decision.status}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }
                }

                state.message?.let { message ->
                    item { Text(message, color = MaterialTheme.colorScheme.primary) }
                }
                state.error?.let { message ->
                    item { WarningBanner(message) }
                }

                quotationActions(
                    quotation = quotation,
                    registerPoId = state.registerItem?.purchaseOrderId,
                    saving = state.savingAction,
                    rejectReason = rejectReason,
                    onRejectReasonChange = { rejectReason = it },
                    onAccept = { viewModel.acceptQuotation(quotation.id) },
                    onReject = { viewModel.rejectQuotation(quotation.id, rejectReason) },
                    onAmend = { viewModel.amendQuotation(quotation.id) },
                    onEdit = { onEdit(quotation.id) },
                    onCapturePo = { onCapturePurchaseOrder(quotation.id) },
                    onViewPo = { poId -> onViewPurchaseOrder(poId) },
                )
            }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.quotationActions(
    quotation: QuotationOut,
    registerPoId: String?,
    saving: Boolean,
    rejectReason: String,
    onRejectReasonChange: (String) -> Unit,
    onAccept: () -> Unit,
    onReject: () -> Unit,
    onAmend: () -> Unit,
    onEdit: () -> Unit,
    onCapturePo: () -> Unit,
    onViewPo: (String) -> Unit,
) {
    when (quotation.status) {
        "draft" -> {
            item {
                SecondaryButton(
                    text = "Edit draft lines",
                    onClick = onEdit,
                    enabled = !saving,
                )
            }
            item {
                Text(
                    text = "Field users prepare drafts only. The web office submits " +
                        "the draft for Accounts approval, verifies stock and issues it " +
                        "to the customer.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        "issued" -> {
            item {
                PrimaryButton(
                    text = "Field visitor recorded customer acceptance",
                    onClick = onAccept,
                    loading = saving,
                )
            }
            item {
                SecondaryButton(
                    text = "Capture customer PO",
                    onClick = onCapturePo,
                    enabled = !saving,
                )
            }
            item {
                AnitaCard {
                    SectionLabel("Reject quotation")
                    Spacer(Modifier.height(8.dp))
                    AnitaTextField(
                        value = rejectReason,
                        onValueChange = onRejectReasonChange,
                        label = "Reason (required)",
                        singleLine = false,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = quotationRejectReasonError(rejectReason)
                            ?: "The rejection reason is recorded with the quotation.",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (quotationRejectReasonError(rejectReason) != null) {
                            MaterialTheme.colorScheme.error
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        },
                    )
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(
                        text = "Reject quotation",
                        onClick = onReject,
                        enabled = !saving && quotationRejectReasonError(rejectReason) == null,
                    )
                }
            }
            item {
                SecondaryButton(
                    text = "Amend (new version)",
                    onClick = onAmend,
                    enabled = !saving,
                )
            }
        }
        "accepted" -> {
            if (registerPoId != null) {
                item {
                    PrimaryButton(
                        text = "View purchase order",
                        onClick = { onViewPo(registerPoId) },
                    )
                }
            } else {
                item {
                    PrimaryButton(
                        text = "Capture customer PO",
                        onClick = onCapturePo,
                    )
                }
            }
            item {
                SecondaryButton(
                    text = "Amend (new version)",
                    onClick = onAmend,
                    enabled = !saving,
                )
            }
        }
        "pending_approval" -> {
            item {
                AnitaCard {
                    Text(
                        text = "This quotation is waiting for Accounts approval. " +
                            "After approval it moves to inventory stock verification " +
                            "and the office issues it to the customer.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        "commercial_approved" -> {
            item {
                AnitaCard {
                    Text(
                        text = "Accounts approved this quotation. It is waiting for " +
                            "inventory stock verification before the office issues it " +
                            "to the customer.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        "inventory_verified" -> {
            item {
                AnitaCard {
                    Text(
                        text = "Stock verification passed. The office will issue this " +
                            "quotation to the customer and assign its number.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        "rejected", "expired" -> {
            item {
                PrimaryButton(
                    text = "Amend (new version)",
                    onClick = onAmend,
                    loading = saving,
                )
            }
            item {
                Text(
                    text = "Amending creates a new draft version; this record stays as history.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}
