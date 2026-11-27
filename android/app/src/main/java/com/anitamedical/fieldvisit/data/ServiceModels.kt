package com.anitamedical.fieldvisit.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class ServiceTypeOut(
    val id: String,
    val code: String,
    val label: String,
    @SerialName("requires_approval") val requiresApproval: Boolean = true,
    val checklist: List<String> = emptyList(),
)

@Serializable
data class EquipmentModelOut(
    val id: String,
    @SerialName("product_code") val productCode: String,
    val name: String,
    val brand: String? = null,
    val family: String? = null,
    val active: Boolean = true,
    @SerialName("public_description") val publicDescription: String? = null,
    @SerialName("website_published") val websitePublished: Boolean = false,
)

@Serializable
data class EquipmentCreate(
    @SerialName("centre_id") val centreId: String,
    val make: String? = null,
    @SerialName("model_id") val modelId: String? = null,
    @SerialName("model_text") val modelText: String? = null,
    @SerialName("serial_number") val serialNumber: String? = null,
    @SerialName("asset_ref") val assetRef: String? = null,
    @SerialName("install_date") val installDate: String? = null,
    @SerialName("warranty_until") val warrantyUntil: String? = null,
)

@Serializable
data class EquipmentOut(
    val id: String,
    @SerialName("centre_id") val centreId: String,
    val make: String? = null,
    @SerialName("model_id") val modelId: String? = null,
    @SerialName("model_name") val modelName: String? = null,
    @SerialName("model_code") val modelCode: String? = null,
    @SerialName("model_text") val modelText: String? = null,
    @SerialName("serial_number") val serialNumber: String? = null,
    @SerialName("asset_ref") val assetRef: String? = null,
    val status: String = "active",
    @SerialName("install_date") val installDate: String? = null,
    @SerialName("warranty_until") val warrantyUntil: String? = null,
    @SerialName("created_at") val createdAt: String = "",
) {
    fun label(): String =
        listOfNotNull(modelName ?: modelText, serialNumber?.let { "S/N $it" })
            .joinToString(" · ")
            .ifBlank { "Equipment" }
}

@Serializable
data class EquipmentList(
    val items: List<EquipmentOut> = emptyList(),
    @SerialName("next_cursor") val nextCursor: String? = null,
)

@Serializable
data class CentreOut(
    val id: String,
    @SerialName("centre_name") val centreName: String,
    @SerialName("centre_code") val centreCode: String? = null,
    @SerialName("owner_name") val ownerName: String? = null,
    @SerialName("contact_name") val contactName: String? = null,
    val phones: List<String> = emptyList(),
    val services: List<String> = emptyList(),
    @SerialName("working_hours") val workingHours: String? = null,
    val status: String = "active",
    val version: Int = 1,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val address: CentreAddress = CentreAddress(),
    @SerialName("approved_at") val approvedAt: String? = null,
) {
    fun addressSummary(): String = listOf(
        address.line1,
        address.locality,
        address.district,
        address.state,
        address.pin,
    ).mapNotNull { it?.trim()?.ifBlank { null } }.joinToString(", ")
}

@Serializable
data class CentreList(
    val items: List<CentreOut> = emptyList(),
    @SerialName("next_cursor") val nextCursor: String? = null,
)

@Serializable
data class NameplateExtraction(
    val make: String? = null,
    val model: String? = null,
    @SerialName("serial_number") val serialNumber: String? = null,
    @SerialName("equipment_type") val equipmentType: String? = null,
)

@Serializable
data class NameplateExtractResponse(
    @SerialName("submission_id") val submissionId: String,
    @SerialName("document_type") val documentType: String = "nameplate",
    val data: NameplateExtraction = NameplateExtraction(),
    val warnings: List<String> = emptyList(),
    @SerialName("auto_fixes") val autoFixes: List<String> = emptyList(),
    @SerialName("missing_fields") val missingFields: List<String> = emptyList(),
    val confidence: Map<String, Double?> = emptyMap(),
    val meta: ExtractMeta? = null,
)

@Serializable
data class TicketCreate(
    @SerialName("centre_id") val centreId: String,
    @SerialName("equipment_id") val equipmentId: String? = null,
    @SerialName("service_type_id") val serviceTypeId: String,
    val summary: String? = null,
    @SerialName("visitor_phone") val visitorPhone: String? = null,
    val location: LocationInput? = null,
)

