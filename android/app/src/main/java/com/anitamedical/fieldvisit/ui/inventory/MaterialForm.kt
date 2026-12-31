package com.anitamedical.fieldvisit.ui.inventory

import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.data.MaterialTxnCreate

fun barcodeValue(raw: String?): String? =
    raw?.trim()?.takeIf { it.isNotBlank() }

/** DG-MM-01 default condition for a movement type/direction. */
fun defaultCondition(
    transactionType: String,
    direction: String = "increase",
): String = when {
    transactionType in setOf("used", "damaged", "replaced") -> "used"
    transactionType == "adjustment" && direction == "decrease" -> "used"
    else -> "new"
}

data class MaterialForm(
    val selected: MaterialOut? = null,
    val quantity: String = "",
    val transactionType: String = "used",
    val condition: String = defaultCondition("used"),
    val direction: String = "increase",
    val reason: String = "",
    val evidencePath: String? = null,
) {
    fun quantityValue(): Double? =
        quantity.trim().replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 }

    fun missingFields(): List<String> = buildList {
        if (selected == null) add("material")
        if (quantityValue() == null) add("quantity")
        // F-05: an approved REPLACED movement blocks completion until it has
        // replacement evidence; require the photo at entry time.
        if (transactionType == "replaced" && evidencePath.isNullOrBlank()) {
            add("replacement photo")
        }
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
            condition = condition,
            direction = direction,
            quantity = value,
            unit = material.unit,
            reason = reason.trim().ifBlank { null },
            evidenceAttachmentId = evidenceAttachmentId,
        )
    }
}
