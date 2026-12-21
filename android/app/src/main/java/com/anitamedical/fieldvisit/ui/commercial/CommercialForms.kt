package com.anitamedical.fieldvisit.ui.commercial

import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.data.PurchaseOrderCreateRequest
import com.anitamedical.fieldvisit.data.PurchaseOrderLineIn
import com.anitamedical.fieldvisit.data.QuotationCreateRequest
import com.anitamedical.fieldvisit.data.QuotationLineIn
import com.anitamedical.fieldvisit.data.QuotationLineOut
import com.anitamedical.fieldvisit.data.QuotationUpdateRequest
import java.math.BigDecimal
import java.math.RoundingMode

// Pure form/validation logic for the MOD-04 quotation + PO screens.
// Bounds mirror the backend schemas (api_schemas/commercial.py): the
// server re-validates everything and remains authoritative for totals.

private const val MAX_RATE_PAISE = 1_000_000_000L
private const val MAX_QUANTITY = 1_000_000.0

/** Rupees text (Indian grouping commas allowed) → paise, half-up. */
fun parseRupeesToPaise(raw: String): Long? {
    val cleaned = raw.trim().replace(",", "").replace(" ", "")
    if (cleaned.isEmpty()) return null
    val value = runCatching { BigDecimal(cleaned) }.getOrNull() ?: return null
    val paise = value.multiply(BigDecimal(100)).setScale(0, RoundingMode.HALF_UP)
    val result = runCatching { paise.longValueExact() }.getOrNull() ?: return null
    return result.takeIf { it in 0..MAX_RATE_PAISE }
}

/** Percent text ("18", "2.5") → basis points (1800, 250). */
fun parsePercentToBp(raw: String): Int? {
    val cleaned = raw.trim().replace(",", "").replace("%", "").replace(" ", "")
    if (cleaned.isEmpty()) return null
    val value = runCatching { BigDecimal(cleaned) }.getOrNull() ?: return null
    val bp = value.multiply(BigDecimal(100)).setScale(0, RoundingMode.HALF_UP)
    val result = runCatching { bp.intValueExact() }.getOrNull() ?: return null
    return result.takeIf { it in 0..10_000 }
}

fun paiseToRupeesText(paise: Long): String =
    BigDecimal(paise).movePointLeft(2).stripTrailingZeros().toPlainString()

fun bpToPercentText(bp: Int): String =
    BigDecimal(bp).movePointLeft(2).stripTrailingZeros().toPlainString()

fun formatQuantity(quantity: Double): String =
    if (quantity == quantity.toLong().toDouble()) {
        quantity.toLong().toString()
    } else {
        BigDecimal(quantity.toString()).stripTrailingZeros().toPlainString()
    }

private fun parseQuantity(raw: String): Double? {
    val value = raw.trim().replace(',', '.').toDoubleOrNull() ?: return null
    return value.takeIf { it > 0 && it <= MAX_QUANTITY }
}

data class QuotationLineForm(
    val kind: String = "service",
    val materialId: String? = null,
    val materialLabel: String? = null,
    val description: String = "",
    val hsnSac: String = "",
    val quantity: String = "",
    val rateRupees: String = "",
    val discountRupees: String = "",
    val gstPercent: String = "18",
    val unit: String = "",
) {
    fun quantityValue(): Double? = parseQuantity(quantity)

    fun ratePaise(): Long? = parseRupeesToPaise(rateRupees)

    fun discountPaise(): Long =
        if (discountRupees.isBlank()) 0L else parseRupeesToPaise(discountRupees) ?: -1L

    fun gstRateBp(): Int? = parsePercentToBp(gstPercent)

    fun issues(): List<String> = buildList {
        if (description.isBlank()) add("description")
        if (kind == "part" && materialId == null) add("part material")
        if (quantityValue() == null) add("quantity")
        if (ratePaise() == null) add("rate")
        if (discountPaise() < 0) add("discount")
        if (gstRateBp() == null) add("GST %")
        if (hsnSac.trim().length > 20) add("HSN/SAC (max 20 chars)")
    }

    fun toLine(): QuotationLineIn? {
        if (issues().isNotEmpty()) return null
        return QuotationLineIn(
            kind = kind,
            materialId = materialId,
            description = description.trim(),
            hsnSac = hsnSac.trim().takeIf { it.isNotBlank() },
            quantity = quantityValue()!!,
            unit = unit.trim().takeIf { it.isNotBlank() },
            ratePaise = ratePaise()!!,
            discountPaise = discountPaise(),
            gstRateBp = gstRateBp()!!,
        )
    }

    companion object {
        fun fromMaterial(material: MaterialOut): QuotationLineForm =
            QuotationLineForm(
                kind = "part",
                materialId = material.id,
                materialLabel = "${material.code} · ${material.name}",
                description = material.name,
                hsnSac = material.hsnSac.orEmpty(),
                // MW-05: only price-visible roles get a prefilled rate; other
                // roles enter the negotiated rate manually.
                rateRupees = if (material.priceVisible && material.unitPriceMinor != null) {
                    paiseToRupeesText(material.unitPriceMinor.toLong())
                } else {
                    ""
                },
                gstPercent = material.gstRateBp?.let(::bpToPercentText) ?: "18",
                unit = material.unit,
            )

        fun fromQuotationLine(line: QuotationLineOut): QuotationLineForm =
            QuotationLineForm(
                kind = line.kind,
                materialId = line.materialId,
                description = line.description,
                hsnSac = line.hsnSac.orEmpty(),
                quantity = formatQuantity(line.quantity),
                rateRupees = paiseToRupeesText(line.ratePaise),
                discountRupees = paiseToRupeesText(line.discountPaise),
                gstPercent = bpToPercentText(line.gstRateBp),
                unit = line.unit.orEmpty(),
            )
    }
}

