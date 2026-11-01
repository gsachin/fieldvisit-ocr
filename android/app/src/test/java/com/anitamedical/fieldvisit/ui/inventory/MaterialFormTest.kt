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
}
