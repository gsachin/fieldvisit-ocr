package com.anitamedical.fieldvisit.data

import com.anitamedical.fieldvisit.db.VisitEntity
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json

private val json = Json { ignoreUnknownKeys = true }

fun VisitEntity.toPayload(): VisitPayload = VisitPayload(
    id = id,
    employeeId = employeeId,
    employeeName = employeeName,
    name = name,
    company = company,
    phoneNumber = phoneNumber,
    email = email,
    designation = designation,
    address = address,
    contacts = decodeContacts(contactsJson),
    offices = decodeOffices(officesJson),
    phoneNumbers = decodeList(phoneNumbersJson).ifEmpty { listOfNotNull(phoneNumber) },
    mobileNumbers = decodeList(mobileNumbersJson),
    faxNumbers = decodeList(faxNumbersJson),
    emails = decodeList(emailsJson).ifEmpty { listOfNotNull(email) },
    addresses = decodeList(addressesJson).ifEmpty { listOfNotNull(address) },
    websites = decodeList(websitesJson),
    supportedServices = decodeList(supportedServicesJson),
    city = city,
    state = state,
    country = country,
    locality = locality,
    verification = decodeList(verificationJson),
    autoFixes = decodeList(autoFixesJson),
    rawOcr = rawOcr,
    ocrConfidence = ocrConfidence,
    mobileLat = mobileLat,
    mobileLon = mobileLon,
    mobileAccuracy = mobileAccuracy,
    addressLat = addressLat,
    addressLon = addressLon,
    matchedAddress = matchedAddress,
    capturedAt = capturedAt,
    submittedAt = submittedAt,
    modelName = modelName,
    promptVersion = promptVersion,
    warnings = decodeList(warningsJson),
)

fun decodeList(text: String?): List<String> {
    if (text.isNullOrBlank()) return emptyList()
    return runCatching { json.decodeFromString<List<String>>(text) }
        .getOrDefault(emptyList())
}

fun decodeContacts(text: String?): List<Contact> {
    if (text.isNullOrBlank()) return emptyList()
    return runCatching { json.decodeFromString<List<Contact>>(text) }
        .getOrDefault(emptyList())
}

fun decodeOffices(text: String?): List<Office> {
    if (text.isNullOrBlank()) return emptyList()
    return runCatching { json.decodeFromString<List<Office>>(text) }
        .getOrDefault(emptyList())
}
