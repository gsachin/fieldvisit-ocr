package com.anitamedical.fieldvisit.ui.commercial

import com.anitamedical.fieldvisit.data.CommercialRegisterItemOut
import com.anitamedical.fieldvisit.data.QuotationLineOut
import com.anitamedical.fieldvisit.data.QuotationOut
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CQW-03 §4 / R7: lifecycle-aware price display. Masked money (server nulls)
 * is hidden completely — never ₹0, never a placeholder.
 */
class QuotationMoneyDisplayTest {
    private fun quote(
        status: String = "draft",
        number: String? = null,
        total: Long? = null,
        contingency: Long? = null,
        lines: List<QuotationLineOut> = emptyList(),
    ) = QuotationOut(
        id = "q-1",
        number = number,
        ticketId = "ticket-1",
        centreId = "centre-1",
        engineerId = "user-1",
        status = status,
        subtotalPaise = total?.let { it - 100 },
        discountPaise = total?.let { 100 },
        taxablePaise = total,
        cgstPaise = total?.let { 90 },
        sgstPaise = total?.let { 90 },
        igstPaise = total?.let { 0 },
        taxPaise = total?.let { 180 },
        totalPaise = total,
        contingencyPaise = contingency,
        lines = lines,
    )

    private fun maskedLine() = QuotationLineOut(
        id = "l1",
        lineNo = 1,
        kind = "part",
        materialId = "m-1",
        description = "CT filter",
        quantity = 2.0,
        unit = "pcs",
    )

    @Test
    fun maskedQuotationHidesAllMoneyAndShowsOneNotice() {
        val q = quote(status = "draft", total = null, lines = listOf(maskedLine()))
        assertFalse(quotationMoneyVisible(q))
        assertEquals(
            "Pricing is hidden until the office issues this quotation.",
            pricingHiddenNotice(q),
        )
        assertTrue(quotationSummaryRows(q).isEmpty())
        val line = q.lines.single()
        assertEquals("2 pcs", quotationLineMeta(line))
        assertNull(quotationLineAmount(line))
        assertFalse(quotationLineMeta(line).contains("₹"))
        assertFalse(quotationLineMeta(line).contains("HSN"))
        assertFalse(quotationLineMeta(line).contains("GST"))
    }

    @Test
    fun issuedQuotationRendersMoneyAndNoNotice() {
        val line = QuotationLineOut(
            id = "l1",
            lineNo = 1,
            kind = "service",
            serviceId = "s-1",
            description = "Calibration",
            hsnSac = "9987",
            quantity = 1.0,
            unit = "job",
            ratePaise = 150000,
            gstRateBp = 1800,
            lineTotalPaise = 150000,
            taxPaise = 27000,
        )
        val q = quote(status = "issued", number = "QTN-2026-0001", total = 28320, lines = listOf(line))
        assertTrue(quotationMoneyVisible(q))
        assertNull(pricingHiddenNotice(q))
        val rows = quotationSummaryRows(q).toMap()
        assertTrue(rows.containsKey("Taxable value"))
        assertTrue(rows.containsKey("CGST + SGST"))
        assertTrue(rows.containsKey("Tax total"))
        assertTrue(rows.containsKey("Total"))
        assertEquals("QTN-2026-0001", quotationTitle(q.number, q.status))

        val meta = quotationLineMeta(line)
        assertTrue(meta.contains("1 job"))
        assertTrue(meta.contains("HSN/SAC 9987"))
        assertTrue(meta.contains("GST 18%"))
        assertNotNull(quotationLineAmount(line))
    }

    @Test
    fun grandTotalAndContingencyOnlyWhenVisibleAndNonZero() {
        val visible = quote(status = "accepted", total = 28320, contingency = 5000)
        val rows = quotationSummaryRows(visible).toMap()
        assertTrue(rows.containsKey("Contingency"))
        assertTrue(rows.containsKey("Grand total"))

        val zeroContingency = quote(status = "accepted", total = 28320, contingency = 0)
        val zeroRows = quotationSummaryRows(zeroContingency).toMap()
        assertFalse(zeroRows.containsKey("Contingency"))
        assertFalse(zeroRows.containsKey("Grand total"))

        val masked = quote(status = "draft", total = null, contingency = null)
        assertTrue(quotationSummaryRows(masked).isEmpty())
    }

    @Test
    fun titleFallbackIsStatusAware() {
        assertEquals("Draft", quotationTitle(null, "draft"))
        assertEquals("Quotation", quotationTitle(null, "pending_approval"))
        assertEquals("Quotation", quotationTitle(null, "issued"))
        assertEquals("QTN-2026-0001", quotationTitle("QTN-2026-0001", "draft"))
    }

    @Test
    fun registerRowHidesMaskedTotalAndMismatch() {
        val masked = CommercialRegisterItemOut(
            id = "q-1",
            ticketId = "t-1",
            centreId = "c-1",
            status = "draft",
            totalPaise = null,
            mismatchPaise = null,
        )
        assertNull(quotationRegisterTotalRow(masked))
        assertNull(quotationRegisterMismatch(masked))

        val visible = masked.copy(status = "issued", totalPaise = 28320, mismatchPaise = 0)
        assertNotNull(quotationRegisterTotalRow(visible))
        assertNull(quotationRegisterMismatch(visible))

        val mismatched = visible.copy(mismatchPaise = -500)
        assertTrue(quotationRegisterMismatch(mismatched)!!.contains("Δ"))
        assertEquals("Draft", quotationTitle(masked.number, masked.status))
    }

    @Test
    fun maskedMoneyResponseDecodesWithNulls() {
        val json = Json { ignoreUnknownKeys = true }
        val decoded = json.decodeFromString<QuotationOut>(
            """
            {
              "id": "q-1",
              "ticket_id": "ticket-1",
              "centre_id": "centre-1",
              "engineer_id": "user-1",
              "status": "pending_approval",
              "subtotal_paise": null,
              "total_paise": null,
              "contingency_paise": null,
              "lines": [
                {
                  "id": "l1",
                  "line_no": 1,
                  "kind": "part",
                  "material_id": "m-1",
                  "description": "CT filter",
                  "quantity": 2.0,
                  "rate_paise": null,
                  "discount_paise": null,
                  "gst_rate_bp": null,
                  "line_total_paise": null,
                  "tax_paise": null
                }
              ]
            }
            """.trimIndent(),
        )
        assertFalse(quotationMoneyVisible(decoded))
        assertNull(decoded.totalPaise)
        assertTrue(quotationSummaryRows(decoded).isEmpty())
        assertEquals("2", quotationLineMeta(decoded.lines.single()))
    }
}
