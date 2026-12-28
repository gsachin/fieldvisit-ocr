package com.anitamedical.fieldvisit.ui.proposals

import com.anitamedical.fieldvisit.data.CentreAddress
import com.anitamedical.fieldvisit.data.ProposalCentreValues
import com.anitamedical.fieldvisit.data.ProposalLocation
import com.anitamedical.fieldvisit.data.ProposalOut
import com.anitamedical.fieldvisit.data.ProposalReadiness
import com.anitamedical.fieldvisit.data.ProposalSubmissionSummary
import com.anitamedical.fieldvisit.ui.components.Tone
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

internal const val DETAIL_NONE = "—"

internal data class ProposalDetailField(
    val label: String,
    val value: String,
)

internal data class ProposalDetailSection(
    val title: String,
    val fields: List<ProposalDetailField>,
)

internal fun proposalStatusLabel(status: String): String =
    status.replaceFirstChar { it.uppercase() }

internal fun proposalKindLabel(kind: String): String =
    if (kind == "create") "New centre" else "Update"

internal fun proposalTone(status: String): Tone = when (status) {
    "approved" -> Tone.Success
    "rejected" -> Tone.Danger
    "returned" -> Tone.Neutral
    else -> Tone.Warning
}

internal fun formatDate(value: String?): String {
    if (value.isNullOrBlank()) return ""
    val instant = runCatching { OffsetDateTime.parse(value).toInstant() }.getOrNull()
        ?: runCatching {
            LocalDateTime.parse(value).toInstant(ZoneOffset.UTC)
        }.getOrNull()
        ?: return value
    return instant
        .atZone(ZoneId.systemDefault())
        .format(DateTimeFormatter.ofPattern("d MMM yyyy, h:mm a"))
}

private fun textOrDash(value: String?): String =
    value?.takeIf { it.isNotBlank() } ?: DETAIL_NONE

private fun listOrDash(values: List<String>): String =
    values.filter { it.isNotBlank() }.joinToString(", ").ifBlank { DETAIL_NONE }

private fun numberOrDash(value: Number?): String = value?.toString() ?: DETAIL_NONE

private fun dateOrDash(value: String?): String =
    formatDate(value).ifBlank { DETAIL_NONE }

/**
 * G3 / AND-01: read-only detail content. Every field returned by
 * GET /v1/change-requests/{id} is represented in a labelled section so field
 * users can see exactly what was submitted, its status and reviewer comment.
 */
