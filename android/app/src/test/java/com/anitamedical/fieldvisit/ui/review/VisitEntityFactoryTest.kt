package com.anitamedical.fieldvisit.ui.review

import com.anitamedical.fieldvisit.data.Contact
import com.anitamedical.fieldvisit.data.Office
import com.anitamedical.fieldvisit.data.decodeContacts
import com.anitamedical.fieldvisit.data.decodeList
import com.anitamedical.fieldvisit.db.SyncState
import com.anitamedical.fieldvisit.db.VisitEntity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class VisitEntityFactoryTest {
    @Test
    fun editPreservesIdentityAndClearsReviewNotes() {
        val existing = VisitEntity(
            id = "visit-1",
            employeeName = "Field team",
            createdAt = 1234L,
            capturedAt = "2026-10-31T10:00:00Z",
            imagePath = "/tmp/card.jpg",
            rawOcr = "GEETA KALE...",
            warningsJson = """["Old warning"]""",
            autoFixesJson = """["Old fix"]""",
            verificationJson = """["Aadhaar Card verified"]""",
            syncState = SyncState.SYNCED,
        )
        val form = VisitForm(
            company = "Anita Medical",
            contacts = listOf(
                Contact(
                    name = "Geeta Kale",
                    designation = "Cook",
                    mobiles = listOf("7558432232"),
                    supportedServices = listOf("Bhandi: Rs.800 PM"),
                ),
            ),
            offices = listOf(
                Office(
                    label = "Head Office",
                    addresses = listOf("12 MG Road, Pune"),
                ),
            ),
            city = "Pune",
            locality = "Bavdhan",
            verification = listOf("Aadhaar Card verified"),
            warnings = emptyList(),
            autoFixes = emptyList(),
            imagePath = "/tmp/card.jpg",
            ocrText = "GEETA KALE...",
            modelName = "llama3.2:3b",
            promptVersion = "extract-v8",
        )

        val updated = form.toEntity(existing.id, existing = existing)

        assertEquals(existing.id, updated.id)
        assertEquals(existing.createdAt, updated.createdAt)
        assertEquals(existing.capturedAt, updated.capturedAt)
        assertEquals(existing.imagePath, updated.imagePath)
        assertEquals(existing.rawOcr, updated.rawOcr)
        assertEquals(existing.employeeName, updated.employeeName)
        assertEquals(SyncState.PENDING, updated.syncState)
        assertEquals("[]", updated.warningsJson)
        assertEquals("[]", updated.autoFixesJson)
        assertEquals(listOf("7558432232"), decodeList(updated.mobileNumbersJson))
        assertEquals(listOf("7558432232"), decodeList(updated.phoneNumbersJson))
        assertEquals("Bavdhan", updated.locality)
        assertEquals("Head Office: 12 MG Road, Pune", updated.address)
        assertEquals(listOf("Aadhaar Card verified"), decodeList(updated.verificationJson))

        val contact = decodeContacts(updated.contactsJson).single()
        assertEquals("Geeta Kale", contact.name)
        assertEquals(listOf("Bhandi: Rs.800 PM"), contact.supportedServices)
    }

    @Test
    fun removingAllLineItemsLeavesEmptyChannels() {
        val entity = VisitForm(company = "Anita Medical").toEntity("visit-2")

        assertNull(entity.phoneNumber)
        assertNull(entity.email)
        assertNull(entity.address)
        assertEquals("[]", entity.phoneNumbersJson)
        assertEquals("[]", entity.mobileNumbersJson)
        assertEquals("[]", entity.emailsJson)
        assertEquals("[]", entity.addressesJson)
        assertEquals("[]", entity.contactsJson)
        assertEquals("[]", entity.officesJson)
        assertEquals(SyncState.PENDING, entity.syncState)
    }
}
