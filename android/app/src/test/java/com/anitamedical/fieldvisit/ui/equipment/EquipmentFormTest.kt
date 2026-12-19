package com.anitamedical.fieldvisit.ui.equipment

import com.anitamedical.fieldvisit.data.EquipmentModelOut
import com.anitamedical.fieldvisit.data.NameplateExtraction
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EquipmentFormTest {
    @Test
    fun missingFieldsReportsTheRequiredNameplateValues() {
        val form = EquipmentForm()
        assertEquals(listOf("make", "model", "serial number"), form.missingFields())
    }

    @Test
    fun formIsFilledFromTheNameplateExtraction() {
        val form = EquipmentForm.from(
            NameplateExtraction(
                make = "ANITA",
                model = "ANITA-CT-64",
                serialNumber = "AMS-778812",
                equipmentType = "CT scanner",
            ),
        )
        assertEquals("ANITA", form.make)
        assertEquals("ANITA-CT-64", form.modelText)
        assertEquals("AMS-778812", form.serialNumber)
        assertTrue(form.missingFields().isEmpty())
    }

    @Test
    fun selectingAModelFillsMakeAndRecordsTheModelId() {
        val model = EquipmentModelOut(
            id = "model-1",
            productCode = "ANITA-CT-64",
            name = "Anita CT 64",
            brand = "Anita",
        )
        val form = EquipmentForm(modelText = "CT").selectModel(model)
        assertEquals("Anita", form.make)
        assertEquals("Anita CT 64", form.modelText)
        assertEquals("model-1", form.modelId)
        assertTrue(form.modelDisplay.contains("ANITA-CT-64"))
    }

    @Test
    fun editingTheModelTextClearsTheSelectedModel() {
        val model = EquipmentModelOut(
            id = "model-1",
            productCode = "ANITA-CT-64",
            name = "Anita CT 64",
        )
        val form = EquipmentForm().selectModel(model).editModelText("Unknown CT")
        assertEquals("Unknown CT", form.modelText)
        assertNull(form.modelId)
    }

    @Test
    fun requestContainsOnlyMeaningfulValues() {
        val request = EquipmentForm(
            make = " ANITA ",
            modelText = "ANITA-CT-64",
            serialNumber = " AMS-778812 ",
        ).toRequest("centre-1")

        assertEquals("centre-1", request.centreId)
        assertEquals("ANITA", request.make)
        assertEquals("ANITA-CT-64", request.modelText)
        assertEquals("AMS-778812", request.serialNumber)
        assertNull(request.modelId)
        assertNull(request.assetRef)
        assertNull(request.nameplateAttachmentId)
    }

    @Test
    fun requestCarriesTheNameplateAttachmentId() {
        val form = EquipmentForm.from(
            NameplateExtraction(
                make = "ANITA",
                model = "ANITA-CT-64",
                serialNumber = "AMS-778812",
            ),
            nameplateAttachmentId = "attachment-1",
        )

        assertEquals("attachment-1", form.nameplateAttachmentId)
        assertEquals("attachment-1", form.toRequest("centre-1").nameplateAttachmentId)
    }
}
