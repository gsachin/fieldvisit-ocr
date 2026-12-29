package com.anitamedical.fieldvisit.ui.commercial

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CQW-03 §2.3 / R12: Android ships the field variant only and fails closed —
 * unknown, blank or any other role gets the same price-free field variant.
 */
class QuotationFormRoleTest {
    @Test
    fun fieldVisitorGetsFieldVariant() {
        assertEquals(QuotationFormVariant.FIELD, quotationFormVariant("field_visitor"))
        assertEquals(
            QuotationFormVariant.FIELD,
            quotationFormVariant("field_visitor,reporting_manager"),
        )
    }

    @Test
    fun blankUnknownAndOtherRolesFailClosedToFieldVariant() {
        assertEquals(QuotationFormVariant.FIELD, quotationFormVariant(""))
        assertEquals(QuotationFormVariant.FIELD, quotationFormVariant("   "))
        assertEquals(QuotationFormVariant.FIELD, quotationFormVariant("reporting_manager"))
        assertEquals(QuotationFormVariant.FIELD, quotationFormVariant("accounts"))
        assertEquals(QuotationFormVariant.FIELD, quotationFormVariant("system_admin"))
        assertEquals(QuotationFormVariant.FIELD, quotationFormVariant("some_unknown_role"))
    }

    @Test
    fun fieldLineModelHasNoMoneyOrMasterOwnedInputs() {
        val fieldNames = QuotationLineForm::class.java.declaredFields
            .filter { !it.isSynthetic && !java.lang.reflect.Modifier.isStatic(it.modifiers) }
            .map { it.name }
            .toSet()
        assertEquals(
            setOf(
                "localId",
                "kind",
                "materialId",
                "serviceId",
                "label",
                "unitHint",
                "quantity",
                "legacyFreeText",
            ),
            fieldNames,
        )
        val forbidden = listOf(
            "rateRupees",
            "discountRupees",
            "gstPercent",
            "gstRateBp",
            "hsnSac",
            "ratePaise",
            "discountPaise",
            "description",
            "unit",
        )
        forbidden.forEach { name ->
            assertFalse("QuotationLineForm must not expose $name", fieldNames.contains(name))
        }
    }

    @Test
    fun formCarriesValidUntilButNoFreeTextLineFactory() {
        val formFields = QuotationForm::class.java.declaredFields
            .map { it.name }
            .toSet()
        assertTrue(formFields.contains("validUntil"))
        assertTrue(formFields.contains("description"))
        assertTrue(formFields.contains("pendingFiles"))
        assertTrue(formFields.contains("existingAttachments"))

        val companionMethods = QuotationLineForm.Companion::class.java.declaredMethods
            .map { it.name }
        assertTrue(companionMethods.contains("fromMaterial"))
        assertTrue(companionMethods.contains("fromService"))
        assertFalse(companionMethods.any { it.contains("FreeText", ignoreCase = true) })
    }

    @Test
    fun fieldFormStartsEmptyAndRejectsUnlinkedFreeText() {
        val form = QuotationForm()
        assertTrue(form.lines.isEmpty())
        assertTrue(form.validationMessages().contains("Add at least one part or service before saving."))
        val freeText = QuotationLineForm(kind = "service", quantity = "1")
        assertTrue(freeText.issues().contains("master"))
    }
}
