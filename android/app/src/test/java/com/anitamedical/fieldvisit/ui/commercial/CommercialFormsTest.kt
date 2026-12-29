package com.anitamedical.fieldvisit.ui.commercial

import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.data.QuotationLineIn
import com.anitamedical.fieldvisit.data.QuotationLineOut
import com.anitamedical.fieldvisit.data.QuotationOut
import com.anitamedical.fieldvisit.data.ServiceCatalogue
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CommercialFormsTest {
    private val wireJson = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    // Money parsers remain as preparer-only helpers (PO capture etc.).
    @Test
    fun parsesRupeesToPaise() {
        assertEquals(10000L, parseRupeesToPaise("100"))
        assertEquals(100050L, parseRupeesToPaise("1,000.50"))
        assertEquals(28320L, parseRupeesToPaise("283.2"))
        assertEquals(1L, parseRupeesToPaise("0.005"))
        assertEquals(0L, parseRupeesToPaise("0"))
        assertNull(parseRupeesToPaise(""))
        assertNull(parseRupeesToPaise("-5"))
        assertNull(parseRupeesToPaise("abc"))
        assertNull(parseRupeesToPaise("99999999999"))
    }

    @Test
    fun parsesPercentToBp() {
        assertEquals(1800, parsePercentToBp("18"))
        assertEquals(250, parsePercentToBp("2.5"))
        assertEquals(1800, parsePercentToBp("18%"))
        assertEquals(0, parsePercentToBp("0"))
        assertNull(parsePercentToBp("101"))
        assertNull(parsePercentToBp(""))
        assertNull(parsePercentToBp("abc"))
    }

    @Test
    fun moneyTextRoundTrips() {
        assertEquals("100", paiseToRupeesText(10000))
        assertEquals("283.2", paiseToRupeesText(28320))
        assertEquals("0.5", paiseToRupeesText(50))
        assertEquals("18", bpToPercentText(1800))
        assertEquals("2.5", bpToPercentText(250))
        assertEquals("2", formatQuantity(2.0))
        assertEquals("2.5", formatQuantity(2.5))
    }

    private val material = MaterialOut(
        id = "mat-1",
        code = "CT-FILTER",
        name = "CT filter",
        unit = "pcs",
        unitPriceMinor = 10000,
        priceVisible = true,
        hsnSac = "8481",
        gstRateBp = 1800,
    )

    // CQW/Q02: field lines need only a master pick + quantity; no rate,
    // discount, GST, HSN or unit is authored client-side.
    @Test
    fun partLineFromMasterNeedsQuantityOnly() {
        val created = QuotationLineForm.fromMaterial(material)
        assertEquals("mat-1", created.materialId)
        assertEquals("part", created.kind)
        assertEquals("CT-FILTER · CT filter", created.label)
        assertEquals("pcs", created.unitHint)
        assertEquals(listOf("quantity"), created.issues())
        assertNull(created.toLine())

        val line = created.copy(quantity = "2")
        assertEquals(emptyList<String>(), line.issues())
        val request = requireNotNull(line.toLine())
        assertEquals("part", request.kind)
        assertEquals("mat-1", request.materialId)
        assertNull(request.serviceId)
        assertEquals(2.0, request.quantity, 0.0)
        assertNull(request.description)
        assertNull(request.hsnSac)
        assertNull(request.unit)
        assertNull(request.ratePaise)
        assertNull(request.discountPaise)
        assertNull(request.gstRateBp)
    }

    @Test
    fun fieldLineJsonOmitsEveryMasterOwnedKey() {
        val request = requireNotNull(
            QuotationLineForm.fromMaterial(material).copy(quantity = "2").toLine(),
        )
        val encoded = wireJson.encodeToString(request)
        assertTrue(encoded.contains("\"material_id\":\"mat-1\""))
        assertTrue(encoded.contains("\"quantity\":2.0"))
        assertFalse("description must be omitted", encoded.contains("description"))
        assertFalse("hsn_sac must be omitted", encoded.contains("hsn_sac"))
        assertFalse("unit must be omitted", encoded.contains("\"unit\""))
        assertFalse("rate_paise must be omitted", encoded.contains("rate_paise"))
        assertFalse("discount_paise must be omitted", encoded.contains("discount_paise"))
        assertFalse("gst_rate_bp must be omitted", encoded.contains("gst_rate_bp"))
        assertFalse("no client 18% GST default", encoded.contains("1800"))
    }

    @Test
    fun lineValidationRequiresMasterLinkAndQuantity() {
        val blank = QuotationLineForm()
        assertTrue(blank.issues().contains("master"))
        assertTrue(blank.issues().contains("quantity"))
        assertNull(blank.toLine())

        val zero = QuotationLineForm.fromMaterial(material).copy(quantity = "0")
        assertTrue(zero.issues().contains("quantity"))
        assertNull(zero.toLine())

        val legacy = QuotationLineForm(kind = "service", quantity = "1", legacyFreeText = true)
        assertTrue(legacy.issues().contains("master"))
        assertNull(legacy.toLine())

        val mismatched = QuotationLineForm(
            kind = "service",
            materialId = "mat-1",
            quantity = "1",
        )
        assertTrue(mismatched.issues().contains("kind"))
        assertNull(mismatched.toLine())
    }

    private val service = ServiceCatalogue(
        id = "srv-1",
        code = "SRV-CAL-01",
        name = "Tube calibration",
        sacCode = "9987",
        // Masked for field users — the picker never sees a price.
        standardChargePaise = null,
        gstRateBp = null,
    )

    @Test
    fun serviceLineCollectsQuantityOnlyAndNeverSendsMoney() {
        val line = QuotationLineForm.fromService(service)
        assertEquals(emptyList<String>(), line.issues())
        assertEquals("srv-1", line.serviceId)

        val request = requireNotNull(line.toLine())
        assertEquals("service", request.kind)
        assertEquals("srv-1", request.serviceId)
        assertNull(request.materialId)
        assertEquals(1.0, request.quantity, 0.0)
        assertNull(request.description)
        assertNull(request.hsnSac)
        assertNull(request.unit)
        assertNull(request.ratePaise)
        assertNull(request.discountPaise)
        assertNull(request.gstRateBp)

        val encoded = wireJson.encodeToString(request)
        assertTrue(encoded.contains("\"service_id\":\"srv-1\""))
        assertFalse(encoded.contains("rate_paise"))
        assertFalse(encoded.contains("discount_paise"))
        assertFalse(encoded.contains("gst_rate_bp"))
        assertFalse(encoded.contains("hsn_sac"))
        assertFalse(encoded.contains("unit"))
    }

    @Test
    fun serviceLineRequiresQuantity() {
        val noQuantity = QuotationLineForm.fromService(service).copy(quantity = "")
        assertTrue(noQuantity.issues().contains("quantity"))
        assertNull(noQuantity.toLine())
    }

    @Test
    fun maskedServerServiceLineRoundTripsWithoutMoney() {
        val serverLine = QuotationLineOut(
            id = "line-2",
            lineNo = 2,
            kind = "service",
            serviceId = "srv-1",
            description = "Tube calibration",
            quantity = 2.0,
            // Masked by the server pre-approval: every money key is null.
            ratePaise = null,
            discountPaise = null,
            gstRateBp = null,
            lineTotalPaise = null,
            taxPaise = null,
        )
        val formLine = QuotationLineForm.fromQuotationLine(serverLine)
        assertEquals("srv-1", formLine.serviceId)
        assertEquals("Tube calibration", formLine.label)
        assertEquals("2", formLine.quantity)
        assertFalse(formLine.legacyFreeText)
        val request = requireNotNull(formLine.toLine())
        assertEquals("srv-1", request.serviceId)
        assertNull(request.ratePaise)
        assertNull(request.gstRateBp)
    }

    @Test
    fun legacyUnlinkedDraftLineIsFlaggedAndBlocked() {
        val legacy = QuotationLineOut(
            id = "line-3",
            lineNo = 3,
            kind = "service",
            description = "Installation service",
            quantity = 1.0,
            ratePaise = 5000,
            gstRateBp = 1800,
        )
        val formLine = QuotationLineForm.fromQuotationLine(legacy)
        assertTrue(formLine.legacyFreeText)
        assertTrue(formLine.issues().contains("master"))
        assertNull(formLine.toLine())
    }

    @Test
    fun quotationFormBuildsCreateRequestWithContext() {
        val form = QuotationForm(
            lines = listOf(
                QuotationLineForm.fromMaterial(material).copy(quantity = "2"),
                QuotationLineForm.fromService(service).copy(quantity = "3"),
            ),
            validUntil = "2026-12-31",
            description = "  Customer wants delivery before noon.  ",
            existingAttachments = listOf(
                QuotationExistingAttachment(id = "att-old", filename = "site.jpg"),
            ),
            pendingFiles = listOf(
                QuotationPendingFile(
                    path = "/tmp/a.pdf",
                    displayName = "notes.pdf",
                    mime = "application/pdf",
                    sizeBytes = 1024,
                    uploadedAttachmentId = "att-new",
                ),
            ),
        )
        val request = requireNotNull(form.toCreateRequest("ticket-1"))
        assertEquals("ticket-1", request.ticketId)
        assertEquals("2026-12-31", request.validUntil)
        assertEquals("Customer wants delivery before noon.", request.description)
        assertEquals(listOf("att-old", "att-new"), request.attachmentIds)
        assertEquals(2, request.lines.size)
        assertEquals("mat-1", request.lines[0].materialId)
        assertEquals(2.0, request.lines[0].quantity, 0.0)
        assertEquals("srv-1", request.lines[1].serviceId)
        assertEquals(3.0, request.lines[1].quantity, 0.0)
        request.lines.forEach { line: QuotationLineIn ->
            assertNull(line.ratePaise)
            assertNull(line.discountPaise)
            assertNull(line.gstRateBp)
        }
    }

    @Test
    fun quotationEditRoundTripsContextAndMaskedDraft() {
        val server = QuotationOut(
            id = "q-1",
            number = null,
            ticketId = "ticket-1",
            centreId = "centre-1",
            engineerId = "user-1",
            status = "draft",
            description = "Bring the calibration kit.",
            attachments = emptyList(),
            validUntil = "2026-12-31",
            version = 1,
            lines = listOf(
                QuotationLineOut(
                    id = "line-1",
                    lineNo = 1,
                    kind = "part",
                    materialId = "mat-1",
                    description = "CT filter",
                    quantity = 2.0,
                    unit = "pcs",
                ),
            ),
        )
        val form = QuotationForm.fromQuotation(server)
        assertEquals("Bring the calibration kit.", form.description)
        assertEquals("2026-12-31", form.validUntil)
        assertEquals(1, form.lines.size)
        assertFalse(form.lines[0].legacyFreeText)

        val update = requireNotNull(form.toUpdateRequest())
        assertEquals("Bring the calibration kit.", update.description)
        assertEquals(emptyList<String>(), update.attachmentIds)
        assertEquals("mat-1", update.lines!![0].materialId)
        assertNull(update.lines!![0].ratePaise)
        assertNull(update.lines!![0].gstRateBp)

        val cleared = form.copy(description = "").toUpdateRequest()
        assertNotNull(cleared)
        assertEquals("", cleared!!.description)
    }

    @Test
    fun purchaseOrderFormPrefillsAndValidates() {
        val quoteLine = QuotationLineOut(
            id = "line-1",
            lineNo = 1,
            kind = "part",
            materialId = "mat-1",
            description = "CT filter",
            hsnSac = "8481",
            quantity = 2.0,
            unit = "pcs",
            ratePaise = 10000,
            discountPaise = 1000,
            gstRateBp = 1800,
            lineTotalPaise = 19000,
            taxPaise = 3420,
        )
        val form = PurchaseOrderForm(
            poNumber = "PO-2026-001",
            poDate = "2026-12-01",
            lines = listOf(PurchaseOrderLineForm.fromQuotationLine(quoteLine)),
        )
        val request = requireNotNull(form.toRequest("quote-1"))
        assertEquals("quote-1", request.quotationId)
        assertEquals("PO-2026-001", request.poNumber)
        assertEquals("2026-12-01", request.poDate)
        assertEquals(1000L, request.lines[0].discountPaise)

        val maskedQuoteLine = quoteLine.copy(ratePaise = null, discountPaise = null, gstRateBp = null)
        val maskedFormLine = PurchaseOrderLineForm.fromQuotationLine(maskedQuoteLine)
        assertEquals("", maskedFormLine.rateRupees)
        assertEquals("", maskedFormLine.gstPercent)

        val missingNumber = form.copy(poNumber = " ")
        assertTrue(missingNumber.missingFields().contains("customer PO number"))
        assertNull(missingNumber.toRequest("quote-1"))
    }
}
