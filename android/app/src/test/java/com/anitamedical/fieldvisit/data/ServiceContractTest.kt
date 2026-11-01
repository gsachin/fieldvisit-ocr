package com.anitamedical.fieldvisit.data

import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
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
}