internal fun proposalDetailSections(proposal: ProposalOut): List<ProposalDetailSection> {
    val sections = mutableListOf<ProposalDetailSection>()
    val proposed = proposal.proposedValues
    if (proposed != null) {
        proposed.centre?.let { centre ->
            sections += ProposalDetailSection("Centre", centreFields(centre))
        }
        proposed.address?.let { address ->
            if (proposal.kind == "update") {
                val changed = changedAddressFields(address)
                if (changed.isNotEmpty()) {
                    sections += ProposalDetailSection("Address changes", changed)
                }
            } else {
                sections += ProposalDetailSection("Address", addressFields(address))
            }
        }
        proposed.location?.let { location ->
            sections += ProposalDetailSection("Location", locationFields(location))
        }
        proposed.changes?.let { changes ->
            val changed = changedCentreFields(changes)
            if (changed.isNotEmpty()) {
                sections += ProposalDetailSection("Requested changes", changed)
            }
        }
    }
    val previous = proposal.previousValues
    if (previous != null) {
        previous.centre?.let { centre ->
            sections += ProposalDetailSection("Previous centre", centreFields(centre))
        }
        previous.address?.let { address ->
            sections += ProposalDetailSection("Previous address", addressFields(address))
        }
        previous.location?.let { location ->
            sections += ProposalDetailSection("Previous location", locationFields(location))
        }
    }
    proposal.readiness?.let { readiness ->
        sections += ProposalDetailSection("Readiness", readinessFields(readiness))
    }
    proposal.submissionSummary?.let { summary ->
        sections += ProposalDetailSection("Submission summary", submissionFields(summary))
    }
    sections += ProposalDetailSection(
        title = "Request details",
        fields = listOf(
            ProposalDetailField("Request ID", textOrDash(proposal.id)),
            ProposalDetailField("Centre ID", textOrDash(proposal.centreId)),
            ProposalDetailField(
                "Request type",
                "${proposalKindLabel(proposal.kind)} (${textOrDash(proposal.kind)})",
            ),
            ProposalDetailField("Status", proposalStatusLabel(proposal.status)),
            ProposalDetailField("Reason", textOrDash(proposal.reason)),
            ProposalDetailField("Requester user ID", textOrDash(proposal.requesterUserId)),
            ProposalDetailField("Requested by", textOrDash(proposal.requesterName)),
            ProposalDetailField("Requester phone", textOrDash(proposal.requesterPhone)),
            ProposalDetailField("Submission ID", textOrDash(proposal.submissionId)),
            ProposalDetailField("Reviewer user ID", textOrDash(proposal.reviewerUserId)),
            ProposalDetailField("Reviewer", textOrDash(proposal.reviewerName)),
            ProposalDetailField("Reviewer comment", textOrDash(proposal.decisionComment)),
            ProposalDetailField("Created", dateOrDash(proposal.createdAt)),
            ProposalDetailField("Decided", dateOrDash(proposal.decidedAt)),
            ProposalDetailField(
                "Duplicate candidate ID",
                textOrDash(proposal.duplicateCandidateId),
            ),
            ProposalDetailField(
                "Duplicate of centre ID",
                textOrDash(proposal.duplicateOfCentreId),
            ),
            ProposalDetailField(
                "Age (hours)",
                proposal.ageHours?.toString() ?: DETAIL_NONE,
            ),
            ProposalDetailField("Evidence count", proposal.evidenceCount.toString()),
            ProposalDetailField(
                "Supersedes request ID",
                textOrDash(proposal.supersedesRequestId),
            ),
            ProposalDetailField(
                "Superseded by request ID",
                textOrDash(proposal.supersededByRequestId),
            ),
            ProposalDetailField("Queue position", numberOrDash(proposal.queuePosition)),
            ProposalDetailField("Queue total", numberOrDash(proposal.queueTotal)),
            ProposalDetailField(
                "Next pending request ID",
                textOrDash(proposal.nextPendingRequestId),
            ),
            ProposalDetailField(
                "Previous centre version",
                numberOrDash(previous?.centreVersion),
            ),
        ),
    )
    return sections
}

private fun centreFields(centre: ProposalCentreValues): List<ProposalDetailField> = listOf(
    ProposalDetailField("Centre name", textOrDash(centre.centreName)),
    ProposalDetailField("Centre code", textOrDash(centre.centreCode)),
    ProposalDetailField("Owner", textOrDash(centre.ownerName)),
    ProposalDetailField("Contact", textOrDash(centre.contactName)),
    ProposalDetailField("Phones", listOrDash(centre.phones)),
    ProposalDetailField("Services", listOrDash(centre.services)),
    ProposalDetailField("Working hours", textOrDash(centre.workingHours)),
    ProposalDetailField("GSTIN", textOrDash(centre.gstin)),
    ProposalDetailField("PAN masked", textOrDash(centre.panMasked)),
    ProposalDetailField("PAN present", if (centre.panPresent) "Yes" else "No"),
    ProposalDetailField("Latitude", numberOrDash(centre.latitude)),
    ProposalDetailField("Longitude", numberOrDash(centre.longitude)),
)

private fun changedCentreFields(changes: ProposalCentreValues): List<ProposalDetailField> {
    val fields = mutableListOf<ProposalDetailField>()
    changes.centreName?.let { fields += ProposalDetailField("Centre name", it) }
    changes.centreCode?.let { fields += ProposalDetailField("Centre code", it) }
    changes.ownerName?.let { fields += ProposalDetailField("Owner", it) }
    changes.contactName?.let { fields += ProposalDetailField("Contact", it) }
    if (changes.phones.isNotEmpty()) {
        fields += ProposalDetailField("Phones", listOrDash(changes.phones))
    }
    if (changes.services.isNotEmpty()) {
        fields += ProposalDetailField("Services", listOrDash(changes.services))
    }
    changes.workingHours?.let { fields += ProposalDetailField("Working hours", it) }
    changes.gstin?.let { fields += ProposalDetailField("GSTIN", it) }
    if (changes.panMasked != null || changes.panPresent) {
        fields += ProposalDetailField("PAN masked", textOrDash(changes.panMasked))
        fields += ProposalDetailField("PAN present", if (changes.panPresent) "Yes" else "No")
    }
    changes.latitude?.let { fields += ProposalDetailField("Latitude", it.toString()) }
    changes.longitude?.let { fields += ProposalDetailField("Longitude", it.toString()) }
    return fields
}

