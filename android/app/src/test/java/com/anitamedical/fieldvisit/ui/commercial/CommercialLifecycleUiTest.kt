package com.anitamedical.fieldvisit.ui.commercial

import com.anitamedical.fieldvisit.ui.components.Tone
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * T14/§12 Android: status labels/tones for the two new lifecycle states and
 * the mandatory customer rejection reason (D4).
 */
class CommercialLifecycleUiTest {
    @Test
    fun labelsAndTonesCoverTheNewLifecycleStates() {
        assertEquals("Commercial Approved", commercialStatusLabel("commercial_approved"))
        assertEquals("Inventory Verified", commercialStatusLabel("inventory_verified"))
        assertEquals(Tone.Warning, commercialTone("commercial_approved"))
        assertEquals(Tone.Warning, commercialTone("inventory_verified"))
        assertEquals(Tone.Warning, commercialTone("pending_approval"))
        assertEquals(Tone.Warning, commercialTone("issued"))
        assertEquals(Tone.Success, commercialTone("accepted"))
        assertEquals(Tone.Danger, commercialTone("rejected"))
        assertEquals(Tone.Neutral, commercialTone("draft"))
    }

    @Test
    fun customerRejectReasonIsMandatory() {
        assertEquals(
            "Add the customer's rejection reason.",
            quotationRejectReasonError(""),
        )
        assertEquals(
            "Add the customer's rejection reason.",
            quotationRejectReasonError("   "),
        )
        assertNull(quotationRejectReasonError("Customer chose another supplier."))
    }
}
