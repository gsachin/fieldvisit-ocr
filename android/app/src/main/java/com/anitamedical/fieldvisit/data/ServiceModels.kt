package com.anitamedical.fieldvisit.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

@Serializable
data class ServiceTypeOut(
    val id: String,
    val code: String,
    val label: String,
    @SerialName("requires_approval") val requiresApproval: Boolean = true,
    val checklist: List<String> = emptyList(),
)

// T13/AND-03: Service Master row returned by GET /v1/service-catalogue.
// standard_charge_paise and gst_rate_bp are masked (null) for field users —
// the server prices every service line, so the picker never shows a price.
@Serializable
data class ServiceCatalogue(
    val id: String,
    val code: String,
    val name: String,
    val description: String? = null,
    @SerialName("sac_code") val sacCode: String? = null,
    @SerialName("standard_charge_paise") val standardChargePaise: Long? = null,
    @SerialName("gst_rate_bp") val gstRateBp: Int? = null,
    val active: Boolean = true,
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
    @SerialName("nameplate_attachment_id") val nameplateAttachmentId: String? = null,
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
    @SerialName("nameplate_attachment_id") val nameplateAttachmentId: String? = null,
    @SerialName("model_review_state") val modelReviewState: String = "not_required",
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
    // MW-02: customer_billable | warranty | contract | internal.
    @SerialName("billing_mode") val billingMode: String = "customer_billable",
    @SerialName("manager_user_id") val managerUserId: String? = null,
    val summary: String? = null,
    @SerialName("completion_notes") val completionNotes: String? = null,
    @SerialName("job_outcome") val jobOutcome: String? = null,
    @SerialName("job_outcome_reason") val jobOutcomeReason: String? = null,
    @SerialName("follow_up_date") val followUpDate: String? = null,
    @SerialName("outcome_recorded_at") val outcomeRecordedAt: String? = null,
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
    // MW-04/MW-05: chargeable is explicit; pricing/cost are masked (null)
    // for roles outside PRICE_ROLES / COST_ROLES, and the flags say whether
    // values may be relied on / edited.
    @SerialName("chargeable") val chargeable: Boolean = false,
    @SerialName("unit_price_minor") val unitPriceMinor: Int? = null,
    @SerialName("cost_price_minor") val costPriceMinor: Int? = null,
    @SerialName("stock_value_minor") val stockValueMinor: Int? = null,
    @SerialName("hsn_sac") val hsnSac: String? = null,
    @SerialName("gst_rate_bp") val gstRateBp: Int? = null,
    @SerialName("price_visible") val priceVisible: Boolean = false,
    @SerialName("cost_visible") val costVisible: Boolean = false,
    @SerialName("part_number") val partNumber: String? = null,
    val barcode: String? = null,
    // MM-E: absent from older responses; default false keeps the placeholder.
    @SerialName("has_image") val hasImage: Boolean = false,
)

@Serializable
data class AvailabilityOut(
    @SerialName("material_id") val materialId: String,
    @SerialName("material_code") val materialCode: String,
    @SerialName("material_name") val materialName: String,
    @SerialName("part_number") val partNumber: String? = null,
    val category: String? = null,
    val unit: String,
    @SerialName("location_id") val locationId: String? = null,
    @SerialName("location_code") val locationCode: String,
    @SerialName("location_name") val locationName: String,
    @SerialName("location_kind") val locationKind: String? = null,
    @SerialName("location_active") val locationActive: Boolean? = null,
    @SerialName("on_hand") val onHand: Double = 0.0,
    val proposed: Double = 0.0,
    val held: Double = 0.0,
    val available: Double = 0.0,
    @SerialName("new_quantity") val newQuantity: Double = 0.0,
    @SerialName("used_collected_quantity") val usedCollectedQuantity: Double = 0.0,
    @SerialName("last_activity_at") val lastActivityAt: String? = null,
    @SerialName("effective_minimum") val effectiveMinimum: Double? = null,
    @SerialName("stock_status") val stockStatus: String = "no_minimum_set",
    // MW-08/DEC-03: effective minimum source, reorder quantity and pending
    // incoming (not counted in available until approved).
    @SerialName("minimum_level") val minimumLevel: Double? = null,
    @SerialName("minimum_source") val minimumSource: String = "none",
    @SerialName("reorder_quantity") val reorderQuantity: Double = 0.0,
    @SerialName("incoming_pending") val incomingPending: Double = 0.0,
    // MW-07: negative on-hand is an audited exception state.
    @SerialName("negative_exception") val negativeException: Boolean = false,
    // MW-19: dispatched transfer quantities not yet received/cancelled.
    @SerialName("incoming_in_transit") val incomingInTransit: Double = 0.0,
    @SerialName("outgoing_in_transit") val outgoingInTransit: Double = 0.0,
)

