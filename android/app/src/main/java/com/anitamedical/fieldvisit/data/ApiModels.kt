package com.anitamedical.fieldvisit.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Contact(
    val name: String? = null,
    val designation: String? = null,
    val phones: List<String> = emptyList(),
    val mobiles: List<String> = emptyList(),
    val emails: List<String> = emptyList(),
    val fax: List<String> = emptyList(),
    val websites: List<String> = emptyList(),
    val addresses: List<String> = emptyList(),
    @SerialName("supported_services") val supportedServices: List<String> = emptyList(),
)

@Serializable
data class Office(
    val label: String? = null,
    val phones: List<String> = emptyList(),
    val mobiles: List<String> = emptyList(),
    val emails: List<String> = emptyList(),
    val fax: List<String> = emptyList(),
    val websites: List<String> = emptyList(),
    val addresses: List<String> = emptyList(),
    @SerialName("supported_services") val supportedServices: List<String> = emptyList(),
)

@Serializable
data class CustomerData(
    val name: String? = null,
    val company: String? = null,
    @SerialName("phone_number") val phoneNumber: String? = null,
    val email: String? = null,
    val designation: String? = null,
    val address: String? = null,
    val contacts: List<Contact> = emptyList(),
    val offices: List<Office> = emptyList(),
    @SerialName("phone_numbers") val phoneNumbers: List<String> = emptyList(),
    @SerialName("mobile_numbers") val mobileNumbers: List<String> = emptyList(),
    @SerialName("fax_numbers") val faxNumbers: List<String> = emptyList(),
    val emails: List<String> = emptyList(),
    val addresses: List<String> = emptyList(),
    val websites: List<String> = emptyList(),
    @SerialName("supported_services") val supportedServices: List<String> = emptyList(),
    val city: String? = null,
    val state: String? = null,
    val country: String? = null,
    val locality: String? = null,
    val verification: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
    @SerialName("auto_fixes") val autoFixes: List<String> = emptyList(),
)

@Serializable
data class ExtractRequest(
    @SerialName("ocr_text") val ocrText: String,
    val locale: String = "en-IN",
    @SerialName("schema_version") val schemaVersion: String = "3.1",
    @SerialName("request_id") val requestId: String? = null,
)

@Serializable
data class ExtractMeta(
    val model: String = "",
    @SerialName("prompt_version") val promptVersion: String = "",
    @SerialName("latency_ms") val latencyMs: Long = 0,
    val usage: Map<String, Int>? = null,
)

@Serializable
data class ExtractResponse(
    @SerialName("request_id") val requestId: String = "",
    val data: CustomerData = CustomerData(),
    val meta: ExtractMeta = ExtractMeta(),
)

@Serializable
data class HealthResponse(
    val status: String = "",
    val service: String = "",
    val version: String = "",
    val model: String = "",
    @SerialName("prompt_version") val promptVersion: String = "",
    @SerialName("structured_mode") val structuredMode: String = "",
)

@Serializable
data class VisitPayload(
    val id: String,
    @SerialName("employee_id") val employeeId: String? = null,
    @SerialName("employee_name") val employeeName: String? = null,
    val name: String? = null,
    val company: String? = null,
    @SerialName("phone_number") val phoneNumber: String? = null,
    val email: String? = null,
    val designation: String? = null,
    val address: String? = null,
    val contacts: List<Contact> = emptyList(),
    val offices: List<Office> = emptyList(),
    @SerialName("phone_numbers") val phoneNumbers: List<String> = emptyList(),
    @SerialName("mobile_numbers") val mobileNumbers: List<String> = emptyList(),
    @SerialName("fax_numbers") val faxNumbers: List<String> = emptyList(),
    val emails: List<String> = emptyList(),
    val addresses: List<String> = emptyList(),
    val websites: List<String> = emptyList(),
    @SerialName("supported_services") val supportedServices: List<String> = emptyList(),
    val city: String? = null,
    val state: String? = null,
    val country: String? = null,
    val locality: String? = null,
    val verification: List<String> = emptyList(),
    @SerialName("auto_fixes") val autoFixes: List<String> = emptyList(),
    @SerialName("raw_ocr") val rawOcr: String? = null,
    @SerialName("ocr_confidence") val ocrConfidence: Float? = null,
    @SerialName("mobile_lat") val mobileLat: Double? = null,
    @SerialName("mobile_lon") val mobileLon: Double? = null,
    @SerialName("mobile_accuracy") val mobileAccuracy: Float? = null,
    @SerialName("address_lat") val addressLat: Double? = null,
    @SerialName("address_lon") val addressLon: Double? = null,
    @SerialName("matched_address") val matchedAddress: String? = null,
    @SerialName("captured_at") val capturedAt: String? = null,
    @SerialName("submitted_at") val submittedAt: String? = null,
    @SerialName("model_name") val modelName: String? = null,
    @SerialName("prompt_version") val promptVersion: String? = null,
    val warnings: List<String> = emptyList(),
)

@Serializable
data class VisitUploadResponse(
    val id: String = "",
    @SerialName("stored_at") val storedAt: String = "",
)
