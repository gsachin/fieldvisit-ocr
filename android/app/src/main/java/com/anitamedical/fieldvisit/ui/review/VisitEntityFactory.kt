package com.anitamedical.fieldvisit.ui.review

import com.anitamedical.fieldvisit.data.Contact
import com.anitamedical.fieldvisit.data.Office
import com.anitamedical.fieldvisit.db.SyncState
import com.anitamedical.fieldvisit.db.VisitEntity
import java.time.Instant
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val entityJson = Json { ignoreUnknownKeys = true }

/**
 * Builds a Room visit record from the shared review/edit form.
 *
 * A new visit passes `existing = null`. An edit passes the loaded entity so
 * identity, OCR metadata, image, location, and creation time are preserved
 * while the editable fields are replaced and the record is queued for sync.
 */
fun VisitForm.toEntity(
    id: String,
    existing: VisitEntity? = null,
    now: String = Instant.now().toString(),
): VisitEntity {
    val savedContacts = contacts.filter { it.hasAnyValue() }
    val savedOffices = offices.filter { it.hasAnyValue() }

    val phones = (savedContacts.flatMap { it.phones } + savedOffices.flatMap { it.phones })
        .cleanValues()
    val mobiles = (savedContacts.flatMap { it.mobiles } + savedOffices.flatMap { it.mobiles })
        .cleanValues()
    val fax = (savedContacts.flatMap { it.fax } + savedOffices.flatMap { it.fax })
        .cleanValues()
    val emails = (savedContacts.flatMap { it.emails } + savedOffices.flatMap { it.emails })
        .cleanValues()
    val websites = (savedContacts.flatMap { it.websites } + savedOffices.flatMap { it.websites })
        .cleanValues()
    val services = (
        savedContacts.flatMap { it.supportedServices } +
            savedOffices.flatMap { it.supportedServices }
        ).cleanValues()
    val addresses = savedOffices.flatMap { office ->
        office.addresses.cleanValues().map { address ->
            val label = office.label?.trim().orEmpty()
            if (label.isNotEmpty() && !address.startsWith(label, ignoreCase = true)) {
                "$label: $address"
            } else {
                address
            }
        }
    }.ifEmpty {
        savedContacts.flatMap { it.addresses }.cleanValues()
    }

    val primary = savedContacts.firstOrNull()
    val voiceNumbers = (phones + mobiles).cleanValues()

    return VisitEntity(
        id = id,
        employeeId = existing?.employeeId,
        employeeName = existing?.employeeName ?: "Field team",
        name = primary?.name?.ifBlank { null },
        company = company.ifBlank { null },
        phoneNumber = voiceNumbers.firstOrNull(),
        email = emails.firstOrNull(),
        designation = primary?.designation?.ifBlank { null },
        address = addresses.firstOrNull(),
        phoneNumbersJson = entityJson.encodeToString(voiceNumbers),
        mobileNumbersJson = entityJson.encodeToString(mobiles),
        faxNumbersJson = entityJson.encodeToString(fax),
        emailsJson = entityJson.encodeToString(emails),
        addressesJson = entityJson.encodeToString(addresses),
        websitesJson = entityJson.encodeToString(websites),
        supportedServicesJson = entityJson.encodeToString(services),
        contactsJson = entityJson.encodeToString(savedContacts),
        officesJson = entityJson.encodeToString(savedOffices),
        city = city.ifBlank { null },
        state = state.ifBlank { null },
        country = country.ifBlank { null },
        locality = locality.ifBlank { null },
        verificationJson = entityJson.encodeToString(verification),
        autoFixesJson = entityJson.encodeToString(autoFixes),
        rawOcr = ocrText.ifBlank { null },
        ocrConfidence = ocrConfidence,
        mobileLat = mobileLat,
        mobileLon = mobileLon,
        mobileAccuracy = mobileAccuracy,
        addressLat = addressLat,
        addressLon = addressLon,
        matchedAddress = matchedAddress,
        capturedAt = existing?.capturedAt ?: now,
        submittedAt = now,
        modelName = modelName,
        promptVersion = promptVersion,
        warningsJson = entityJson.encodeToString(warnings),
        syncState = SyncState.PENDING,
        imagePath = imagePath,
        createdAt = existing?.createdAt ?: System.currentTimeMillis(),
    )
}

private fun List<String>.cleanValues(): List<String> =
    map { it.trim() }.filter { it.isNotEmpty() }.distinct()

private fun Contact.hasAnyValue(): Boolean =
    !name.isNullOrBlank() || !designation.isNullOrBlank() ||
        phones.any { it.isNotBlank() } || mobiles.any { it.isNotBlank() } ||
        emails.any { it.isNotBlank() } || fax.any { it.isNotBlank() } ||
        websites.any { it.isNotBlank() } || addresses.any { it.isNotBlank() } ||
        supportedServices.any { it.isNotBlank() }

private fun Office.hasAnyValue(): Boolean =
    !label.isNullOrBlank() ||
        phones.any { it.isNotBlank() } || mobiles.any { it.isNotBlank() } ||
        emails.any { it.isNotBlank() } || fax.any { it.isNotBlank() } ||
        websites.any { it.isNotBlank() } || addresses.any { it.isNotBlank() } ||
        supportedServices.any { it.isNotBlank() }