@Serializable
data class AvailabilityList(
    val items: List<AvailabilityOut> = emptyList(),
    val view: String? = null,
    @SerialName("next_cursor") val nextCursor: String? = null,
)

@Serializable
data class MaterialWithAvailability(
    val id: String,
    val code: String,
    val name: String,
    val unit: String,
    val active: Boolean = true,
    val category: String? = null,
    @SerialName("part_number") val partNumber: String? = null,
    val barcode: String? = null,
    @SerialName("hsn_sac") val hsnSac: String? = null,
    @SerialName("gst_rate_bp") val gstRateBp: Int? = null,
    @SerialName("chargeable") val chargeable: Boolean = false,
    @SerialName("unit_price_minor") val unitPriceMinor: Int? = null,
    @SerialName("cost_price_minor") val costPriceMinor: Int? = null,
    @SerialName("stock_value_minor") val stockValueMinor: Int? = null,
    @SerialName("default_stock_location") val defaultStockLocation: String? = null,
    @SerialName("default_location_id") val defaultLocationId: String? = null,
    val serialised: Boolean = false,
    @SerialName("has_image") val hasImage: Boolean = false,
    @SerialName("price_visible") val priceVisible: Boolean = false,
    @SerialName("cost_visible") val costVisible: Boolean = false,
    val availability: List<AvailabilityOut> = emptyList(),
)

@Serializable
data class MaterialList(
    val items: List<MaterialOut> = emptyList(),
)

@Serializable
data class MaterialTxnCreate(
    @SerialName("material_id") val materialId: String,
    @SerialName("transaction_type") val transactionType: String,
    val condition: String? = null,
    val direction: String = "increase",
    val quantity: Double,
    val unit: String? = null,
    val reason: String? = null,
    @SerialName("evidence_attachment_id") val evidenceAttachmentId: String? = null,
    @SerialName("stock_location") val stockLocation: String? = null,
)

