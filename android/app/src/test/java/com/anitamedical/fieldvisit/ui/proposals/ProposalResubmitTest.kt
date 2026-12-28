package com.anitamedical.fieldvisit.ui.proposals

import com.anitamedical.fieldvisit.data.ProposalLocation
import com.anitamedical.fieldvisit.data.ProposalOut
import com.anitamedical.fieldvisit.ui.centre.CentreForm
import com.anitamedical.fieldvisit.ui.components.Tone
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProposalResubmitTest {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    private val createReturnedPayload = """
        {
          "id": "req-create-1",
          "centre_id": null,
          "kind": "create",
          "status": "returned",
          "proposed_values": {
            "centre": {
              "centre_name": "Sunrise Diagnostics",
              "centre_code": "CC-1",
              "owner_name": "Owner One",
              "contact_name": "Contact One",
              "phones": ["000-000"],
              "services": ["CT scan", "X-ray"],
              "working_hours": "9 to 5",
              "gstin": "GSTIN-TEST",
              "pan_masked": null,
              "pan_present": false
            },
            "address": {
              "line1": "12 MG Road",
              "line2": "Floor 2",
              "locality": "Shivajinagar",
              "district": "Pune",
              "state": "Maharashtra",
              "pin": "411001",
              "post_office": "Pune City",
              "post_office_name": "Pune City PO"
            },
            "location": {"latitude": 18.52, "longitude": 73.82},
            "duplicate_candidate_id": "dup-1"
          },
          "reason": "New centre visit",
          "requester_user_id": "user-1",
          "requester_name": "Field Visitor",
          "requester_phone": "test-phone",
          "submission_id": "sub-1",
          "decision_comment": "Fix the PIN.",
          "created_at": "2026-12-26T05:58:11.826102Z",
          "decided_at": "2026-12-26T05:59:24.169605Z",
          "duplicate_candidate_id": "dup-1",
          "evidence_count": 1
        }
    """.trimIndent()

    private val updateReturnedPayload = """
        {
          "id": "req-update-1",
          "centre_id": "centre-1",
          "kind": "update",
          "status": "returned",
          "previous_values": {
            "centre": {
              "centre_name": "Old Name",
              "centre_code": "OLD-1",
              "owner_name": "Old Owner",
              "contact_name": "Old Contact",
              "phones": ["111"],
              "services": ["X-ray"],
              "working_hours": "9-18"
            },
            "address": {"line1": "Old Line", "district": "Old District"},
            "centre_version": 3
          },
          "proposed_values": {
            "changes": {
              "centre_name": "New Name",
              "centre_code": "NEW-1",
              "owner_name": "New Owner",
              "contact_name": "New Contact",
              "phones": ["111", "222"],
              "services": ["CT scan", "X-ray"],
              "working_hours": "8-20",
              "gstin": "GSTIN-NEW"
            },
            "address": {
              "line1": "New Line",
              "line2": "Floor 1",
              "locality": "New Loc",
              "district": "New Dist",
              "state": "New State",
              "pin": "400001",
              "post_office": "New PO",
              "post_office_name": "New PO Name"
            }
          },
          "reason": "Centre requested changes.",
          "requester_user_id": "user-1",
          "requester_name": "Field Visitor",
          "requester_phone": "test-phone",
          "decision_comment": "Fix working hours.",
          "created_at": "2026-12-03T01:46:35Z",
          "decided_at": "2026-12-03T02:57:59Z",
          "evidence_count": 0
        }
    """.trimIndent()

    private val updatePartialPayload = """
        {
          "id": "req-update-2",
          "centre_id": "centre-1",
          "kind": "update",
          "status": "returned",
          "proposed_values": {
            "changes": {"working_hours": "8:00-20:00"}
          },
          "reason": null,
          "requester_user_id": "user-1",
          "decision_comment": "Wrong hours.",
          "created_at": "2026-12-03T01:46:35Z"
        }
    """.trimIndent()

    @Test
    fun createResubmitWithoutEditsKeepsEveryOriginalValue() {
        val proposal = json.decodeFromString<ProposalOut>(createReturnedPayload)
        val original = proposal.proposedValues!!

        val form = CentreForm.fromProposal(proposal)
        val request = form.toProposal(
            submissionId = proposal.submissionId!!,
            requestedByPhone = "test-phone",
            location = original.location,
            supersedesRequestId = proposal.id,
            reason = proposal.reason,
            duplicateCandidateId = proposal.duplicateCandidateId
                ?: original.duplicateCandidateId,
        )

        assertEquals("sub-1", request.submissionId)
        assertEquals("req-create-1", request.supersedesRequestId)
        assertEquals("New centre visit", request.reason)
        assertEquals("dup-1", request.duplicateCandidateId)
        assertEquals(ProposalLocation(18.52, 73.82), request.location)

        val centre = original.centre!!
        assertEquals(centre.centreName, request.centre.centreName)
        assertEquals(centre.centreCode, request.centre.centreCode)
        assertEquals(centre.ownerName, request.centre.ownerName)
        assertEquals(centre.contactName, request.centre.contactName)
        assertEquals(centre.phones, request.centre.phones)
        assertEquals(centre.services, request.centre.services)
        assertEquals(centre.workingHours, request.centre.workingHours)
        assertEquals(centre.gstin, request.centre.gstin)

        val address = original.address!!
        assertEquals(address.line1, request.address.line1)
        assertEquals(address.line2, request.address.line2)
        assertEquals(address.locality, request.address.locality)
        assertEquals(address.district, request.address.district)
        assertEquals(address.state, request.address.state)
        assertEquals(address.pin, request.address.pin)
        assertEquals(address.postOffice, request.address.postOffice)
        assertEquals(address.postOfficeName, request.address.postOfficeName)

        val encoded = json.parseToJsonElement(json.encodeToString(request)).jsonObject
        assertEquals("sub-1", encoded["submission_id"]?.toString()?.trim('"'))
        assertEquals(
            "req-create-1",
            encoded["supersedes_request_id"]?.toString()?.trim('"'),
        )
        assertEquals("New centre visit", encoded["reason"]?.toString()?.trim('"'))
        assertEquals("dup-1", encoded["duplicate_candidate_id"]?.toString()?.trim('"'))
    }

    @Test
    fun updateResubmitWithoutEditsReproducesOriginalChangesAndAddress() {
        val proposal = json.decodeFromString<ProposalOut>(updateReturnedPayload)
        val original = proposal.proposedValues!!

        val form = UpdateResubmitForm.from(proposal)
        val request = form.toRequest(
            requestedByPhone = "test-phone",
            supersedesRequestId = proposal.id,
        )

        assertEquals("test-phone", request.requestedByPhone)
        assertEquals("req-update-1", request.supersedesRequestId)
        assertEquals("Centre requested changes.", request.reason)

        val encoded = json.parseToJsonElement(json.encodeToString(request)).jsonObject
        val expectedChanges = json.parseToJsonElement(
            """
            {
              "centre_name": "New Name",
              "centre_code": "NEW-1",
              "owner_name": "New Owner",
              "contact_name": "New Contact",
              "phones": ["111", "222"],
              "services": ["CT scan", "X-ray"],
              "working_hours": "8-20",
              "gstin": "GSTIN-NEW"
            }
            """.trimIndent(),
        ).jsonObject
        val expectedAddress = json.parseToJsonElement(
            """
            {
              "line1": "New Line",
              "line2": "Floor 1",
              "locality": "New Loc",
              "district": "New Dist",
              "state": "New State",
              "pin": "400001",
              "post_office": "New PO",
              "post_office_name": "New PO Name"
            }
            """.trimIndent(),
        ).jsonObject
        assertEquals(expectedChanges, encoded["changes"]?.jsonObject)
        assertEquals(expectedAddress, encoded["address"]?.jsonObject)
        assertEquals("Centre requested changes.", encoded["reason"]?.toString()?.trim('"'))

        // Editing one field changes only that value; the rest stays identical.
        val edited = form.copy(workingHours = "9-21").toRequest(
            requestedByPhone = "test-300",
            supersedesRequestId = proposal.id,
        )
        val editedJson = json.parseToJsonElement(json.encodeToString(edited)).jsonObject
        val editedChanges = editedJson["changes"]?.jsonObject!!
        assertEquals("\"9-21\"", editedChanges["working_hours"].toString())
        assertEquals(expectedChanges["centre_name"], editedChanges["centre_name"])
        assertEquals(expectedChanges["phones"], editedChanges["phones"])
        assertEquals(expectedChanges - "working_hours", editedChanges - "working_hours")
        assertEquals(expectedAddress, editedJson["address"]?.jsonObject)
    }

    @Test
    fun updateResubmitSendsOnlyFieldsTheOriginalRequestCarried() {
        val proposal = json.decodeFromString<ProposalOut>(updatePartialPayload)

        val request = UpdateResubmitForm.from(proposal).toRequest(
            requestedByPhone = "test-phone",
            supersedesRequestId = proposal.id,
        )
        val encoded = json.parseToJsonElement(json.encodeToString(request)).jsonObject

        assertEquals(
            json.parseToJsonElement("""{"working_hours":"8:00-20:00"}""").jsonObject,
            encoded["changes"]?.jsonObject,
        )
        assertNull(encoded["address"])
        assertNull(encoded["reason"])
        assertEquals("req-update-2", request.supersedesRequestId)
    }

    @Test
    fun legacyPostOfficeNameOnlyResubmitWritesPostOffice() {
        val proposal = json.decodeFromString<ProposalOut>(
            """
            {
              "id": "req-update-legacy",
              "centre_id": "centre-1",
              "kind": "update",
              "status": "returned",
              "proposed_values": {
                "changes": {"working_hours": "8-20"},
                "address": {"post_office_name": "Legacy Only PO"}
              },
              "requester_user_id": "user-1",
              "created_at": "2026-12-03T01:46:35Z"
            }
            """.trimIndent(),
        )
        val form = UpdateResubmitForm.from(proposal)
        assertEquals("Legacy Only PO", form.postOffice)
        val encoded = json.parseToJsonElement(
            json.encodeToString(
                form.toRequest("test-phone", proposal.id),
            ),
        ).jsonObject
        val address = encoded["address"]?.jsonObject!!
        assertEquals("\"Legacy Only PO\"", address["post_office"].toString())
        assertEquals("\"Legacy Only PO\"", address["post_office_name"].toString())
    }

    @Test
    fun onlyUnreplacedReturnedRequestsOfferEditAndResubmit() {
        val returned = json.decodeFromString<ProposalOut>(createReturnedPayload)
        assertEquals("Needs changes", proposalCardStatusLabel(returned))
        assertEquals(Tone.Warning, proposalCardTone(returned))
        assertTrue(canEditAndResubmit(returned))

        val replaced = returned.copy(supersededByRequestId = "req-new-1")
        assertEquals("Resubmitted", proposalCardStatusLabel(replaced))
        assertEquals(Tone.Info, proposalCardTone(replaced))
        assertFalse(canEditAndResubmit(replaced))

        val pending = returned.copy(status = "pending")
        assertEquals("Pending", proposalCardStatusLabel(pending))
        assertFalse(canEditAndResubmit(pending))

        val approved = returned.copy(status = "approved", supersededByRequestId = null)
        assertEquals("Approved", proposalCardStatusLabel(approved))
        assertFalse(canEditAndResubmit(approved))
    }

    @Test
    fun updateResubmitFormValidatesGstinAndPinSpecifically() {
        val errors = UpdateResubmitForm(
            gstin = "27" + "AAPFU" + "0939F" + "1Z0",
            pin = "41A01",
        ).validationErrors()
        assertTrue(errors["gstin"]!!.contains("check digit (15th character) is invalid"))
        assertEquals("PIN code must contain only digits (0-9).", errors["pin"])
        assertTrue(UpdateResubmitForm(workingHours = "9-5").validationErrors().isEmpty())
    }
}
