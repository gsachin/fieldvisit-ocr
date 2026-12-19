package com.anitamedical.fieldvisit.data

import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiContractTest {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    @Test
    fun decodesNestedExtractResponse() {
        val payload = """
            {
              "request_id": "req-123",
              "data": {
                "company": "PHOENIX Electricals & Solar",
                "contacts": [
                  {
                    "name": "Pradeep Patil",
                    "designation": "Partner",
                    "phones": [],
                    "mobiles": ["+91 9975015316"],
                    "emails": ["pradeep.patil1414@gmail.com"],
                    "fax": [],
                    "websites": [],
                    "addresses": [],
                    "supported_services": []
                  }
                ],
                "offices": [
                  {
                    "label": "Head Office",
                    "phones": [],
                    "mobiles": [],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": ["First Floor, Above Federal Bank, Pune - 421 302"],
                    "supported_services": []
                  },
                  {
                    "label": "Pune Office",
                    "phones": [],
                    "mobiles": [],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": ["602,603, Swojan One, Kothrud, Pune - 411 029"],
                    "supported_services": []
                  }
                ],
                "phone_numbers": ["+91 9975015316"],
                "mobile_numbers": ["+91 9975015316"],
                "fax_numbers": [],
                "emails": ["pradeep.patil1414@gmail.com"],
                "addresses": [
                  "Head Office: First Floor, Above Federal Bank, Pune - 421 302",
                  "Pune Office: 602,603, Swojan One, Kothrud, Pune - 411 029"
                ],
                "websites": [],
                "supported_services": [],
                "city": null,
                "state": null,
                "country": null,
                "locality": "Bavdhan",
                "verification": ["Aadhaar Card verified"],
                "warnings": [],
                "auto_fixes": ["Removed email text that did not look like a valid address."],
                "name": "Pradeep Patil",
                "designation": "Partner",
                "phone_number": "+91 9975015316",
                "email": "pradeep.patil1414@gmail.com",
                "address": "Head Office: First Floor, Above Federal Bank, Pune - 421 302"
              },
              "meta": {
                "model": "llama3.2:3b",
                "prompt_version": "extract-v8",
                "latency_ms": 1234,
                "usage": {"prompt_tokens": 100, "completion_tokens": 50}
              }
            }
        """.trimIndent()

        val response = json.decodeFromString<ExtractResponse>(payload)

        assertEquals("PHOENIX Electricals & Solar", response.data.company)
        assertEquals("Pradeep Patil", response.data.contacts[0].name)
        assertEquals("+91 9975015316", response.data.contacts[0].mobiles[0])
        assertEquals(2, response.data.offices.size)
        assertEquals("Head Office", response.data.offices[0].label)
        assertEquals("Pune Office", response.data.offices[1].label)
        assertEquals("Bavdhan", response.data.locality)
        assertEquals(listOf("Aadhaar Card verified"), response.data.verification)
        assertEquals(1, response.data.autoFixes.size)
        assertEquals(50, response.meta.usage?.get("completion_tokens"))
    }

    @Test
    fun encodesVisitPayloadWithNestedContactsAndOffices() {
        val payload = VisitPayload(
            id = "visit-12345678",
            company = "PHOENIX Electricals & Solar",
            contacts = listOf(
                Contact(
                    name = "Pradeep Patil",
                    designation = "Partner",
                    mobiles = listOf("+91 9975015316"),
                    emails = listOf("pradeep.patil1414@gmail.com"),
                )
            ),
            offices = listOf(
                Office(label = "Head Office", addresses = listOf("First Floor, Pune - 421 302")),
                Office(label = "Pune Office", addresses = listOf("Swojan One, Pune - 411 029")),
            ),
            phoneNumbers = listOf("+91 9975015316"),
            mobileNumbers = listOf("+91 9975015316"),
            emails = listOf("pradeep.patil1414@gmail.com"),
            addresses = listOf("Head Office: First Floor, Pune - 421 302"),
            supportedServices = listOf("Flex Printing"),
            locality = "Bavdhan",
            verification = listOf("Aadhaar Card verified"),
            autoFixes = listOf("Moved a mobile number from the phone field to the mobile field."),
        )

        val encoded = json.encodeToString(payload)

        assertTrue(encoded.contains("\"contacts\""))
        assertTrue(encoded.contains("\"offices\""))
        assertTrue(encoded.contains("\"mobile_numbers\""))
        assertTrue(encoded.contains("\"fax_numbers\""))
        assertTrue(encoded.contains("\"supported_services\""))
        assertTrue(encoded.contains("\"company\""))
        assertTrue(encoded.contains("\"locality\""))
        assertTrue(encoded.contains("\"verification\""))
        assertTrue(encoded.contains("\"auto_fixes\""))
    }

    @Test
    fun usesCurrentSchemaVersion() {
        assertEquals(
            "3.1",
            ExtractRequest(ocrText = "card", requestId = "req-1").schemaVersion,
        )
    }

    @Test
    fun matchRequestAndCandidateCarryTheCentreCode() {
        val encoded = json.encodeToString(
            MatchRequest(centreName = "Shree Diagnostics", centreCode = "AMS-PUNE-001"),
        )
        assertTrue(encoded.contains("\"centre_code\":\"AMS-PUNE-001\""))

        val decoded = json.decodeFromString<MatchCandidate>(
            """
            {
              "centre_id": "c1",
              "centre_name": "Shree Diagnostics",
              "centre_code": "AMS-PUNE-001",
              "phones": [],
              "address": null,
              "score": 0.95,
              "reasons": ["exact centre code"]
            }
            """,
        )
        assertEquals("AMS-PUNE-001", decoded.centreCode)
    }

    @Test
    fun equipmentDecodesTheModelReviewState() {
        val equipment = json.decodeFromString<EquipmentOut>(
            """
            {
              "id": "e1",
              "centre_id": "c1",
              "make": "Anita",
              "model_id": null,
              "model_name": null,
              "model_code": null,
              "model_text": "ANITA UNKNOWN 500",
              "serial_number": "S1",
              "asset_ref": null,
              "status": "active",
              "install_date": null,
              "warranty_until": null,
              "nameplate_attachment_id": null,
              "model_review_state": "pending",
              "created_at": "2026-12-13T00:00:00Z"
            }
            """,
        )
        assertEquals("pending", equipment.modelReviewState)
    }
}
