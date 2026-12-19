package com.anitamedical.fieldvisit.ui.equipment

import com.anitamedical.fieldvisit.data.EquipmentCreate
import com.anitamedical.fieldvisit.data.EquipmentModelOut
import com.anitamedical.fieldvisit.data.NameplateExtraction

data class EquipmentForm(
    val make: String = "",
    val modelText: String = "",
    val modelId: String? = null,
    val modelDisplay: String = "",
    val serialNumber: String = "",
    val assetRef: String = "",
    val nameplateAttachmentId: String? = null,
) {
    fun missingFields(): List<String> = buildList {
        if (make.isBlank()) add("make")
        if (modelText.isBlank()) add("model")
        if (serialNumber.isBlank()) add("serial number")
    }

    fun selectModel(model: EquipmentModelOut): EquipmentForm = copy(
        make = model.brand?.takeIf { it.isNotBlank() } ?: make,
        modelText = model.name,
        modelId = model.id,
        modelDisplay = listOf(model.name, model.productCode).joinToString(" · "),
    )

    fun editModelText(value: String): EquipmentForm = copy(
        modelText = value,
        modelId = null,
        modelDisplay = "",
    )

    fun toRequest(centreId: String): EquipmentCreate = EquipmentCreate(
        centreId = centreId,
        make = make.trim().ifBlank { null },
        modelId = modelId,
        modelText = modelText.trim().ifBlank { null },
        serialNumber = serialNumber.trim().ifBlank { null },
        assetRef = assetRef.trim().ifBlank { null },
        nameplateAttachmentId = nameplateAttachmentId,
    )

    companion object {
        fun from(
            extraction: NameplateExtraction,
            nameplateAttachmentId: String? = null,
        ): EquipmentForm = EquipmentForm(
            make = extraction.make.orEmpty(),
            modelText = extraction.model.orEmpty(),
            serialNumber = extraction.serialNumber.orEmpty(),
            nameplateAttachmentId = nameplateAttachmentId,
        )
    }
}
