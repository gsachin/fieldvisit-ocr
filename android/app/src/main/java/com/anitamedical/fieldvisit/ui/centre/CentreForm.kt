package com.anitamedical.fieldvisit.ui.centre

import androidx.compose.runtime.saveable.listSaver
import com.anitamedical.fieldvisit.data.CentreAddress
import com.anitamedical.fieldvisit.data.CentreExtraction
import com.anitamedical.fieldvisit.data.ProposalAddress
import com.anitamedical.fieldvisit.data.ProposalCentre
import com.anitamedical.fieldvisit.data.ProposalCreate
import com.anitamedical.fieldvisit.data.ProposalLocation
import com.anitamedical.fieldvisit.data.ProposalOut
import com.anitamedical.fieldvisit.util.gstinValidationError
import com.anitamedical.fieldvisit.util.panValidationError
import com.anitamedical.fieldvisit.util.pinValidationError
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

data class CentreForm(
    val centreName: String = "",
    val ownerName: String = "",
    val contactName: String = "",
    val phones: List<String> = listOf(""),
    val services: List<String> = listOf(""),
    val workingHours: String = "",
    val centreCode: String = "",
    val gstin: String = "",
    val pan: String = "",
    val line1: String = "",
    val line2: String = "",
    val locality: String = "",
    val district: String = "",
    val state: String = "",
    val pin: String = "",
    val postOffice: String = "",
    val postOfficeName: String = "",
) {
    fun missingFields(): List<String> = buildList {
        if (centreName.isBlank()) add("centre_name")
        if (phones.none { it.isNotBlank() }) add("phones")
        if (line1.isBlank()) add("address.line1")
        if (pinValidationError(pin, required = true) != null) add("address.pin")
        if (district.isBlank()) add("address.district")
    }

    /**
     * Specific validation messages keyed by form field. Mandatory fields use
     * "address.line1"/"address.pin"/"address.district" so the existing
     * "Still needed" mapping keeps working; optional tax IDs only report when
     * the user typed a value.
     */
    fun fieldErrors(): Map<String, String> = buildMap {
        if (centreName.isBlank()) put("centre_name", "Centre name is required.")
        if (phones.none { it.isNotBlank() }) {
            put("phones", "At least one phone number is required.")
        }
        if (line1.isBlank()) put("address.line1", "Address line 1 is required.")
        pinValidationError(pin, required = true)?.let { put("address.pin", it) }
        if (district.isBlank()) put("address.district", "District is required.")
        gstinValidationError(gstin)?.let { put("gstin", it) }
        panValidationError(pan)?.let { put("pan", it) }
    }

    fun toProposal(
        submissionId: String,
        requestedByPhone: String,
        location: ProposalLocation?,
        supersedesRequestId: String? = null,
        reason: String? = null,
        duplicateCandidateId: String? = null,
    ): ProposalCreate {
        val effectivePostOffice = postOffice.trim().ifBlank { postOfficeName.trim() }
        return ProposalCreate(
            submissionId = submissionId,
            requestedByPhone = requestedByPhone,
            centre = ProposalCentre(
                centreName = centreName.trim(),
                ownerName = ownerName.trim().ifBlank { null },
                contactName = contactName.trim().ifBlank { null },
                phones = clean(phones),
                services = clean(services),
                workingHours = workingHours.trim().ifBlank { null },
                centreCode = centreCode.trim().ifBlank { null },
                gstin = gstin.trim().ifBlank { null },
                pan = pan.trim().ifBlank { null },
            ),
            address = ProposalAddress(
                line1 = line1.trim(),
                line2 = line2.trim().ifBlank { null },
                locality = locality.trim().ifBlank { null },
                district = district.trim().ifBlank { null },
                state = state.trim().ifBlank { null },
                pin = pin.trim().ifBlank { null },
                postOffice = effectivePostOffice.ifBlank { null },
                postOfficeName = postOfficeName.trim().ifBlank { null },
            ),
            location = location,
            duplicateCandidateId = duplicateCandidateId,
            reason = reason,
            supersedesRequestId = supersedesRequestId,
        )
    }

    fun toPatchData(): Map<String, JsonElement> {
        val effectivePostOffice = postOffice.trim().ifBlank { postOfficeName.trim() }
        return mapOf(
            "centre_name" to centreName.json(),
            "owner_name" to ownerName.json(),
            "contact_name" to contactName.json(),
            "phones" to JsonArray(clean(phones).map { JsonPrimitive(it) }),
            "services" to JsonArray(clean(services).map { JsonPrimitive(it) }),
            "working_hours" to workingHours.json(),
            "centre_code" to centreCode.json(),
            "address" to buildJsonObject {
                put("line1", line1.json())
                put("line2", line2.json())
                put("locality", locality.json())
                put("district", district.json())
                put("state", state.json())
                put("pin", pin.json())
                put("post_office", effectivePostOffice.json())
                put("post_office_name", postOfficeName.json())
            },
        )
    }

    companion object {
        fun from(extraction: CentreExtraction): CentreForm = CentreForm(
            centreName = extraction.centreName.orEmpty(),
            ownerName = extraction.ownerName.orEmpty(),
            contactName = extraction.contactName.orEmpty(),
            phones = extraction.phones.ifEmpty { listOf("") },
            services = extraction.services.ifEmpty { listOf("") },
            workingHours = extraction.workingHours.orEmpty(),
            centreCode = extraction.centreCode.orEmpty(),
            line1 = extraction.address.line1.orEmpty(),
            line2 = extraction.address.line2.orEmpty(),
            locality = extraction.address.locality.orEmpty(),
            district = extraction.address.district.orEmpty(),
            state = extraction.address.state.orEmpty(),
            pin = extraction.address.pin.orEmpty(),
            postOffice = extraction.address.postOffice?.takeIf { it.isNotBlank() }
                ?: extraction.address.postOfficeName.orEmpty(),
            postOfficeName = extraction.address.postOfficeName.orEmpty(),
        )

        fun emptyForManual(): CentreForm = CentreForm()

        /** G3 / AND-02: pre-fill every value of a returned request for edit and resubmit. */
        fun fromProposal(proposal: ProposalOut): CentreForm {
            val values = proposal.proposedValues ?: proposal.previousValues
            val centre = values?.centre
            val address = values?.address
            return CentreForm(
                centreName = centre?.centreName.orEmpty(),
                ownerName = centre?.ownerName.orEmpty(),
                contactName = centre?.contactName.orEmpty(),
                phones = centre?.phones?.ifEmpty { listOf("") } ?: listOf(""),
                services = centre?.services?.ifEmpty { listOf("") } ?: listOf(""),
                workingHours = centre?.workingHours.orEmpty(),
                centreCode = centre?.centreCode.orEmpty(),
                gstin = centre?.gstin.orEmpty(),
                line1 = address?.line1.orEmpty(),
                line2 = address?.line2.orEmpty(),
                locality = address?.locality.orEmpty(),
                district = address?.district.orEmpty(),
                state = address?.state.orEmpty(),
                pin = address?.pin.orEmpty(),
                postOffice = address?.postOffice?.takeIf { it.isNotBlank() }
                    ?: address?.postOfficeName.orEmpty(),
                postOfficeName = address?.postOfficeName.orEmpty(),
            )
        }

        private fun clean(values: List<String>): List<String> =
            values.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
    }
}

