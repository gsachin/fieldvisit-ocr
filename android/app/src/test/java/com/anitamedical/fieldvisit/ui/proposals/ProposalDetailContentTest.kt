package com.anitamedical.fieldvisit.ui.proposals

import com.anitamedical.fieldvisit.data.ProposalOut
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ProposalDetailContentTest {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
    }

    private val createReturnedPayload = """
        {
          "id": "req-1",
          "centre_id": null,
          "kind": "create",
          "status": "returned",
          "previous_values": null,
          "proposed_values": {
            "centre": {
              "centre_name": "Sunrise Diagnostics",
              "centre_code": "CC-1",
              "owner_name": "Owner One",
              "contact_name": "Contact One",
              "phones": ["test-phone"],
              "services": ["CT scan", "X-ray"],
              "working_hours": "9 to 5",
              "gstin": "GSTIN-TEST",
              "pan_masked": "PAN-MASKED-TEST",
              "pan_present": true,
              "latitude": 18.5,
              "longitude": 73.8
            },
            "address": {
              "line1": "12 MG Road",
              "line2": "Floor 2",
              "locality": "Shivajinagar",
              "district": "Pune",
              "state": "Maharashtra",
              "pin": "411001",
              "post_office": "Pune City",
              "post_office_name": "Pune City PO",
              "latitude": 18.51,
              "longitude": 73.81
            },
            "location": {"latitude": 18.52, "longitude": 73.82}
          },
          "reason": "New centre visit",
          "requester_user_id": "user-1",
          "requester_name": "Field Visitor",
          "requester_phone": "test-phone",
          "submission_id": "sub-1",
          "reviewer_user_id": "user-2",
          "reviewer_name": "Reviewer One",
          "decision_comment": "PIN does not match district",
          "created_at": "2026-12-26T05:58:11.826102Z",
          "decided_at": "2026-12-26T05:59:24.169605Z",
          "duplicate_candidate_id": "dup-1",
          "duplicate_of_centre_id": "centre-9",
          "readiness": {
            "ready": true,
            "blockers": [],
            "checks": [
              {
                "key": "mandatory_fields",
                "label": "Mandatory fields",
                "status": "ok",
                "detail": "All mandatory fields are present."
              },
              {
                "key": "duplicates",
                "label": "Possible duplicates",
                "status": "warning",
                "detail": "One existing centre matches."
              }
            ],
            "duplicates": [
              {
                "centre_id": "centre-9",
                "centre_name": "Sunrise Diagnostics",
                "centre_code": "CC-9",
                "score": 0.91,
                "reasons": ["same pin", "same phone"]
              }
            ],
            "duplicate_candidate_id": "dup-1",
            "current_centre_version": null,
            "expected_centre_version": null
          },
          "age_hours": 41.89,
          "evidence_count": 1,
          "submission_summary": {
            "id": "sub-1",
            "message_id": "msg-1",
            "kind": "centre",
            "status": "proposed",
            "received_at": "2026-12-26T05:56:42.302314Z",
            "attachment_count": 1
          },
          "supersedes_request_id": "req-old",
          "superseded_by_request_id": "req-new",
          "queue_position": 2,
          "queue_total": 5,
          "next_pending_request_id": "req-next"
        }
    """.trimIndent()

    private val updateApprovedPayload = """
        {
          "id": "req-2",
          "centre_id": "centre-1",
          "kind": "update",
          "status": "approved",
          "previous_values": {
            "centre": {
              "centre_name": "Old Name",
              "centre_code": "OLD-1",
              "owner_name": "Old Owner",
              "contact_name": "Old Contact",
              "phones": ["111"],
              "services": ["X-ray"],
              "working_hours": "9-18",
              "gstin": "GSTIN-OLD",
              "pan_masked": "PAN-OLD",
              "pan_present": true,
              "latitude": 1.0,
              "longitude": 2.0
            },
            "address": {
              "line1": "Old Line",
              "line2": "Old Floor",
              "locality": "Old Locality",
              "district": "Old District",
              "state": "Old State",
              "pin": "400001",
              "post_office": "Old PO",
              "post_office_name": "Old PO Name",
              "latitude": 1.1,
              "longitude": 2.1
            },
            "centre_version": 3
          },
          "proposed_values": {
            "changes": {
              "centre_name": "New Name",
              "centre_code": "NEW-1",
              "owner_name": "New Owner",
              "contact_name": "New Contact",
              "phones": ["222"],
              "services": ["CT scan"],
              "working_hours": "8-20",
              "gstin": "GSTIN-NEW",
              "pan_masked": "PAN-NEW",
              "pan_present": true,
              "latitude": 3.0,
              "longitude": 4.0
            },
            "address": {"line1": "New Line", "district": "New District"}
          },
          "reason": "Centre requested extended working hours.",
          "requester_user_id": "user-1",
          "requester_name": "Field Visitor",
          "requester_phone": "test-phone",
          "submission_id": null,
          "reviewer_user_id": "user-2",
          "reviewer_name": "Reviewer Two",
          "decision_comment": null,
          "created_at": "2026-12-03T01:46:35Z",
          "decided_at": "2026-12-03T02:57:59Z",
          "duplicate_candidate_id": null,
          "duplicate_of_centre_id": null,
          "readiness": null,
          "age_hours": 1.5,
          "evidence_count": 0,
          "submission_summary": null,
          "supersedes_request_id": null,
          "superseded_by_request_id": null,
          "queue_position": null,
          "queue_total": null,
          "next_pending_request_id": null
        }
    """.trimIndent()

    private fun List<ProposalDetailSection>.fields(title: String): Map<String, String> =
        first { it.title == title }.fields.associate { it.label to it.value }

    @Test
    fun decodesEveryFieldOfACreateRequestDetail() {
        val proposal = json.decodeFromString<ProposalOut>(createReturnedPayload)

        assertEquals("req-1", proposal.id)
        assertEquals("create", proposal.kind)
        assertEquals("returned", proposal.status)
        assertEquals("PIN does not match district", proposal.decisionComment)
        assertEquals("Reviewer One", proposal.reviewerName)
        assertEquals("user-2", proposal.reviewerUserId)
        assertEquals("user-1", proposal.requesterUserId)
        assertEquals("sub-1", proposal.submissionId)
        assertEquals("Sunrise Diagnostics", proposal.centreName())
        assertEquals("GSTIN-TEST", proposal.proposedValues?.centre?.gstin)
        assertEquals("PAN-MASKED-TEST", proposal.proposedValues?.centre?.panMasked)
        assertTrue(proposal.proposedValues?.centre?.panPresent == true)
        assertEquals("Pune City PO", proposal.proposedValues?.address?.postOfficeName)
        assertEquals(18.52, proposal.proposedValues?.location?.latitude ?: 0.0, 0.0001)
        assertEquals(73.82, proposal.proposedValues?.location?.longitude ?: 0.0, 0.0001)
        assertEquals(41.89, proposal.ageHours ?: 0.0, 0.0001)
        assertEquals(1, proposal.evidenceCount)
        assertEquals("msg-1", proposal.submissionSummary?.messageId)
        assertEquals(1, proposal.submissionSummary?.attachmentCount)
        assertEquals("req-old", proposal.supersedesRequestId)
        assertEquals("req-new", proposal.supersededByRequestId)
        assertEquals("dup-1", proposal.duplicateCandidateId)
        assertEquals("centre-9", proposal.duplicateOfCentreId)
        assertEquals(2, proposal.queuePosition)
        assertEquals(5, proposal.queueTotal)
        assertEquals("req-next", proposal.nextPendingRequestId)
        assertEquals(2, proposal.readiness?.checks?.size)
        assertEquals("same pin", proposal.readiness?.duplicates?.first()?.reasons?.first())
    }

    @Test
    fun createRequestDetailShowsEveryReturnedFieldReadOnly() {
        val proposal = json.decodeFromString<ProposalOut>(createReturnedPayload)
        val sections = proposalDetailSections(proposal)

        assertEquals(
            listOf(
                "Centre",
                "Address",
                "Location",
                "Readiness",
                "Submission summary",
                "Request details",
            ),
            sections.map { it.title },
        )

        val centre = sections.fields("Centre")
        assertEquals("Sunrise Diagnostics", centre["Centre name"])
        assertEquals("CC-1", centre["Centre code"])
        assertEquals("Owner One", centre["Owner"])
        assertEquals("Contact One", centre["Contact"])
        assertEquals("test-phone", centre["Phones"])
        assertEquals("CT scan, X-ray", centre["Services"])
        assertEquals("9 to 5", centre["Working hours"])
        assertEquals("GSTIN-TEST", centre["GSTIN"])
        assertEquals("PAN-MASKED-TEST", centre["PAN masked"])
        assertEquals("Yes", centre["PAN present"])
        assertEquals("18.5", centre["Latitude"])
        assertEquals("73.8", centre["Longitude"])

        val address = sections.fields("Address")
        assertEquals("12 MG Road", address["Line 1"])
        assertEquals("Floor 2", address["Line 2"])
        assertEquals("Shivajinagar", address["Locality"])
        assertEquals("Pune", address["District"])
        assertEquals("Maharashtra", address["State"])
        assertEquals("411001", address["PIN"])
        assertEquals("Pune City", address["Post Office"])
        assertFalse(address.containsKey("Post office name"))
        assertEquals("18.51", address["Latitude"])
        assertEquals("73.81", address["Longitude"])

        val location = sections.fields("Location")
        assertEquals("18.52", location["Latitude"])
        assertEquals("73.82", location["Longitude"])

        val readiness = sections.fields("Readiness")
        assertEquals("Yes", readiness["Ready"])
        assertEquals("—", readiness["Blockers"])
        assertEquals("dup-1", readiness["Duplicate candidate ID"])
        assertEquals("—", readiness["Current centre version"])
        assertEquals("—", readiness["Expected centre version"])
        assertEquals(
            "ok (mandatory_fields) — All mandatory fields are present.",
            readiness["Check 1: Mandatory fields"],
        )
        assertEquals(
            "warning (duplicates) — One existing centre matches.",
            readiness["Check 2: Possible duplicates"],
        )
        assertEquals(
            "Sunrise Diagnostics · centre-9 · CC-9 · score 0.91 · same pin, same phone",
            readiness["Duplicate 1"],
        )

        val submission = sections.fields("Submission summary")
        assertEquals("sub-1", submission["Submission ID"])
        assertEquals("msg-1", submission["Message ID"])
        assertEquals("centre", submission["Kind"])
        assertEquals("proposed", submission["Status"])
        assertTrue(submission["Received"]?.isNotBlank() == true)
        assertEquals("1", submission["Attachment count"])

        val details = sections.fields("Request details")
        assertEquals("req-1", details["Request ID"])
        assertEquals("—", details["Centre ID"])
        assertEquals("New centre (create)", details["Request type"])
        assertEquals("Returned", details["Status"])
        assertEquals("New centre visit", details["Reason"])
        assertEquals("user-1", details["Requester user ID"])
        assertEquals("Field Visitor", details["Requested by"])
        assertEquals("test-phone", details["Requester phone"])
        assertEquals("sub-1", details["Submission ID"])
        assertEquals("user-2", details["Reviewer user ID"])
        assertEquals("Reviewer One", details["Reviewer"])
        assertEquals("PIN does not match district", details["Reviewer comment"])
        assertTrue(details["Created"]?.isNotBlank() == true)
        assertTrue(details["Decided"]?.isNotBlank() == true)
        assertEquals("dup-1", details["Duplicate candidate ID"])
        assertEquals("centre-9", details["Duplicate of centre ID"])
        assertEquals("41.89", details["Age (hours)"])
        assertEquals("1", details["Evidence count"])
        assertEquals("req-old", details["Supersedes request ID"])
        assertEquals("req-new", details["Superseded by request ID"])
        assertEquals("2", details["Queue position"])
        assertEquals("5", details["Queue total"])
        assertEquals("req-next", details["Next pending request ID"])
        assertEquals("—", details["Previous centre version"])
    }

    @Test
    fun addressWithoutPostOfficeFallsBackToLegacyPostOfficeName() {
        val proposal = json.decodeFromString<ProposalOut>(
            """
            {
              "id": "req-legacy-1",
              "kind": "create",
              "status": "returned",
              "proposed_values": {
                "centre": {"centre_name": "Legacy Clinic"},
                "address": {
                  "line1": "1 Legacy Road",
                  "district": "Pune",
                  "pin": "411001",
                  "post_office_name": "Legacy Only PO"
                }
              }
            }
            """.trimIndent(),
        )
        val address = proposalDetailSections(proposal).fields("Address")
        assertEquals("Legacy Only PO", address["Post Office"])
        assertFalse(address.containsKey("Post office name"))
    }

    @Test
    fun updateRequestDetailShowsChangesAndPreviousValues() {
        val proposal = json.decodeFromString<ProposalOut>(updateApprovedPayload)
        val sections = proposalDetailSections(proposal)
        val titles = sections.map { it.title }

        assertTrue(titles.containsAll(listOf(
            "Address changes",
            "Requested changes",
            "Previous centre",
            "Previous address",
            "Request details",
        )))
        assertFalse(titles.contains("Centre"))
        assertFalse(titles.contains("Address"))
        assertFalse(titles.contains("Readiness"))
        assertFalse(titles.contains("Submission summary"))

        assertEquals(
            listOf("Line 1", "District"),
            sections.first { it.title == "Address changes" }.fields.map { it.label },
        )
        assertEquals("New Line", sections.fields("Address changes")["Line 1"])
        assertEquals("New District", sections.fields("Address changes")["District"])

        val changes = sections.fields("Requested changes")
        assertEquals("New Name", changes["Centre name"])
        assertEquals("NEW-1", changes["Centre code"])
        assertEquals("New Owner", changes["Owner"])
        assertEquals("New Contact", changes["Contact"])
        assertEquals("222", changes["Phones"])
        assertEquals("CT scan", changes["Services"])
        assertEquals("8-20", changes["Working hours"])
        assertEquals("GSTIN-NEW", changes["GSTIN"])
        assertEquals("PAN-NEW", changes["PAN masked"])
        assertEquals("Yes", changes["PAN present"])
        assertEquals("3.0", changes["Latitude"])
        assertEquals("4.0", changes["Longitude"])

        val previousCentre = sections.fields("Previous centre")
        assertEquals("Old Name", previousCentre["Centre name"])
        assertEquals("OLD-1", previousCentre["Centre code"])
        assertEquals("Old Owner", previousCentre["Owner"])
        assertEquals("Old Contact", previousCentre["Contact"])
        assertEquals("111", previousCentre["Phones"])
        assertEquals("X-ray", previousCentre["Services"])
        assertEquals("9-18", previousCentre["Working hours"])
        assertEquals("GSTIN-OLD", previousCentre["GSTIN"])
        assertEquals("PAN-OLD", previousCentre["PAN masked"])
        assertEquals("Yes", previousCentre["PAN present"])
        assertEquals("1.0", previousCentre["Latitude"])
        assertEquals("2.0", previousCentre["Longitude"])

        val previousAddress = sections.fields("Previous address")
        assertEquals("Old Line", previousAddress["Line 1"])
        assertEquals("Old Floor", previousAddress["Line 2"])
        assertEquals("Old Locality", previousAddress["Locality"])
        assertEquals("Old District", previousAddress["District"])
        assertEquals("Old State", previousAddress["State"])
        assertEquals("400001", previousAddress["PIN"])
        assertEquals("Old PO", previousAddress["Post Office"])
        assertFalse(previousAddress.containsKey("Post office name"))
        assertEquals("1.1", previousAddress["Latitude"])
        assertEquals("2.1", previousAddress["Longitude"])

        val details = sections.fields("Request details")
        assertEquals("req-2", details["Request ID"])
        assertEquals("centre-1", details["Centre ID"])
        assertEquals("Update (update)", details["Request type"])
        assertEquals("Approved", details["Status"])
        assertEquals("Centre requested extended working hours.", details["Reason"])
        assertEquals("Reviewer Two", details["Reviewer"])
        assertEquals("—", details["Reviewer comment"])
        assertEquals("3", details["Previous centre version"])
        assertEquals("0", details["Evidence count"])
    }
}
