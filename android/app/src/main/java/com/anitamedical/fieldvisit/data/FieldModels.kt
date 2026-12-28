package com.anitamedical.fieldvisit.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

@Serializable
data class LoginRequest(
    val phone: String,
    val password: String,
)

@Serializable
data class AuthUser(
    val id: String = "",
    val name: String = "",
    val phone: String = "",
    val status: String = "",
    val roles: List<String> = emptyList(),
)

@Serializable
data class LoginResponse(
    @SerialName("access_token") val accessToken: String,
    @SerialName("token_type") val tokenType: String = "bearer",
    @SerialName("expires_in") val expiresIn: Int = 0,
    val user: AuthUser = AuthUser(),
)

@Serializable
data class LocationInput(
    val latitude: Double,
    val longitude: Double,
    val accuracy: Float? = null,
    @SerialName("shared_at") val sharedAt: String? = null,
)

@Serializable
data class LocationOut(
    val latitude: Double? = null,
    val longitude: Double? = null,
    val accuracy: Float? = null,
    @SerialName("shared_at") val sharedAt: String? = null,
)

@Serializable
data class CentreAddress(
    val line1: String? = null,
    val line2: String? = null,
    val locality: String? = null,
    val district: String? = null,
    val state: String? = null,
    val pin: String? = null,
    @SerialName("post_office") val postOffice: String? = null,
    @SerialName("post_office_name") val postOfficeName: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

@Serializable
data class CentreExtraction(
    @SerialName("centre_name") val centreName: String? = null,
    @SerialName("owner_name") val ownerName: String? = null,
    @SerialName("contact_name") val contactName: String? = null,
    val phones: List<String> = emptyList(),
    val services: List<String> = emptyList(),
    @SerialName("working_hours") val workingHours: String? = null,
    @SerialName("centre_code") val centreCode: String? = null,
    val address: CentreAddress = CentreAddress(),
    @SerialName("visit_date") val visitDate: String? = null,
)

@Serializable
data class SubmissionCreate(
    @SerialName("message_id") val messageId: String,
    @SerialName("sender_phone") val senderPhone: String,
    val kind: String = "centre",
    @SerialName("ocr_text") val ocrText: String? = null,
    val location: LocationInput? = null,
    @SerialName("captured_at") val capturedAt: String? = null,
)

@Serializable
data class SubmissionOut(
    val id: String,
    @SerialName("message_id") val messageId: String = "",
    @SerialName("sender_phone") val senderPhone: String = "",
    val kind: String = "centre",
    val status: String = "",
    @SerialName("raw_ocr") val rawOcr: String? = null,
    val extraction: CentreExtraction? = null,
    val warnings: List<String> = emptyList(),
    @SerialName("auto_fixes") val autoFixes: List<String> = emptyList(),
    @SerialName("missing_fields") val missingFields: List<String> = emptyList(),
    val location: LocationOut? = null,
    @SerialName("captured_at") val capturedAt: String? = null,
    @SerialName("received_at") val receivedAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
)

@Serializable
data class SubmissionPatch(
    val data: Map<String, JsonElement> = emptyMap(),
    val warnings: List<String>? = null,
)

@Serializable
data class CentreExtractRequest(
    @SerialName("document_type") val documentType: String = "centre_card",
    val locale: String = "en-IN",
)

@Serializable
data class CentreExtractResponse(
    @SerialName("submission_id") val submissionId: String,
    @SerialName("document_type") val documentType: String = "centre_card",
    val data: CentreExtraction,
    val warnings: List<String> = emptyList(),
    @SerialName("auto_fixes") val autoFixes: List<String> = emptyList(),
    @SerialName("missing_fields") val missingFields: List<String> = emptyList(),
    val confidence: Map<String, Double?> = emptyMap(),
    val meta: ExtractMeta? = null,
)

@Serializable
data class AttachmentOut(
    val id: String,
    val kind: String = "centre_photo",
    val mime: String = "",
    @SerialName("size_bytes") val sizeBytes: Long = 0,
    val sha256: String = "",
    @SerialName("original_filename") val originalFilename: String? = null,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class MatchRequest(
    @SerialName("centre_name") val centreName: String? = null,
    @SerialName("centre_code") val centreCode: String? = null,
    val phones: List<String> = emptyList(),
    val pin: String? = null,
    @SerialName("address_text") val addressText: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

@Serializable
data class MatchCandidate(
    @SerialName("centre_id") val centreId: String,
    @SerialName("centre_name") val centreName: String,
    @SerialName("centre_code") val centreCode: String? = null,
    val phones: List<String> = emptyList(),
    val address: String? = null,
    val score: Double = 0.0,
    val reasons: List<String> = emptyList(),
)

@Serializable
data class MatchResponse(
    val threshold: Double = 0.55,
    val candidates: List<MatchCandidate> = emptyList(),
)

@Serializable
data class ProposalCentre(
    @SerialName("centre_name") val centreName: String,
    @SerialName("owner_name") val ownerName: String? = null,
    @SerialName("contact_name") val contactName: String? = null,
    val phones: List<String> = emptyList(),
    val services: List<String> = emptyList(),
    @SerialName("working_hours") val workingHours: String? = null,
    @SerialName("centre_code") val centreCode: String? = null,
    val gstin: String? = null,
    val pan: String? = null,
)

@Serializable
data class ProposalAddress(
    val line1: String,
    val line2: String? = null,
    val locality: String? = null,
    val district: String? = null,
    val state: String? = null,
    val pin: String? = null,
    @SerialName("post_office") val postOffice: String? = null,
    @SerialName("post_office_name") val postOfficeName: String? = null,
)

@Serializable
data class ProposalLocation(
    val latitude: Double? = null,
    val longitude: Double? = null,
)

@Serializable
data class ProposalCreate(
    @SerialName("submission_id") val submissionId: String,
    @SerialName("requested_by_phone") val requestedByPhone: String? = null,
    val centre: ProposalCentre,
    val address: ProposalAddress,
    val location: ProposalLocation? = null,
    @SerialName("duplicate_candidate_id") val duplicateCandidateId: String? = null,
    val reason: String? = null,
    @SerialName("supersedes_request_id") val supersedesRequestId: String? = null,
)

@Serializable
data class UpdateRequestCreate(
    @SerialName("requested_by_phone") val requestedByPhone: String? = null,
    val changes: JsonObject = JsonObject(emptyMap()),
    val address: JsonObject? = null,
    val location: ProposalLocation? = null,
    val reason: String? = null,
    @SerialName("supersedes_request_id") val supersedesRequestId: String? = null,
)

@Serializable
data class ProposalCentreValues(
    @SerialName("centre_name") val centreName: String? = null,
    @SerialName("owner_name") val ownerName: String? = null,
    @SerialName("contact_name") val contactName: String? = null,
    val phones: List<String> = emptyList(),
    val services: List<String> = emptyList(),
    @SerialName("working_hours") val workingHours: String? = null,
    @SerialName("centre_code") val centreCode: String? = null,
    val gstin: String? = null,
    @SerialName("pan_masked") val panMasked: String? = null,
    @SerialName("pan_present") val panPresent: Boolean = false,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

@Serializable
data class ProposalValues(
    val centre: ProposalCentreValues? = null,
    val address: CentreAddress? = null,
    val changes: ProposalCentreValues? = null,
    val location: ProposalLocation? = null,
    @SerialName("centre_version") val centreVersion: Int? = null,
    @SerialName("duplicate_candidate_id") val duplicateCandidateId: String? = null,
)

@Serializable
data class ProposalReadinessCheck(
    val key: String = "",
    val label: String = "",
    val status: String = "",
    val detail: String? = null,
)

@Serializable
data class ProposalReadinessDuplicate(
    @SerialName("centre_id") val centreId: String = "",
    @SerialName("centre_name") val centreName: String = "",
    @SerialName("centre_code") val centreCode: String? = null,
    val score: Double? = null,
    val reasons: List<String> = emptyList(),
)

@Serializable
data class ProposalReadiness(
    val ready: Boolean = false,
    val blockers: List<String> = emptyList(),
    val checks: List<ProposalReadinessCheck> = emptyList(),
    val duplicates: List<ProposalReadinessDuplicate> = emptyList(),
    @SerialName("duplicate_candidate_id") val duplicateCandidateId: String? = null,
    @SerialName("current_centre_version") val currentCentreVersion: Int? = null,
    @SerialName("expected_centre_version") val expectedCentreVersion: Int? = null,
)

@Serializable
data class ProposalSubmissionSummary(
    val id: String = "",
    @SerialName("message_id") val messageId: String = "",
    val kind: String = "",
    val status: String = "",
    @SerialName("received_at") val receivedAt: String = "",
    @SerialName("attachment_count") val attachmentCount: Int = 0,
)

@Serializable
data class ProposalOut(
    val id: String,
    @SerialName("centre_id") val centreId: String? = null,
    val kind: String = "create",
    val status: String = "pending",
    @SerialName("previous_values") val previousValues: ProposalValues? = null,
    @SerialName("proposed_values") val proposedValues: ProposalValues? = null,
    val reason: String? = null,
    @SerialName("requester_user_id") val requesterUserId: String? = null,
    @SerialName("requester_name") val requesterName: String? = null,
    @SerialName("requester_phone") val requesterPhone: String? = null,
    @SerialName("submission_id") val submissionId: String? = null,
    @SerialName("reviewer_user_id") val reviewerUserId: String? = null,
    @SerialName("reviewer_name") val reviewerName: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("decision_comment") val decisionComment: String? = null,
    @SerialName("decided_at") val decidedAt: String? = null,
    @SerialName("duplicate_candidate_id") val duplicateCandidateId: String? = null,
    @SerialName("duplicate_of_centre_id") val duplicateOfCentreId: String? = null,
    val readiness: ProposalReadiness? = null,
    @SerialName("age_hours") val ageHours: Double? = null,
    @SerialName("evidence_count") val evidenceCount: Int = 0,
    @SerialName("submission_summary") val submissionSummary: ProposalSubmissionSummary? = null,
    @SerialName("supersedes_request_id") val supersedesRequestId: String? = null,
    @SerialName("superseded_by_request_id") val supersededByRequestId: String? = null,
    @SerialName("queue_position") val queuePosition: Int? = null,
    @SerialName("queue_total") val queueTotal: Int? = null,
    @SerialName("next_pending_request_id") val nextPendingRequestId: String? = null,
) {
    fun centreName(): String =
        proposedValues?.centre?.centreName
            ?: previousValues?.centre?.centreName
            ?: proposedValues?.changes?.centreName
            ?: "Centre request"
}

@Serializable
data class ChangeRequestList(
    val items: List<ProposalOut> = emptyList(),
    @SerialName("next_cursor") val nextCursor: String? = null,
)

// Kept for a future typed patch payload; the API accepts any JSON object.
typealias PatchData = JsonObject