const val CENTRE_CODE_GENERATED_ON_APPROVAL = "Generated on approval"

/** T8/WEB-04: review screen label when the centre code will be generated on approval. */
fun centreCodeReviewLabel(centreCode: String): String =
    centreCode.trim().ifBlank { CENTRE_CODE_GENERATED_ON_APPROVAL }

fun CentreForm.addressSummary(): String = listOf(
    line1,
    line2,
    locality,
    district,
    state,
    pin,
).map { it.trim() }.filter { it.isNotEmpty() }.joinToString(", ")

private fun String.json(): JsonElement =
    if (isBlank()) JsonNull else JsonPrimitive(trim())

val CentreFormSaver = listSaver<CentreForm, String>(
    save = { form ->
        listOf(
            form.centreName,
            form.ownerName,
            form.contactName,
            form.phones.joinToString("\n"),
            form.services.joinToString("\n"),
            form.workingHours,
            form.centreCode,
            form.line1,
            form.line2,
            form.locality,
            form.district,
            form.state,
            form.pin,
            form.postOffice,
            form.postOfficeName,
            form.gstin,
            form.pan,
        )
    },
    restore = { values ->
        CentreForm(
            centreName = values[0],
            ownerName = values[1],
            contactName = values[2],
            phones = values[3].split("\n").ifEmpty { listOf("") },
            services = values[4].split("\n").ifEmpty { listOf("") },
            workingHours = values[5],
            centreCode = values[6],
            line1 = values[7],
            line2 = values[8],
            locality = values[9],
            district = values[10],
            state = values[11],
            pin = values[12],
            postOffice = values[13],
            postOfficeName = values[14],
            gstin = values.getOrElse(15) { "" },
            pan = values.getOrElse(16) { "" },
        )
    },
)

// Keep the address type referenced here so a future form version can expose it.
@Suppress("unused")
private fun CentreAddress.isBlankAddress(): Boolean =
    line1.isNullOrBlank() && locality.isNullOrBlank() && district.isNullOrBlank()