data class QuotationForm(
    val lines: List<QuotationLineForm> = listOf(QuotationLineForm()),
    val validUntil: String? = null,
) {
    fun missingFields(): List<String> = buildList {
        if (lines.isEmpty()) add("at least one line")
        lines.forEachIndexed { index, line ->
            line.issues().forEach { issue -> add("line ${index + 1} $issue") }
        }
    }

    private fun lineRequests(): List<QuotationLineIn>? {
        if (missingFields().isNotEmpty()) return null
        return lines.mapNotNull { it.toLine() }
    }

    fun toCreateRequest(ticketId: String): QuotationCreateRequest? =
        lineRequests()?.let { lines ->
            QuotationCreateRequest(
                ticketId = ticketId,
                lines = lines,
                validUntil = validUntil,
            )
        }

    fun toUpdateRequest(): QuotationUpdateRequest? =
        lineRequests()?.let { lines ->
            QuotationUpdateRequest(lines = lines, validUntil = validUntil)
        }
}

data class PurchaseOrderLineForm(
    val description: String = "",
    val hsnSac: String = "",
    val quantity: String = "",
    val rateRupees: String = "",
    val discountRupees: String = "",
    val gstPercent: String = "18",
) {
    fun quantityValue(): Double? = parseQuantity(quantity)

    fun ratePaise(): Long? = parseRupeesToPaise(rateRupees)

    fun discountPaise(): Long =
        if (discountRupees.isBlank()) 0L else parseRupeesToPaise(discountRupees) ?: -1L

    fun gstRateBp(): Int? = parsePercentToBp(gstPercent)

    fun issues(): List<String> = buildList {
        if (description.isBlank()) add("description")
        if (quantityValue() == null) add("quantity")
        if (ratePaise() == null) add("rate")
        if (discountPaise() < 0) add("discount")
        if (gstRateBp() == null) add("GST %")
        if (hsnSac.trim().length > 20) add("HSN/SAC (max 20 chars)")
    }

    fun toLine(): PurchaseOrderLineIn? {
        if (issues().isNotEmpty()) return null
        return PurchaseOrderLineIn(
            description = description.trim(),
            hsnSac = hsnSac.trim().takeIf { it.isNotBlank() },
            quantity = quantityValue()!!,
            ratePaise = ratePaise()!!,
            discountPaise = discountPaise(),
            gstRateBp = gstRateBp()!!,
        )
    }

    companion object {
        fun fromQuotationLine(line: QuotationLineOut): PurchaseOrderLineForm =
            PurchaseOrderLineForm(
                description = line.description,
                hsnSac = line.hsnSac.orEmpty(),
                quantity = formatQuantity(line.quantity),
                rateRupees = paiseToRupeesText(line.ratePaise),
                discountRupees = paiseToRupeesText(line.discountPaise),
                gstPercent = bpToPercentText(line.gstRateBp),
            )
    }
}

data class PurchaseOrderForm(
    val poNumber: String = "",
    val poDate: String? = null,
    val lines: List<PurchaseOrderLineForm> = emptyList(),
) {
    fun missingFields(): List<String> = buildList {
        if (poNumber.isBlank()) add("customer PO number")
        if (lines.isEmpty()) add("at least one line")
        lines.forEachIndexed { index, line ->
            line.issues().forEach { issue -> add("line ${index + 1} $issue") }
        }
    }

    fun toRequest(quotationId: String): PurchaseOrderCreateRequest? {
        if (missingFields().isNotEmpty()) return null
        return PurchaseOrderCreateRequest(
            quotationId = quotationId,
            poNumber = poNumber.trim(),
            poDate = poDate,
            lines = lines.mapNotNull { it.toLine() },
        )
    }
}
