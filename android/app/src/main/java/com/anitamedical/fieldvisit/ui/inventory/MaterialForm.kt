package com.anitamedical.fieldvisit.ui.inventory

import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.data.MaterialTxnCreate

data class MaterialForm(
    val selected: MaterialOut? = null,
    val quantity: String = "",
    val transactionType: String = "used",
    val reason: String = "",
    val evidencePath: String? = null,
) {
    fun quantityValue(): Double? =
        quantity.trim().replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 }

    fun missingFields(): List<String> = buildList {
        if (selected == null) add("material")
        if (quantityValue() == null) add("quantity")
    }

    fun toRequest(evidenceAttachmentId: String?): MaterialTxnCreate? {
        val material = selected ?: return null
        val value = quantityValue() ?: return null
        return MaterialTxnCreate(
            materialId = material.id,
            transactionType = transactionType,
            quantity = value,
            unit = material.unit,
            reason = reason.trim().ifBlank { null },
            evidenceAttachmentId = evidenceAttachmentId,
        )
    }
}
