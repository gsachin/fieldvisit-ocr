package com.anitamedical.fieldvisit.ui.inventory

import com.anitamedical.fieldvisit.data.MaterialOut
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MaterialFormTest {
    private val material = MaterialOut(
        id = "material-1",
        code = "FILTER-CT-01",
        name = "CT filter",
        unit = "pcs",
    )

    @Test
    fun emptyFormReportsMaterialAndQuantity() {
        assertEquals(listOf("material", "quantity"), MaterialForm().missingFields())
    }

    @Test
    fun quantityAcceptsDecimalCommaAndRejectsZero() {
        assertNull(MaterialForm(selected = material, quantity = "0").quantityValue())
        assertNull(MaterialForm(selected = material, quantity = "-1").quantityValue())
        assertNull(MaterialForm(selected = material, quantity = "abc").quantityValue())
        assertEquals(
            2.5,
            MaterialForm(selected = material, quantity = "2,5").quantityValue() ?: 0.0,
            0.001,
        )
    }

    @Test
    fun requestUsesTheMaterialUnitAndReason() {
        val request = MaterialForm(
            selected = material,
            quantity = "3",
            transactionType = "damaged",
            reason = " Seal broken ",
        ).toRequest("attachment-1")

        assertEquals("material-1", request?.materialId)
        assertEquals("damaged", request?.transactionType)
        assertEquals(3.0, request?.quantity ?: 0.0, 0.001)
        assertEquals("pcs", request?.unit)
        assertEquals("Seal broken", request?.reason)
        assertEquals("attachment-1", request?.evidenceAttachmentId)
    }

    @Test
    fun anIncompleteFormCannotBuildARequest() {
        assertNull(MaterialForm(quantity = "1").toRequest(null))
        assertTrue(MaterialForm(selected = material).missingFields().contains("quantity"))
    }

    @Test
    fun replacedMovementRequiresReplacementEvidence() {
        val missing = MaterialForm(
            selected = material,
            quantity = "1",
            transactionType = "replaced",
        )
        assertTrue(missing.missingFields().contains("replacement photo"))

        val complete = missing.copy(evidencePath = "/tmp/replacement.jpg")
        assertTrue(!complete.missingFields().contains("replacement photo"))

        val request = complete.toRequest("attachment-1")
        assertEquals("replaced", request?.transactionType)
        assertEquals("attachment-1", request?.evidenceAttachmentId)
    }

    @Test
    fun nonReplacedMovementsDoNotRequireEvidence() {
        val form = MaterialForm(
            selected = material,
            quantity = "1",
            transactionType = "used",
        )
        assertTrue(!form.missingFields().contains("replacement photo"))
    }

    @Test
    fun adjustmentDecreaseRequiresAReason() {
        val missing = MaterialForm(
            selected = material,
            quantity = "1",
            transactionType = "adjustment",
            direction = "decrease",
        )
        assertTrue(missing.missingFields().contains("reason"))

        val complete = missing.copy(reason = "Stock count correction")
        assertTrue(!complete.missingFields().contains("reason"))
    }

    @Test
    fun decreaseRequestCarriesDirection() {
        val request = MaterialForm(
            selected = material,
            quantity = "2",
            transactionType = "adjustment",
            direction = "decrease",
            reason = "Cycle count correction",
        ).toRequest(null)

        assertEquals("decrease", request?.direction)
        assertEquals("adjustment", request?.transactionType)
    }

    @Test
    fun nonAdjustmentDefaultsToIncrease() {
        val request = MaterialForm(
            selected = material,
            quantity = "1",
            transactionType = "used",
        ).toRequest(null)

        assertEquals("increase", request?.direction)
    }

    @Test
    fun conditionDefaultsFollowTheMovementType() {
        assertEquals("used", defaultCondition("used"))
        assertEquals("used", defaultCondition("damaged"))
        assertEquals("used", defaultCondition("replaced"))
        assertEquals("new", defaultCondition("returned"))
        assertEquals("new", defaultCondition("adjustment", "increase"))
        assertEquals("used", defaultCondition("adjustment", "decrease"))
    }

    @Test
    fun requestCarriesTheSelectedCondition() {
        val request = MaterialForm(
            selected = material,
            quantity = "2",
            transactionType = "used",
            condition = "new",
        ).toRequest(null)

        assertEquals("new", request?.condition)
    }

    @Test
    fun barcodeValueTrimsAndRejectsBlank() {
        assertEquals("8901234567890", barcodeValue("  8901234567890 "))
        assertNull(barcodeValue("   "))
        assertNull(barcodeValue(null))
    }
}
