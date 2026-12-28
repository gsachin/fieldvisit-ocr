package com.anitamedical.fieldvisit.ui.commercial

import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.data.QuotationLineOut
import com.anitamedical.fieldvisit.data.ServiceCatalogue
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CommercialFormsTest {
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

    @Test
    fun partLinePrefillsFromMaterialMaster() {
        val line = QuotationLineForm.fromMaterial(material).copy(quantity = "2")
        assertEquals(emptyList<String>(), line.issues())
        val request = requireNotNull(line.toLine())
        assertEquals("part", request.kind)
        assertEquals("mat-1", request.materialId)
        assertEquals("CT filter", request.description)
        assertEquals("8481", request.hsnSac)
        assertEquals(10000L, request.ratePaise)
        assertEquals(1800, request.gstRateBp)
        assertEquals("pcs", request.unit)
    }

    @Test
    fun lineValidationMirrorsBackendSchema() {
        val partWithoutMaterial = QuotationLineForm(
            kind = "part",
            description = "Filter",
            quantity = "1",
            rateRupees = "100",
        )
        assertTrue(partWithoutMaterial.issues().contains("part material"))

        val blank = QuotationLineForm()
        assertTrue(blank.issues().contains("description"))
        assertTrue(blank.issues().contains("quantity"))
        assertEquals(null, blank.toLine())
    }

    // T13/AND-03: a Service Master line is priced by the server. The form
    // collects the quantity only and must never send a client-side price.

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
    fun serviceLineCollectsQuantityAndSendsZeroPricePlaceholders() {
        val line = QuotationLineForm.fromService(service)
        assertEquals(emptyList<String>(), line.issues())

        val request = requireNotNull(line.toLine())
        assertEquals("service", request.kind)
        assertEquals("srv-1", request.serviceId)
        assertEquals("Tube calibration", request.description)
        assertEquals(1.0, request.quantity, 0.0)
        // The server fills rate/discount/GST/SAC from the catalogue, so the
        // client sends zero placeholders and no SAC at all.
        assertEquals(0L, request.ratePaise)
        assertEquals(0L, request.discountPaise)
        assertEquals(0, request.gstRateBp)
        assertEquals(null, request.hsnSac)
        assertEquals(null, request.materialId)
    }

    @Test
    fun serviceLineIgnoresAnyTypedPriceText() {
        val hostile = QuotationLineForm.fromService(service).copy(
            rateRupees = "1",
            discountRupees = "99999",
            gstPercent = "0",
            hsnSac = "0000",
            quantity = "3",
        )
        assertEquals(emptyList<String>(), hostile.issues())
        val request = requireNotNull(hostile.toLine())
        assertEquals("srv-1", request.serviceId)
        assertEquals(3.0, request.quantity, 0.0)
        assertEquals(0L, request.ratePaise)
        assertEquals(0L, request.discountPaise)
        assertEquals(0, request.gstRateBp)
        assertEquals(null, request.hsnSac)
    }

    @Test
    fun serviceLineStillRequiresAQuantity() {
        val noQuantity = QuotationLineForm.fromService(service).copy(quantity = "")
        assertTrue(noQuantity.issues().contains("quantity"))
        assertEquals(null, noQuantity.toLine())
    }

    @Test
    fun serviceLineRoundTripsFromTheServer() {
        val serverLine = QuotationLineOut(
            id = "line-2",
            lineNo = 2,
            kind = "service",
            serviceId = "srv-1",
            description = "Tube calibration",
            hsnSac = "9987",
            quantity = 2.0,
            ratePaise = 150000,
            discountPaise = 0,
            gstRateBp = 1800,
            lineTotalPaise = 300000,
            taxPaise = 54000,
        )
        val formLine = QuotationLineForm.fromQuotationLine(serverLine)
        assertEquals("srv-1", formLine.serviceId)
        val request = requireNotNull(formLine.toLine())
        // Re-saving a loaded service line keeps the reference and still sends
        // no price of its own.
        assertEquals("srv-1", request.serviceId)
        assertEquals(0L, request.ratePaise)
        assertEquals(0, request.gstRateBp)
    }

    @Test
    fun quotationFormBuildsCreateRequest() {
        val form = QuotationForm(
            lines = listOf(
                QuotationLineForm.fromMaterial(material).copy(quantity = "2", discountRupees = "10"),
                QuotationLineForm(
                    description = "Installation service",
                    hsnSac = "9987",
                    quantity = "1",
                    rateRupees = "50",
                    gstPercent = "18",
                ),
            ),
            validUntil = "2026-12-31",
        )
        val request = requireNotNull(form.toCreateRequest("ticket-1"))
        assertEquals("ticket-1", request.ticketId)
        assertEquals("2026-12-31", request.validUntil)
        assertEquals(2, request.lines.size)
        assertEquals(1000L, request.lines[0].discountPaise)
        assertEquals(5000L, request.lines[1].ratePaise)
        assertEquals(null, request.lines[1].materialId)
    }

    @Test
    fun quotationEditRoundTripsServerAmounts() {
        val serverLine = QuotationLineOut(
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
        val formLine = QuotationLineForm.fromQuotationLine(serverLine)
        val request = requireNotNull(formLine.toLine())
        assertEquals("mat-1", request.materialId)
        assertEquals(2.0, request.quantity, 0.0)
        assertEquals(10000L, request.ratePaise)
        assertEquals(1000L, request.discountPaise)
        assertEquals(1800, request.gstRateBp)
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

        val missingNumber = form.copy(poNumber = " ")
        assertTrue(missingNumber.missingFields().contains("customer PO number"))
        assertEquals(null, missingNumber.toRequest("quote-1"))
    }
}
