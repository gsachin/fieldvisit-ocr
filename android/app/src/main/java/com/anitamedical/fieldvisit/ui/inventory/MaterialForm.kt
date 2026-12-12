package com.anitamedical.fieldvisit.ui.inventory

import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.data.MaterialTxnCreate

fun barcodeValue(raw: String?): String? =
    raw?.trim()?.takeIf { it.isNotBlank() }

data class MaterialForm(
    val selected: MaterialOut? = null,
    val quantity: String = "",
    val transactionType: String = "used",
    val direction: String = "increase",
    val reason: String = "",
    val evidencePath: String? = null,
) {
    fun quantityValue(): Double? =
        quantity.trim().replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 }

    fun missingFields(): List<String> = buildList {
        if (selected == null) add("material")
        if (quantityValue() == null) add("quantity")
        if (
            transactionType == "adjustment" &&
            direction == "decrease" &&
            reason.isBlank()
        ) {
            add("reason")
        }
    }

    fun toRequest(evidenceAttachmentId: String?): MaterialTxnCreate? {
        val material = selected ?: return null
        val value = quantityValue() ?: return null
        return MaterialTxnCreate(
            materialId = material.id,
            transactionType = transactionType,
            direction = direction,
            quantity = value,
            unit = material.unit,
            reason = reason.trim().ifBlank { null },
            evidenceAttachmentId = evidenceAttachmentId,
        )
    }
}
