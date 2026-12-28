package com.anitamedical.fieldvisit.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class IndianIdentifiersTest {
    private val validPan = "AAPFU" + "0939F"
    private val validGstin = "27" + validPan + "1ZV"

    @Test
    fun gstinChecksumMatchesGstnReferenceExample() {
        assertEquals('V', gstinChecksum("27AAPFU0939F1Z"))
        assertNull(gstinValidationError(validGstin))
        assertNull(gstinValidationError(" 27-aapfu-0939f-1zv "))
        assertTrue(gstinValidationError("27AAPFU0939F1Z")!!.contains("exactly 15 characters"))
    }

    @Test
    fun gstinErrorsNameTheFailingPart() {
        assertTrue(gstinValidationError("AB" + validGstin.drop(2))!!.contains("numeric state code"))
        assertEquals(
            "GSTIN state code '00' is not a valid GST state code.",
            gstinValidationError("00" + validGstin.drop(2)),
        )
        val badPanBase = "27ABCDE1234F1Z"
        assertEquals(
            "GSTIN characters 3-12 are not a valid PAN: PAN 4th character must be a " +
                "valid holder type (A, B, C, F, G, H, J, L, P or T); got 'D'.",
            gstinValidationError(badPanBase + gstinChecksum(badPanBase)),
        )
        assertTrue(gstinValidationError("27AAPFU0939F0ZV")!!.contains("13th character"))
        assertEquals("GSTIN 14th character must be 'Z'.", gstinValidationError("27AAPFU0939F1YV"))
        assertEquals(
            "GSTIN check digit (15th character) is invalid; expected 'V' for the first 14 characters.",
            gstinValidationError("27" + validPan + "1Z0"),
        )
    }

    @Test
    fun panErrorsNameTheFailingPart() {
        assertNull(panValidationError(validPan))
        assertEquals("PAN must be exactly 10 characters (currently 9).", panValidationError("AAPFU0939"))
        assertEquals("PAN characters 1-5 must be letters (A-Z).", panValidationError("AAP2U0939F"))
        assertEquals(
            "PAN 4th character must be a valid holder type (A, B, C, F, G, H, J, L, P or T); got 'D'.",
            panValidationError("AAADU" + "0939F"),
        )
        assertEquals("PAN characters 6-9 must be digits (0-9).", panValidationError("AAPFUA939F"))
        assertEquals("PAN characters 6-9 cannot be 0000.", panValidationError("AAPFU" + "0000F"))
        assertEquals("PAN character 10 must be a letter (A-Z).", panValidationError("AAPFU09391"))
    }

    @Test
    fun pinValidationRequiresSixNumericDigitsStartingOneToNine() {
        assertNull(pinValidationError("411001"))
        assertEquals("PIN code is required.", pinValidationError("", required = true))
        assertEquals("PIN code must contain only digits (0-9).", pinValidationError("4110O1"))
        assertEquals("PIN code must be exactly 6 digits (currently 5).", pinValidationError("41100"))
        assertEquals(
            "PIN code must start with a digit from 1 to 9.",
            pinValidationError("011001"),
        )
        assertTrue(isValidPin("410208"))
        assertFalse(isValidPin("41020"))
    }
}
