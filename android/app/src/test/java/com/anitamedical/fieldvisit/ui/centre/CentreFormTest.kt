package com.anitamedical.fieldvisit.ui.centre

import com.anitamedical.fieldvisit.data.CentreAddress
import com.anitamedical.fieldvisit.data.CentreExtraction
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CentreFormTest {
    @Test
    fun emptyFormReportsAllMandatoryFields() {
        assertEquals(
            setOf(
                "centre_name",
                "phones",
                "address.line1",
                "address.pin",
                "address.district",
            ),
            CentreForm().missingFields().toSet(),
        )
    }

    @Test
    fun completeFormHasNoMissingFields() {
        val form = CentreForm(
            centreName = "Shree Diagnostics",
            phones = listOf("+919876543210"),
            line1 = "12 MG Road",
            district = "Pune",
            pin = "411001",
        )
        assertTrue(form.missingFields().isEmpty())
    }

    @Test
    fun proposalTrimsValuesAndDropsBlankChannels() {
        val form = CentreForm(
            centreName = "  Shree Diagnostics  ",
            ownerName = " ",
            phones = listOf(" +919876543210 ", ""),
            services = listOf("CT scan", " "),
            line1 = "12 MG Road",
            district = "Pune",
            pin = "411001",
        )

        val proposal = form.toProposal(
            submissionId = "submission-1",
            requestedByPhone = "+919700000001",
            location = null,
        )

        assertEquals("Shree Diagnostics", proposal.centre.centreName)
        assertNull(proposal.centre.ownerName)
        assertEquals(listOf("+919876543210"), proposal.centre.phones)
        assertEquals(listOf("CT scan"), proposal.centre.services)
        assertEquals("12 MG Road", proposal.address.line1)
        assertEquals("submission-1", proposal.submissionId)
    }

    @Test
    fun legacyPostOfficeNameFallsBackIntoPostOfficeWrite() {
        val form = CentreForm.from(
            CentreExtraction(
                centreName = "Legacy Clinic",
                address = CentreAddress(
                    line1 = "1 Legacy Road",
                    district = "Pune",
                    pin = "411001",
                    postOffice = null,
                    postOfficeName = "Legacy Only PO",
                ),
            ),
        )
        assertEquals("Legacy Only PO", form.postOffice)
        val proposal = form.toProposal(
            submissionId = "submission-legacy",
            requestedByPhone = "+919700000001",
            location = null,
        )
        assertEquals("Legacy Only PO", proposal.address.postOffice)
        val patchAddress = form.toPatchData()["address"].toString()
        assertTrue(patchAddress.contains("\"post_office\":\"Legacy Only PO\""))
    }

    @Test
    fun blankCentreCodeShowsGeneratedOnApprovalOnReview() {
        assertEquals("Generated on approval", centreCodeReviewLabel(""))
        assertEquals("Generated on approval", centreCodeReviewLabel("   "))
        assertEquals("LEGACY-01", centreCodeReviewLabel(" LEGACY-01 "))
    }

    @Test
    fun patchDataContainsCentreAndAddressFields() {
        val data = CentreForm(
            centreName = "Shree Diagnostics",
            line1 = "12 MG Road",
            pin = "411001",
        ).toPatchData()

        assertTrue(data.containsKey("centre_name"))
        assertTrue(data.containsKey("phones"))
        assertTrue(data.containsKey("address"))
    }
}