private fun addressFields(address: CentreAddress): List<ProposalDetailField> = listOf(
    ProposalDetailField("Line 1", textOrDash(address.line1)),
    ProposalDetailField("Line 2", textOrDash(address.line2)),
    ProposalDetailField("Locality", textOrDash(address.locality)),
    ProposalDetailField("District", textOrDash(address.district)),
    ProposalDetailField("State", textOrDash(address.state)),
    ProposalDetailField("PIN", textOrDash(address.pin)),
    ProposalDetailField("Post office", textOrDash(address.postOffice)),
    ProposalDetailField("Post office name", textOrDash(address.postOfficeName)),
    ProposalDetailField("Latitude", numberOrDash(address.latitude)),
    ProposalDetailField("Longitude", numberOrDash(address.longitude)),
)

private fun changedAddressFields(address: CentreAddress): List<ProposalDetailField> {
    val fields = mutableListOf<ProposalDetailField>()
    address.line1?.let { fields += ProposalDetailField("Line 1", it) }
    address.line2?.let { fields += ProposalDetailField("Line 2", it) }
    address.locality?.let { fields += ProposalDetailField("Locality", it) }
    address.district?.let { fields += ProposalDetailField("District", it) }
    address.state?.let { fields += ProposalDetailField("State", it) }
    address.pin?.let { fields += ProposalDetailField("PIN", it) }
    address.postOffice?.let { fields += ProposalDetailField("Post office", it) }
    address.postOfficeName?.let { fields += ProposalDetailField("Post office name", it) }
    address.latitude?.let { fields += ProposalDetailField("Latitude", it.toString()) }
    address.longitude?.let { fields += ProposalDetailField("Longitude", it.toString()) }
    return fields
}

private fun locationFields(location: ProposalLocation): List<ProposalDetailField> = listOf(
    ProposalDetailField("Latitude", numberOrDash(location.latitude)),
    ProposalDetailField("Longitude", numberOrDash(location.longitude)),
)

private fun readinessFields(readiness: ProposalReadiness): List<ProposalDetailField> {
    val fields = mutableListOf<ProposalDetailField>()
    fields += ProposalDetailField("Ready", if (readiness.ready) "Yes" else "No")
    fields += ProposalDetailField("Blockers", listOrDash(readiness.blockers))
    fields += ProposalDetailField(
        "Duplicate candidate ID",
        textOrDash(readiness.duplicateCandidateId),
    )
    fields += ProposalDetailField(
        "Current centre version",
        numberOrDash(readiness.currentCentreVersion),
    )
    fields += ProposalDetailField(
        "Expected centre version",
        numberOrDash(readiness.expectedCentreVersion),
    )
    readiness.checks.forEachIndexed { index, check ->
        val label = check.label.ifBlank { check.key }.ifBlank { "Check ${index + 1}" }
        val value = buildString {
            append(check.status.ifBlank { DETAIL_NONE })
            if (check.key.isNotBlank()) append(" (").append(check.key).append(")")
            check.detail?.takeIf { it.isNotBlank() }?.let { append(" — ").append(it) }
        }
        fields += ProposalDetailField("Check ${index + 1}: $label", value)
    }
    readiness.duplicates.forEachIndexed { index, duplicate ->
        val value = buildString {
            append(duplicate.centreName.ifBlank { DETAIL_NONE })
            append(" · ").append(duplicate.centreId)
            duplicate.centreCode?.takeIf { it.isNotBlank() }?.let {
                append(" · ").append(it)
            }
            append(" · score ").append(numberOrDash(duplicate.score))
            if (duplicate.reasons.isNotEmpty()) {
                append(" · ").append(duplicate.reasons.joinToString(", "))
            }
        }
        fields += ProposalDetailField("Duplicate ${index + 1}", value)
    }
    return fields
}

private fun submissionFields(summary: ProposalSubmissionSummary): List<ProposalDetailField> =
    listOf(
        ProposalDetailField("Submission ID", textOrDash(summary.id)),
        ProposalDetailField("Message ID", textOrDash(summary.messageId)),
        ProposalDetailField("Kind", textOrDash(summary.kind)),
        ProposalDetailField("Status", textOrDash(summary.status)),
        ProposalDetailField("Received", dateOrDash(summary.receivedAt)),
        ProposalDetailField("Attachment count", summary.attachmentCount.toString()),
    )