@Serializable
data class TicketEventOut(
    val id: String,
    @SerialName("event_type") val eventType: String = "",
    @SerialName("from_status") val fromStatus: String? = null,
    @SerialName("to_status") val toStatus: String? = null,
    @SerialName("actor_user_id") val actorUserId: String? = null,
    val comment: String? = null,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class TicketOut(
    val id: String,
    val code: String = "",
    @SerialName("centre_id") val centreId: String = "",
    @SerialName("centre_name") val centreName: String? = null,
    @SerialName("equipment_id") val equipmentId: String? = null,
    @SerialName("equipment_label") val equipmentLabel: String? = null,
    @SerialName("visitor_user_id") val visitorUserId: String = "",
    @SerialName("visitor_name") val visitorName: String? = null,
    @SerialName("service_type_id") val serviceTypeId: String = "",
    @SerialName("service_type_code") val serviceTypeCode: String? = null,
    @SerialName("service_type_label") val serviceTypeLabel: String? = null,
    val status: String = "submitted",
    @SerialName("approval_state") val approvalState: String = "pending",
    @SerialName("manager_user_id") val managerUserId: String? = null,
    val summary: String? = null,
    @SerialName("completion_notes") val completionNotes: String? = null,
    @SerialName("feedback_rating") val feedbackRating: Int? = null,
    @SerialName("feedback_text") val feedbackText: String? = null,
    @SerialName("verification_status") val verificationStatus: String = "not_issued",
    val location: LocationOut? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("submitted_at") val submittedAt: String? = null,
    @SerialName("approved_at") val approvedAt: String? = null,
    @SerialName("started_at") val startedAt: String? = null,
    @SerialName("completed_at") val completedAt: String? = null,
    @SerialName("cancelled_at") val cancelledAt: String? = null,
    val events: List<TicketEventOut> = emptyList(),
)

@Serializable
data class TicketList(
    val items: List<TicketOut> = emptyList(),
    @SerialName("next_cursor") val nextCursor: String? = null,
)

@Serializable
data class TicketDecision(
    val decision: String,
    val comment: String? = null,
    @SerialName("reviewer_phone") val reviewerPhone: String? = null,
)

@Serializable
data class TicketStatusUpdate(
    val status: String,
    val note: String? = null,
)

@Serializable
data class MaterialOut(
    val id: String,
    val code: String,
    val name: String,
    val unit: String,
    val active: Boolean = true,
    @SerialName("default_stock_location") val defaultStockLocation: String? = null,
)

@Serializable
data class MaterialList(
    val items: List<MaterialOut> = emptyList(),
)

@Serializable
data class MaterialTxnCreate(
    @SerialName("material_id") val materialId: String,
    @SerialName("transaction_type") val transactionType: String,
    val quantity: Double,
    val unit: String? = null,
    val reason: String? = null,
    @SerialName("evidence_attachment_id") val evidenceAttachmentId: String? = null,
    @SerialName("stock_location") val stockLocation: String? = null,
)

@Serializable
data class MaterialTxnOut(
    val id: String,
    @SerialName("ticket_id") val ticketId: String? = null,
    @SerialName("ticket_code") val ticketCode: String? = null,
    @SerialName("material_id") val materialId: String = "",
    @SerialName("material_code") val materialCode: String? = null,
    @SerialName("material_name") val materialName: String? = null,
    @SerialName("transaction_type") val transactionType: String = "used",
    val quantity: Double = 0.0,
    val unit: String = "",
    val reason: String? = null,
    @SerialName("evidence_attachment_id") val evidenceAttachmentId: String? = null,
    val status: String = "proposed",
    @SerialName("submitted_by_name") val submittedByName: String? = null,
    @SerialName("approved_by_name") val approvedByName: String? = null,
    @SerialName("approved_at") val approvedAt: String? = null,
    @SerialName("stock_location") val stockLocation: String? = null,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class MaterialTxnList(
    val items: List<MaterialTxnOut> = emptyList(),
)

@Serializable
data class TicketCompleteRequest(
    @SerialName("completion_notes") val completionNotes: String,
)

@Serializable
data class TicketFeedbackRequest(
    val rating: Int,
    val text: String? = null,
)

@Serializable
data class VerificationIssueResponse(
    @SerialName("ticket_id") val ticketId: String,
    val code: String,
    @SerialName("expires_at") val expiresAt: String = "",
    @SerialName("max_attempts") val maxAttempts: Int = 5,
    val delivery: String = "show_to_owner",
)

@Serializable
data class VerificationStatusOut(
    @SerialName("ticket_id") val ticketId: String = "",
    val status: String = "not_issued",
    val attempts: Int = 0,
    @SerialName("max_attempts") val maxAttempts: Int = 5,
    @SerialName("expires_at") val expiresAt: String? = null,
    @SerialName("verified_at") val verifiedAt: String? = null,
)

@Serializable
data class VerificationVerifyRequest(
    val code: String,
)

@Serializable
data class VerificationVerifyResponse(
    @SerialName("ticket_id") val ticketId: String = "",
    val verified: Boolean = false,
    val result: String = "",
    @SerialName("attempts_remaining") val attemptsRemaining: Int = 0,
    @SerialName("expires_at") val expiresAt: String? = null,
    @SerialName("allowed_actions") val allowedActions: List<String> = emptyList(),
)

@Serializable
data class ProblemBody(
    val detail: String? = null,
    val code: String? = null,
    val title: String? = null,
    @SerialName("missing_fields") val missingFields: List<String> = emptyList(),
)