@Serializable
data class MaterialEvidenceUpdateRequest(
    @SerialName("evidence_attachment_id") val evidenceAttachmentId: String,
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
    val condition: String? = null,
    val quantity: Double = 0.0,
    val unit: String = "",
    val reason: String? = null,
    @SerialName("decision_comment") val decisionComment: String? = null,
    @SerialName("evidence_attachment_id") val evidenceAttachmentId: String? = null,
    val status: String = "proposed",
    @SerialName("submitted_by_name") val submittedByName: String? = null,
    @SerialName("approved_by_name") val approvedByName: String? = null,
    @SerialName("approved_at") val approvedAt: String? = null,
    @SerialName("stock_location") val stockLocation: String? = null,
    // MW-02: server-derived commercial-release context and return linkage.
    @SerialName("parts_release_id") val partsReleaseId: String? = null,
    @SerialName("original_transaction_id") val originalTransactionId: String? = null,
    @SerialName("material_chargeable") val materialChargeable: Boolean = false,
    @SerialName("ticket_billing_mode") val ticketBillingMode: String? = null,
    @SerialName("release_required") val releaseRequired: Boolean = false,
    // MW-18: supplier receipt / GRN fields and cost snapshot (cost masked for
    // non-cost roles by the server).
    @SerialName("supplier_name") val supplierName: String? = null,
    @SerialName("grn_reference") val grnReference: String? = null,
    @SerialName("invoice_reference") val invoiceReference: String? = null,
    @SerialName("invoice_date") val invoiceDate: String? = null,
    @SerialName("grn_line_no") val grnLineNo: String? = null,
    @SerialName("received_cost_price_minor") val receivedCostPriceMinor: Int? = null,
    // MW-19: paired transfer links (null for non-transfer rows).
    @SerialName("transfer_group_id") val transferGroupId: String? = null,
    @SerialName("transfer_line_id") val transferLineId: String? = null,
    // MW-10: submission-time approval routing flags.
    @SerialName("override_required") val overrideRequired: Boolean = false,
    @SerialName("no_approver_available") val noApproverAvailable: Boolean = false,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class MaterialTxnList(
    val items: List<MaterialTxnOut> = emptyList(),
)

@Serializable
data class TicketCompleteRequest(
    @SerialName("completion_notes") val completionNotes: String,
    // US-013 close-job outcome: complete | incomplete | under_observation |
    // parts_awaited. Non-complete outcomes keep the ticket open.
    val outcome: String = "complete",
    val reason: String? = null,
    @SerialName("follow_up_date") val followUpDate: String? = null,
)

// US-012 service-report metadata (mirrors backend ServiceReportOut).
@Serializable
data class ServiceReportOut(
    val id: String,
    @SerialName("report_number") val reportNumber: String,
    @SerialName("ticket_id") val ticketId: String,
    val version: Int = 1,
    val status: String = "",
    @SerialName("pdf_status") val pdfStatus: String = "not_generated",
    @SerialName("pdf_template_version") val pdfTemplateVersion: String? = null,
    @SerialName("pdf_generated_at") val pdfGeneratedAt: String? = null,
    @SerialName("signed_uploaded_at") val signedUploadedAt: String? = null,
    @SerialName("generated_at") val generatedAt: String = "",
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class ServiceReportPdfGenerateRequest(
    val force: Boolean = false,
)

@Serializable
data class TicketFeedbackRequest(
    val rating: Int,
    val text: String? = null,
)

@Serializable
data class VerificationIssueResponse(
    @SerialName("ticket_id") val ticketId: String,
    val code: String? = null,
    @SerialName("expires_at") val expiresAt: String = "",
    @SerialName("max_attempts") val maxAttempts: Int = 5,
    val delivery: String = "show_to_owner",
    @SerialName("delivery_status") val deliveryStatus: String = "not_applicable",
    @SerialName("masked_recipient") val maskedRecipient: String? = null,
)

@Serializable
data class VerificationStatusOut(
    @SerialName("ticket_id") val ticketId: String = "",
    val status: String = "not_issued",
    val attempts: Int = 0,
    @SerialName("max_attempts") val maxAttempts: Int = 5,
    @SerialName("expires_at") val expiresAt: String? = null,
    @SerialName("verified_at") val verifiedAt: String? = null,
    @SerialName("delivery_channel") val deliveryChannel: String? = null,
    @SerialName("delivery_status") val deliveryStatus: String = "not_applicable",
    @SerialName("masked_recipient") val maskedRecipient: String? = null,
    @SerialName("delivered_at") val deliveredAt: String? = null,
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
    val fields: List<Map<String, String>> = emptyList(),
    @SerialName("missing_fields") val missingFields: List<String> = emptyList(),
)

// MOD-04 Slice A commercial DTOs (mirrors backend api_schemas/commercial.py).
// Money is integer paise; totals are always server-computed.

@Serializable
data class QuotationLineIn(
    val kind: String,
    @SerialName("material_id") val materialId: String? = null,
    // T13/AND-03: a line referencing the Service Master is priced by the
    // server (description/SAC/rate/GST come from the catalogue).
    @SerialName("service_id") val serviceId: String? = null,
    // CQW/Q01: field submissions carry quantity only. All master-owned keys
    // are nullable and default to null so ApiClient (explicitNulls = false)
    // omits them from the payload entirely.
    val description: String? = null,
    @SerialName("hsn_sac") val hsnSac: String? = null,
    val quantity: Double,
    val unit: String? = null,
    @SerialName("rate_paise") val ratePaise: Long? = null,
    @SerialName("discount_paise") val discountPaise: Long? = null,
    @SerialName("gst_rate_bp") val gstRateBp: Int? = null,
)

@Serializable
data class QuotationCreateRequest(
    @SerialName("ticket_id") val ticketId: String,
    val lines: List<QuotationLineIn>,
    @SerialName("valid_until") val validUntil: String? = null,
    val terms: String? = null,
    @SerialName("customer_gstin") val customerGstin: String? = null,
    // CQW/Step 5: optional internal context (web roles only, never printed).
    val description: String? = null,
    @SerialName("attachment_ids") val attachmentIds: List<String> = emptyList(),
)

@Serializable
data class QuotationAttachmentOut(
    val id: String,
    val filename: String? = null,
    val mime: String = "",
    @SerialName("size_bytes") val sizeBytes: Long = 0,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class QuotationLineOut(
    val id: String,
    @SerialName("line_no") val lineNo: Int,
    val kind: String,
    @SerialName("material_id") val materialId: String? = null,
    @SerialName("service_id") val serviceId: String? = null,
    val description: String,
    @SerialName("hsn_sac") val hsnSac: String? = null,
    val quantity: Double,
    val unit: String? = null,
    // CQW/Q04 (D-CQW-03): nullable - the server masks every money key for
    // field_visitor callers while the quotation is pre-approval.
    @SerialName("rate_paise") val ratePaise: Long? = null,
    @SerialName("discount_paise") val discountPaise: Long? = null,
    @SerialName("gst_rate_bp") val gstRateBp: Int? = null,
    @SerialName("line_total_paise") val lineTotalPaise: Long? = null,
    @SerialName("tax_paise") val taxPaise: Long? = null,
)

@Serializable
data class QuotationOut(
    val id: String,
    val number: String? = null,
    @SerialName("ticket_id") val ticketId: String,
    @SerialName("centre_id") val centreId: String,
    @SerialName("crm_id") val crmId: String? = null,
    @SerialName("engineer_id") val engineerId: String,
    val status: String,
    val currency: String = "INR",
    // CQW/Q04: nullable for lifecycle-aware masking. Never render a money
    // row from a null value (no ₹0, no placeholders).
    @SerialName("subtotal_paise") val subtotalPaise: Long? = null,
    @SerialName("discount_paise") val discountPaise: Long? = null,
    @SerialName("taxable_paise") val taxablePaise: Long? = null,
    @SerialName("cgst_paise") val cgstPaise: Long? = null,
    @SerialName("sgst_paise") val sgstPaise: Long? = null,
    @SerialName("igst_paise") val igstPaise: Long? = null,
    @SerialName("tax_paise") val taxPaise: Long? = null,
    @SerialName("total_paise") val totalPaise: Long? = null,
    @SerialName("contingency_paise") val contingencyPaise: Long? = null,
    @SerialName("customer_gstin") val customerGstin: String? = null,
    @SerialName("place_of_supply_state_code") val placeOfSupplyStateCode: String? = null,
    val terms: String? = null,
    // CQW/Step 5 (D-CQW-04): internal context; kept for draft edit prefill.
    val description: String? = null,
    val attachments: List<QuotationAttachmentOut> = emptyList(),
    @SerialName("valid_until") val validUntil: String? = null,
    val version: Int = 1,
    @SerialName("issued_at") val issuedAt: String? = null,
    @SerialName("pdf_status") val pdfStatus: String = "not_generated",
    @SerialName("pdf_template_version") val pdfTemplateVersion: String? = null,
    @SerialName("pdf_generated_at") val pdfGeneratedAt: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
    val lines: List<QuotationLineOut> = emptyList(),
)

@Serializable
data class PurchaseOrderLineIn(
    val description: String,
    @SerialName("hsn_sac") val hsnSac: String? = null,
    val quantity: Double,
    @SerialName("rate_paise") val ratePaise: Long,
    @SerialName("discount_paise") val discountPaise: Long = 0,
    @SerialName("gst_rate_bp") val gstRateBp: Int,
)

@Serializable
data class PurchaseOrderCreateRequest(
    @SerialName("quotation_id") val quotationId: String,
    @SerialName("po_number") val poNumber: String,
    @SerialName("po_date") val poDate: String? = null,
    @SerialName("billing_address") val billingAddress: String? = null,
    @SerialName("delivery_address") val deliveryAddress: String? = null,
    val pan: String? = null,
    val gstin: String? = null,
    val contact: String? = null,
    val terms: String? = null,
    @SerialName("document_attachment_id") val documentAttachmentId: String? = null,
    val lines: List<PurchaseOrderLineIn>,
)

@Serializable
data class PurchaseOrderLineOut(
    val id: String,
    @SerialName("line_no") val lineNo: Int,
    val description: String,
    @SerialName("hsn_sac") val hsnSac: String? = null,
    val quantity: Double,
    @SerialName("rate_paise") val ratePaise: Long,
    @SerialName("discount_paise") val discountPaise: Long = 0,
    @SerialName("gst_rate_bp") val gstRateBp: Int,
    @SerialName("taxable_paise") val taxablePaise: Long = 0,
    @SerialName("tax_paise") val taxPaise: Long = 0,
    @SerialName("total_paise") val totalPaise: Long = 0,
)

@Serializable
data class PurchaseOrderOut(
    val id: String,
    @SerialName("quotation_id") val quotationId: String,
    @SerialName("po_number") val poNumber: String,
    @SerialName("po_date") val poDate: String? = null,
    @SerialName("value_paise") val valuePaise: Long = 0,
    @SerialName("quotation_total_paise") val quotationTotalPaise: Long = 0,
    @SerialName("mismatch_paise") val mismatchPaise: Long = 0,
    @SerialName("billing_address") val billingAddress: String? = null,
    @SerialName("delivery_address") val deliveryAddress: String? = null,
    @SerialName("pan_masked") val panMasked: String? = null,
    val gstin: String? = null,
    val contact: String? = null,
    val terms: String? = null,
    @SerialName("document_attachment_id") val documentAttachmentId: String? = null,
    val status: String,
    @SerialName("approved_by") val approvedBy: String? = null,
    @SerialName("approved_at") val approvedAt: String? = null,
    @SerialName("exception_reason") val exceptionReason: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
    val lines: List<PurchaseOrderLineOut> = emptyList(),
)

@Serializable
data class ReleaseLineIn(
    @SerialName("line_no") val lineNo: Int,
    val quantity: Double,
)

@Serializable
data class ReleaseCreateRequest(
    @SerialName("quotation_id") val quotationId: String,
    @SerialName("purchase_order_id") val purchaseOrderId: String? = null,
    @SerialName("exception_type") val exceptionType: String? = null,
    @SerialName("exception_reason") val exceptionReason: String? = null,
    val lines: List<ReleaseLineIn>,
)

@Serializable
data class PartsReleaseOut(
    val id: String,
    @SerialName("quotation_id") val quotationId: String,
    @SerialName("purchase_order_id") val purchaseOrderId: String? = null,
    @SerialName("quotation_line_id") val quotationLineId: String,
    @SerialName("ticket_id") val ticketId: String,
    @SerialName("material_id") val materialId: String,
    val quantity: Double,
    val status: String,
    @SerialName("exception_type") val exceptionType: String? = null,
    @SerialName("exception_reason") val exceptionReason: String? = null,
    @SerialName("blocked_reason") val blockedReason: String? = null,
    @SerialName("reversal_of_id") val reversalOfId: String? = null,
    @SerialName("reversal_reason") val reversalReason: String? = null,
    @SerialName("released_by") val releasedBy: String,
    @SerialName("released_at") val releasedAt: String = "",
)

@Serializable
data class PartsReleaseList(
    val items: List<PartsReleaseOut> = emptyList(),
)

// MOD-04 Slice C approval workflow DTOs.

@Serializable
data class ApprovalRuleOut(
    val id: String,
    val scope: String,
    @SerialName("approver_role") val approverRole: String,
    @SerialName("threshold_type") val thresholdType: String? = null,
    @SerialName("threshold_value") val thresholdValue: Int? = null,
    val sequence: Int = 1,
    val priority: Int = 100,
    val condition: JsonObject = JsonObject(emptyMap()),
    val active: Boolean = true,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
)

@Serializable
data class ApprovalRuleCreateRequest(
    val scope: String,
    @SerialName("approver_role") val approverRole: String,
    @SerialName("threshold_type") val thresholdType: String? = null,
    @SerialName("threshold_value") val thresholdValue: Int? = null,
    val sequence: Int = 1,
    val priority: Int = 100,
    val active: Boolean = true,
)

@Serializable
data class ApprovalDecisionOut(
    val id: String,
    @SerialName("entity_type") val entityType: String,
    @SerialName("entity_id") val entityId: String,
    @SerialName("rule_id") val ruleId: String? = null,
    val batch: Int = 1,
    @SerialName("sequence_no") val sequenceNo: Int = 1,
    @SerialName("approver_role") val approverRole: String,
    val status: String,
    @SerialName("decided_by") val decidedBy: String? = null,
    @SerialName("on_behalf_of") val onBehalfOf: String? = null,
    val reason: String? = null,
    @SerialName("decided_at") val decidedAt: String? = null,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class ApprovalChainOut(
    @SerialName("entity_type") val entityType: String,
    @SerialName("entity_id") val entityId: String,
    @SerialName("entity_status") val entityStatus: String,
    val batch: Int = 0,
    val items: List<ApprovalDecisionOut> = emptyList(),
)

@Serializable
data class ApprovalDecisionRequest(
    val decision: String,
    val reason: String? = null,
)

@Serializable
data class ApprovalDelegationCreateRequest(
    @SerialName("delegate_user_id") val delegateUserId: String,
    @SerialName("approver_role") val approverRole: String,
    @SerialName("starts_at") val startsAt: String,
    @SerialName("ends_at") val endsAt: String,
)

@Serializable
data class ApprovalDelegationOut(
    val id: String,
    @SerialName("delegator_user_id") val delegatorUserId: String,
    @SerialName("delegate_user_id") val delegateUserId: String,
    @SerialName("approver_role") val approverRole: String,
    @SerialName("starts_at") val startsAt: String,
    @SerialName("ends_at") val endsAt: String,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class ReleaseReverseRequest(
    val reason: String? = null,
)

// MOD-04 Android screens: draft edit, reject, and the ticket-scoped
// register view (the only list surface the API exposes for quotations).

@Serializable
data class QuotationUpdateRequest(
    val lines: List<QuotationLineIn>? = null,
    @SerialName("valid_until") val validUntil: String? = null,
    val terms: String? = null,
    @SerialName("customer_gstin") val customerGstin: String? = null,
    // CQW/Step 5: PATCH semantics use explicit presence. An empty string
    // clears the note; attachmentIds is the complete kept+new set.
    val description: String? = null,
    @SerialName("attachment_ids") val attachmentIds: List<String>? = null,
)

@Serializable
data class QuotationStatusRequest(
    val reason: String? = null,
)

@Serializable
data class CommercialRegisterItemOut(
    val id: String,
    val number: String? = null,
    @SerialName("ticket_id") val ticketId: String,
    @SerialName("ticket_code") val ticketCode: String? = null,
    @SerialName("centre_id") val centreId: String,
    @SerialName("centre_name") val centreName: String? = null,
    @SerialName("crm_id") val crmId: String? = null,
    @SerialName("engineer_id") val engineerId: String = "",
    val status: String = "",
    // CQW/Q04: masked (null) for field_visitor callers pre-approval.
    @SerialName("total_paise") val totalPaise: Long? = null,
    @SerialName("tax_paise") val taxPaise: Long? = null,
    @SerialName("pdf_status") val pdfStatus: String = "not_generated",
    val version: Int = 1,
    @SerialName("issued_at") val issuedAt: String? = null,
    @SerialName("valid_until") val validUntil: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("purchase_order_id") val purchaseOrderId: String? = null,
    @SerialName("po_number") val poNumber: String? = null,
    @SerialName("po_status") val poStatus: String? = null,
    @SerialName("po_value_paise") val poValuePaise: Long? = null,
    @SerialName("mismatch_paise") val mismatchPaise: Long? = null,
)

@Serializable
data class CommercialRegisterList(
    val items: List<CommercialRegisterItemOut> = emptyList(),
    @SerialName("next_cursor") val nextCursor: String? = null,
)
