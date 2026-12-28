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

    @Test
    fun invalidPinGstinAndPanReportSpecificMessages() {
        val form = CentreForm(
            centreName = "Shree Diagnostics",
            phones = listOf("+919876543210"),
            line1 = "12 MG Road",
            district = "Pune",
            pin = "4110O1",
            gstin = "27" + "AAPFU" + "0939F" + "1Z0",
            pan = "AAADU" + "0939F",
        )
        val errors = form.fieldErrors()
        assertEquals("PIN code must contain only digits (0-9).", errors["address.pin"])
        assertTrue(errors["gstin"]!!.contains("check digit (15th character) is invalid"))
        assertTrue(errors["pan"]!!.contains("4th character must be a valid holder type"))

        val valid = form.copy(
            pin = "411001",
            gstin = "27" + "AAPFU" + "0939F" + "1ZV",
            pan = "AAPFU" + "0939F",
        )
        assertTrue(valid.fieldErrors().isEmpty())
    }

    @Test
    fun pinValidationReportsLengthAndLeadingZero() {
        val base = CentreForm(
            centreName = "Shree Diagnostics",
            phones = listOf("+919876543210"),
            line1 = "12 MG Road",
            district = "Pune",
        )
        assertEquals(
            "PIN code must be exactly 6 digits (currently 5).",
            base.copy(pin = "41100").fieldErrors()["address.pin"],
        )
        assertEquals(
            "PIN code must start with a digit from 1 to 9.",
            base.copy(pin = "011001").fieldErrors()["address.pin"],
        )
    }
}
