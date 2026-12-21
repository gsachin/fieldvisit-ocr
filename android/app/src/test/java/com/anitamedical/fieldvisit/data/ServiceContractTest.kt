package com.anitamedical.fieldvisit.data

import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ServiceContractTest {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    @Test
    fun decodesATicketWithHistory() {
        val payload = """
            {
              "id": "ticket-1",
              "code": "TKT-2026-ABCD1234",
              "centre_id": "centre-1",
              "centre_name": "Shree Diagnostics",
              "equipment_id": "equipment-1",
              "equipment_label": "AMS-778812",
              "visitor_user_id": "user-1",
              "visitor_name": "Rahul Sharma",
              "service_type_id": "type-1",
              "service_type_code": "amc",
              "service_type_label": "AMC",
              "status": "pending_approval",
              "approval_state": "pending",
              "billing_mode": "warranty",
              "summary": "Annual maintenance visit",
              "created_at": "2026-11-01T09:00:00Z",
              "events": [
                {
                  "id": "event-1",
                  "event_type": "ticket.created",
                  "from_status": null,
                  "to_status": "pending_approval",
                  "comment": null,
                  "created_at": "2026-11-01T09:00:00Z"
                }
              ]
            }
        """.trimIndent()

        val ticket = json.decodeFromString<TicketOut>(payload)

        assertEquals("TKT-2026-ABCD1234", ticket.code)
        assertEquals("Shree Diagnostics", ticket.centreName)
        assertEquals("AMS-778812", ticket.equipmentLabel)
        assertEquals("pending_approval", ticket.status)
        assertEquals("warranty", ticket.billingMode)
        assertEquals(1, ticket.events.size)
        assertEquals("ticket.created", ticket.events[0].eventType)
    }

    @Test
    fun encodesTheEquipmentRegistration() {
        val encoded = json.encodeToString(
            EquipmentCreate(
                centreId = "centre-1",
                make = "Anita",
                modelText = "Anita CT 64",
                serialNumber = "AMS-778812",
            ),
        )

        assertTrue(encoded.contains("\"centre_id\":\"centre-1\""))
        assertTrue(encoded.contains("\"model_text\":\"Anita CT 64\""))
        assertTrue(encoded.contains("\"serial_number\":\"AMS-778812\""))
    }

    @Test
    fun decodesServiceTypesAndModels() {
        val serviceType = json.decodeFromString<ServiceTypeOut>(
            """{"id":"type-1","code":"amc","label":"AMC","requires_approval":true,"checklist":[]}""",
        )
        val model = json.decodeFromString<EquipmentModelOut>(
            """{"id":"model-1","product_code":"ANITA-CT-64","name":"Anita CT 64","brand":"Anita","active":true,"website_published":true}""",
        )

        assertTrue(serviceType.requiresApproval)
        assertEquals("amc", serviceType.code)
        assertEquals("ANITA-CT-64", model.productCode)
        assertTrue(model.websitePublished)
    }

    @Test
    fun decodesCompletionAndFeedbackState() {
        val ticket = json.decodeFromString<TicketOut>(
            """
            {
              "id": "ticket-1",
              "code": "TKT-2026-ABCD1234",
              "status": "completed",
              "verification_status": "verified",
              "completion_notes": "Replaced the filter.",
              "feedback_rating": 5,
              "feedback_text": "Quick service."
            }
            """.trimIndent(),
        )

        assertEquals("verified", ticket.verificationStatus)
        assertEquals("Replaced the filter.", ticket.completionNotes)
        assertEquals(5, ticket.feedbackRating)
        assertEquals("Quick service.", ticket.feedbackText)
    }

    @Test
    fun decodesVerificationAndMaterialResponses() {
        val issued = json.decodeFromString<VerificationIssueResponse>(
            """{"ticket_id":"ticket-1","code":"123456","expires_at":"2026-11-01T10:00:00Z","max_attempts":5,"delivery":"show_to_owner"}""",
        )
        val customerIssued = json.decodeFromString<VerificationIssueResponse>(
            """{"ticket_id":"ticket-1","code":null,"expires_at":"2026-11-01T10:00:00Z","max_attempts":5,"delivery":"customer_sms","delivery_status":"queued","masked_recipient":"••• ••• 210"}""",
        )
        val status = json.decodeFromString<VerificationStatusOut>(
            """{"ticket_id":"ticket-1","status":"pending","attempts":0,"max_attempts":5,"expires_at":"2026-11-01T10:00:00Z","verified_at":null,"delivery_channel":"sms","delivery_status":"sent","masked_recipient":"••• ••• 210","delivered_at":null}""",
        )
        val material = json.decodeFromString<MaterialTxnOut>(
            """{"id":"txn-1","material_id":"material-1","material_code":"FILTER-CT-01","material_name":"CT filter","transaction_type":"used","quantity":2.0,"unit":"pcs","status":"approved","decision_comment":"Checked against the slip.","material_chargeable":true,"ticket_billing_mode":"customer_billable","release_required":true,"supplier_name":"MedSupply","grn_reference":"GRN-001","invoice_reference":"INV-1","invoice_date":"2026-12-01","grn_line_no":"1","received_cost_price_minor":50000,"transfer_group_id":null,"transfer_line_id":null,"override_required":true,"no_approver_available":true,"submitted_by_name":"Field User","created_at":"2026-11-01T09:00:00Z"}""",
        )

        assertEquals("123456", issued.code)
        assertEquals("show_to_owner", issued.delivery)
        assertEquals(null, customerIssued.code)
        assertEquals("customer_sms", customerIssued.delivery)
        assertEquals("queued", customerIssued.deliveryStatus)
        assertEquals("••• ••• 210", customerIssued.maskedRecipient)
        assertEquals("sms", status.deliveryChannel)
        assertEquals("sent", status.deliveryStatus)
        assertEquals("••• ••• 210", status.maskedRecipient)
        assertEquals("FILTER-CT-01", material.materialCode)
        assertEquals(2.0, material.quantity, 0.001)
        assertEquals("approved", material.status)
        assertEquals("Checked against the slip.", material.decisionComment)
        assertTrue(material.materialChargeable)
        assertTrue(material.releaseRequired)
        assertEquals("customer_billable", material.ticketBillingMode)
        assertEquals("MedSupply", material.supplierName)
        assertEquals("GRN-001", material.grnReference)
        assertEquals("2026-12-01", material.invoiceDate)
        assertEquals(50000, material.receivedCostPriceMinor)
        assertTrue(material.overrideRequired)
        assertTrue(material.noApproverAvailable)
    }

    @Test
    fun decodesCommercialResponses() {
        val quote = json.decodeFromString<QuotationOut>(
            """{"id":"q-1","number":"QTN-2026-0001","ticket_id":"ticket-1","centre_id":"centre-1","crm_id":"CTR-1","engineer_id":"user-1","status":"issued","currency":"INR","subtotal_paise":25000,"discount_paise":1000,"taxable_paise":24000,"cgst_paise":2160,"sgst_paise":2160,"igst_paise":0,"tax_paise":4320,"total_paise":28320,"customer_gstin":"MASKED-GSTIN","place_of_supply_state_code":"27","terms":null,"valid_until":"2027-01-31","version":1,"issued_at":"2026-12-06T10:00:00Z","created_at":"2026-12-06T09:00:00Z","updated_at":"2026-12-06T09:00:00Z","lines":[{"id":"line-1","line_no":1,"kind":"part","material_id":"mat-1","description":"CT filter","hsn_sac":"8481","quantity":2.0,"unit":"pcs","rate_paise":10000,"discount_paise":1000,"gst_rate_bp":1800,"line_total_paise":19000,"tax_paise":3420}]}""",
        )
        val po = json.decodeFromString<PurchaseOrderOut>(
            """{"id":"po-1","quotation_id":"q-1","po_number":"PO-1","po_date":"2026-12-01","value_paise":28320,"quotation_total_paise":28320,"mismatch_paise":0,"billing_address":null,"delivery_address":null,"pan_masked":"ABC•••4F","gstin":"MASKED-GSTIN","contact":null,"terms":null,"document_attachment_id":null,"status":"approved","approved_by":"user-2","approved_at":"2026-12-06T10:00:00Z","exception_reason":null,"created_at":"2026-12-06T09:00:00Z","updated_at":"2026-12-06T09:00:00Z","lines":[]}""",
        )

        assertEquals("QTN-2026-0001", quote.number)
        assertEquals(28320L, quote.totalPaise)
        assertEquals(2160L, quote.cgstPaise)
        assertEquals(1, quote.lines.size)
        assertEquals("8481", quote.lines[0].hsnSac)
        assertEquals(28320L, po.valuePaise)
        assertEquals(0L, po.mismatchPaise)
        assertEquals("ABC•••4F", po.panMasked)
    }

    @Test
    fun decodesMaterialImageFlagsWithSafeDefaults() {
        val withImage = json.decodeFromString<MaterialOut>(
            """{"id":"m-1","code":"P-1","name":"Filter","unit":"pcs","has_image":true}""",
        )
        val legacy = json.decodeFromString<MaterialOut>(
            """{"id":"m-2","code":"P-2","name":"Legacy","unit":"pcs","future_field":1}""",
        )
        val lookup = json.decodeFromString<MaterialWithAvailability>(
            """{"id":"m-1","code":"P-1","name":"Filter","unit":"pcs","has_image":true,"availability":[]}""",
        )
        val priced = json.decodeFromString<MaterialOut>(
            """{"id":"m-3","code":"P-3","name":"Priced","unit":"pcs","chargeable":true,"unit_price_minor":123456,"cost_price_minor":80000,"stock_value_minor":240000,"price_visible":true,"cost_visible":true}""",
        )
        val exception = json.decodeFromString<AvailabilityOut>(
            """{"material_id":"m-1","material_code":"P-1","material_name":"Filter","unit":"pcs","location_code":"STORE","location_name":"Store","on_hand":-2.0,"available":0.0,"negative_exception":true,"incoming_in_transit":3.0,"minimum_level":5.0,"minimum_source":"material","reorder_quantity":5.0,"incoming_pending":1.0}""",
        )
        val legacyAvailability = json.decodeFromString<AvailabilityOut>(
            """{"material_id":"m-1","material_code":"P-1","material_name":"Filter","unit":"pcs","location_code":"STORE","location_name":"Store"}""",
        )

        assertTrue(withImage.hasImage)
        assertFalse(legacy.hasImage)
        assertTrue(lookup.hasImage)
        assertTrue(priced.chargeable)
        assertEquals(123456, priced.unitPriceMinor)
        assertEquals(80000, priced.costPriceMinor)
        assertEquals(240000, priced.stockValueMinor)
        assertTrue(exception.negativeException)
        assertEquals(3.0, exception.incomingInTransit, 0.001)
        assertEquals(5.0, exception.minimumLevel!!, 0.001)
        assertEquals("material", exception.minimumSource)
        assertEquals(5.0, exception.reorderQuantity, 0.001)
        assertEquals(1.0, exception.incomingPending, 0.001)
        assertFalse(legacyAvailability.negativeException)
        assertEquals(0.0, legacyAvailability.outgoingInTransit, 0.001)
        assertEquals("none", legacyAvailability.minimumSource)
        assertEquals(0.0, legacyAvailability.reorderQuantity, 0.001)
        assertEquals(0.0, legacyAvailability.incomingPending, 0.001)
    }
}
