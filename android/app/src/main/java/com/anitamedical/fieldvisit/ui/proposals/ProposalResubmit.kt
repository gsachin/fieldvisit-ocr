package com.anitamedical.fieldvisit.ui.proposals

import com.anitamedical.fieldvisit.data.ProposalLocation
import com.anitamedical.fieldvisit.data.ProposalOut
import com.anitamedical.fieldvisit.data.UpdateRequestCreate
import com.anitamedical.fieldvisit.ui.components.Tone
import com.anitamedical.fieldvisit.util.gstinValidationError
import com.anitamedical.fieldvisit.util.pinValidationError
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

internal fun proposalCardStatusLabel(proposal: ProposalOut): String = when {
    proposal.supersededByRequestId != null -> "Resubmitted"
    proposal.status == "returned" -> "Needs changes"
    else -> proposalStatusLabel(proposal.status)
}

internal fun proposalCardTone(proposal: ProposalOut): Tone = when {
    proposal.supersededByRequestId != null -> Tone.Info
    proposal.status == "returned" -> Tone.Warning
    else -> proposalTone(proposal.status)
}

internal fun canEditAndResubmit(proposal: ProposalOut): Boolean =
    proposal.status == "returned" && proposal.supersededByRequestId == null

/**
 * G3 / AND-02 (T6): editable fields for a returned update change request.
 * Null means the original request did not include that field; only present
 * fields are sent back so resubmitting without edits reproduces the original
 * changes and partial address exactly.
 */
data class UpdateResubmitForm(
    val centreName: String? = null,
    val centreCode: String? = null,
    val ownerName: String? = null,
    val contactName: String? = null,
    val phones: List<String>? = null,
    val services: List<String>? = null,
    val workingHours: String? = null,
    val gstin: String? = null,
    val line1: String? = null,
    val line2: String? = null,
    val locality: String? = null,
    val district: String? = null,
    val state: String? = null,
    val pin: String? = null,
    val postOffice: String? = null,
    val postOfficeName: String? = null,
    val location: ProposalLocation? = null,
    val reason: String? = null,
) {
    /** Specific validation messages for the editable tax/address fields. */
    fun validationErrors(): Map<String, String> = buildMap {
        gstin?.let { value -> gstinValidationError(value)?.let { put("gstin", it) } }
        pin?.let { value -> pinValidationError(value, required = true)?.let { put("pin", it) } }
    }

    val hasCentreChanges: Boolean
        get() = listOfNotNull(
            centreName,
            centreCode,
            ownerName,
            contactName,
            phones,
            services,
            workingHours,
            gstin,
        ).isNotEmpty()

    val hasAddressChanges: Boolean
        get() = listOfNotNull(
            line1,
            line2,
            locality,
            district,
            state,
            pin,
            postOffice,
            postOfficeName,
        ).isNotEmpty()

    fun toRequest(
        requestedByPhone: String?,
        supersedesRequestId: String,
    ): UpdateRequestCreate {
        val changes = buildJsonObject {
            centreName?.let { put("centre_name", JsonPrimitive(it)) }
            centreCode?.let { put("centre_code", JsonPrimitive(it)) }
            ownerName?.let { put("owner_name", JsonPrimitive(it)) }
            contactName?.let { put("contact_name", JsonPrimitive(it)) }
            phones?.let { put("phones", JsonArray(it.map(::JsonPrimitive))) }
            services?.let { put("services", JsonArray(it.map(::JsonPrimitive))) }
            workingHours?.let { put("working_hours", JsonPrimitive(it)) }
            gstin?.let { put("gstin", JsonPrimitive(it)) }
        }
        val address = buildJsonObject {
            line1?.let { put("line1", JsonPrimitive(it)) }
            line2?.let { put("line2", JsonPrimitive(it)) }
            locality?.let { put("locality", JsonPrimitive(it)) }
            district?.let { put("district", JsonPrimitive(it)) }
            state?.let { put("state", JsonPrimitive(it)) }
            pin?.let { put("pin", JsonPrimitive(it)) }
            postOffice?.let { put("post_office", JsonPrimitive(it)) }
            postOfficeName?.let { put("post_office_name", JsonPrimitive(it)) }
        }.takeIf { it.isNotEmpty() }
        return UpdateRequestCreate(
            requestedByPhone = requestedByPhone,
            changes = changes,
            address = address,
            location = location,
            reason = reason,
            supersedesRequestId = supersedesRequestId,
        )
    }

    companion object {
        fun from(proposal: ProposalOut): UpdateResubmitForm {
            val values = proposal.proposedValues
            val centre = values?.changes
            val address = values?.address
            return UpdateResubmitForm(
                centreName = centre?.centreName,
                centreCode = centre?.centreCode,
                ownerName = centre?.ownerName,
                contactName = centre?.contactName,
                phones = centre?.phones?.takeIf { it.isNotEmpty() },
                services = centre?.services?.takeIf { it.isNotEmpty() },
                workingHours = centre?.workingHours,
                gstin = centre?.gstin,
                line1 = address?.line1,
                line2 = address?.line2,
                locality = address?.locality,
                district = address?.district,
                state = address?.state,
                pin = address?.pin,
                postOffice = address?.postOffice?.takeIf { it.isNotBlank() }
                    ?: address?.postOfficeName,
                postOfficeName = address?.postOfficeName,
                location = values?.location,
                reason = proposal.reason,
            )
        }
    }
}
