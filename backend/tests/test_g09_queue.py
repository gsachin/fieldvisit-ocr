"""G09 centre queue/decision P0 regression tests (MDA-073..078, 090, 096,
097, 100).

Covers scoped tab counts + cursor paging, reject-note enforcement, requester
notification inbox delivery, readiness pre-flight, and duplicate resolution
(link / reject / acknowledged approve).
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, select

from app.db.models import (
    Address,
    AuditLog,
    Centre,
    CentreChangeRequest,
    NotificationOutbox,
    Submission,
    User,
)
from app.db.models.enums import (
    ChangeRequestKind,
    ChangeRequestStatus,
    SubmissionStatus,
)
from tests.conftest import ADMIN_PHONE, FIELD_PHONE

OTHER_PHONE = "+919700000111"


def _proposal_post(
    client,
    headers,
    submission_id: str,
    *,
    key: str,
    phone: str = FIELD_PHONE,
    supersedes_request_id: str | None = None,
    centre_name: str = "T5 Resubmitted Diagnostics",
):
    body = {
        "submission_id": submission_id,
        "requested_by_phone": phone,
        "centre": {
            "centre_name": centre_name,
            "owner_name": "Dr. A. Kulkarni",
            "contact_name": None,
            "phones": ["+919876543210"],
            "services": ["CT scan", "X-ray"],
            "working_hours": "9 AM to 8 PM",
            "centre_code": None,
        },
        "address": {
            "line1": "12 MG Road",
            "line2": None,
            "locality": "Shivajinagar",
            "district": "Pune",
            "state": "Maharashtra",
            "pin": "411001",
            "post_office": "Pune City",
            "post_office_name": "Pune City",
        },
        "location": {"latitude": 18.5204, "longitude": 73.8567},
    }
    if supersedes_request_id is not None:
        body["supersedes_request_id"] = supersedes_request_id
    return client.post(
        "/v1/centres/proposals",
        json=body,
        headers={**headers, "X-Actor-Phone": phone, "Idempotency-Key": key},
    )


def _submission_with_proposal(
    client,
    make_submission,
    extract_submission,
    make_proposal,
    *,
    phone: str = FIELD_PHONE,
    suffix: str,
    centre: dict | None = None,
    address: dict | None = None,
):
    submission = make_submission(
        phone=phone, message_id=f"g09-sub-{suffix}", key=f"g09-sub-{suffix}"
    )
    extract_submission(
        submission["id"], phone=phone, key=f"g09-extract-{suffix}"
    )
    return make_proposal(
        submission["id"],
        phone=phone,
        key=f"g09-proposal-{suffix}",
        centre=centre,
        address=address,
    )


def _decide(client, headers, request_id: str, *, key: str, **payload):
    body = {
        "decision": "approve",
        "comment": "Verified.",
        "reviewer_phone": ADMIN_PHONE,
        **payload,
    }
    return client.post(
        f"/v1/change-requests/{request_id}/decision",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": key},
    )


def _seed_admin_and_field(client, register_user, grant_role):
    register_user(phone=FIELD_PHONE, key="g09-reg-field")
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="g09-reg-admin")
    grant_role(ADMIN_PHONE, "master_data_admin")


def test_queue_counts_scope_and_cursor_paging(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
    decide_request,
):
    _seed_admin_and_field(client, register_user, grant_role)
    register_user(phone=OTHER_PHONE, name="Other Field", key="g09-reg-other")

    approved = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="approved",
        centre={
            "centre_name": "Alpha Diagnostics",
            "phones": ["+919876543210"],
            "centre_code": None,
        },
    )
    result = _decide(client, headers, approved["id"], key="g09-approve")
    assert result.status_code == 200, result.text

    returned = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="returned",
        centre={
            "centre_name": "Beta Diagnostics",
            "phones": ["+919876543210"],
            "centre_code": None,
        },
    )
    decided_return = _decide(
        client,
        headers,
        returned["id"],
        key="g09-return",
        decision="return",
        comment="Fix the district spelling.",
    )
    assert decided_return.status_code == 200, decided_return.text

    rejected = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="rejected",
        centre={
            "centre_name": "Gamma Diagnostics",
            "phones": ["+919876543210"],
            "centre_code": None,
        },
    )
    decided_reject = _decide(
        client,
        headers,
        rejected["id"],
        key="g09-reject",
        decision="reject",
        comment="Not a serviceable centre.",
    )
    assert decided_reject.status_code == 200, decided_reject.text

    pending_ids = []
    for index in range(3):
        proposal = _submission_with_proposal(
            client,
            make_submission,
            extract_submission,
            make_proposal,
            suffix=f"pending-{index}",
            centre={
                "centre_name": f"Pending Clinic {index}",
                "phones": ["+919876543210"],
                "centre_code": None,
            },
        )
        pending_ids.append(proposal["id"])

    # Another engineer's pending request must not appear in the FIELD scope.
    _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        phone=OTHER_PHONE,
        suffix="other",
        centre={
            "centre_name": "Other Engineer Clinic",
            "phones": ["+919876543210"],
            "centre_code": None,
        },
    )

    admin_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    first_page = client.get(
        "/v1/change-requests?status=pending&limit=2", headers=admin_headers
    )
    assert first_page.status_code == 200, first_page.text
    body = first_page.json()
    assert body["counts"] == {
        "pending": 4,
        "approved": 1,
        "returned": 1,
        "rejected": 1,
    }
    assert len(body["items"]) == 2
    assert body["next_cursor"]

    second_page = client.get(
        f"/v1/change-requests?status=pending&limit=2&cursor={body['next_cursor']}",
        headers=admin_headers,
    )
    assert second_page.status_code == 200, second_page.text
    body2 = second_page.json()
    assert len(body2["items"]) == 2
    assert body2["next_cursor"] is None
    seen = {item["id"] for item in body["items"]} | {
        item["id"] for item in body2["items"]
    }
    assert len(seen) == 4
    assert set(pending_ids) <= seen

    # Non-approver counts are scoped to their own requests.
    field_page = client.get(
        "/v1/change-requests?status=pending&limit=50",
        headers={**headers, "X-Actor-Phone": FIELD_PHONE},
    )
    assert field_page.status_code == 200, field_page.text
    field_body = field_page.json()
    assert field_body["counts"]["pending"] == 3
    assert field_body["counts"]["approved"] == 1
    assert field_body["counts"]["returned"] == 1
    assert field_body["counts"]["rejected"] == 1
    assert all(
        item["requester_phone"] != OTHER_PHONE for item in field_body["items"]
    )


def test_reject_note_required_and_requester_notification_inbox(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
):
    _seed_admin_and_field(client, register_user, grant_role)
    proposal = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="reject-note",
        centre={
            "centre_name": "Reject Note Clinic",
            "phones": ["+919876543210"],
            "centre_code": None,
        },
    )
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}

    for index, comment in enumerate((None, "   ")):
        blank = client.post(
            f"/v1/change-requests/{proposal['id']}/decision",
            json={
                "decision": "reject",
                "comment": comment,
                "reviewer_phone": ADMIN_PHONE,
            },
            headers={**admin, "Idempotency-Key": f"g09-blank-reject-{index}"},
        )
        assert blank.status_code == 422, blank.text
        assert blank.json()["code"] == "VALIDATION_FAILED"
        assert blank.json()["fields"][0]["field"] == "comment"

    still_pending = client.get(
        f"/v1/change-requests/{proposal['id']}", headers=admin
    )
    assert still_pending.json()["status"] == "pending"

    rejected = _decide(
        client,
        headers,
        proposal["id"],
        key="g09-reject-ok",
        decision="reject",
        comment="Already covered by an approved centre.",
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["request"]["status"] == "rejected"

    factory = client.app.state.session_factory
    with factory() as db:
        requester = db.scalar(select(User).where(User.phone == FIELD_PHONE))
        assert requester is not None
        row = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "centre_proposal_rejected"
            )
        )
        assert row is not None
        assert row.recipient_user_id == requester.id
        assert row.recipient_phone == requester.phone
        assert row.event == "centre_change_request_rejected"
        assert row.dedupe_key == f"centre_change_request:{proposal['id']}:rejected"
        assert row.payload["request_id"] == proposal["id"]
        assert row.payload["comment"] == "Already covered by an approved centre."

    inbox = client.get(
        "/v1/notifications",
        headers={**headers, "X-Actor-Phone": FIELD_PHONE},
    )
    assert inbox.status_code == 200, inbox.text
    items = inbox.json()["items"]
    match = next(
        (
            item
            for item in items
            if item.get("template_key") == "centre_proposal_rejected"
        ),
        None,
    )
    assert match is not None
    assert match["title"] == "Centre change request rejected"
    assert "Already covered by an approved centre." in match["summary"]


def test_readiness_preflight_ready_stale_duplicate_code_and_mandatory(
    client,
    headers,
    approved_centre,
    register_user,
    make_submission,
    extract_submission,
    make_proposal,
    decide_request,
):
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    centre_id = approved_centre["id"]

    # Clean new-centre proposal with a unique name/code is ready.
    unique_address = {
        "line1": "99 Hill Road",
        "line2": None,
        "locality": "College Road",
        "district": "Nashik",
        "state": "Maharashtra",
        "pin": "422001",
        "post_office": "Nashik",
        "post_office_name": "Nashik",
    }
    unique = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="ready",
        centre={
            "centre_name": "Unique Ready Diagnostics",
            "phones": ["+919700099001"],
            "centre_code": "READY-001",
        },
        address=unique_address,
    )
    detail = client.get(f"/v1/change-requests/{unique['id']}", headers=admin)
    assert detail.status_code == 200, detail.text
    readiness = detail.json()["readiness"]
    assert readiness["ready"] is True
    assert readiness["blockers"] == []
    checks = {check["key"]: check for check in readiness["checks"]}
    assert set(checks) == {
        "mandatory_fields",
        "tax_ids",
        "centre_code",
        "centre_version",
        "duplicates",
    }
    assert checks["centre_code"]["status"] == "ok"
    assert checks["mandatory_fields"]["status"] == "ok"

    # Duplicate centre code is a red blocker before approval.
    approve_first = _decide(client, headers, unique["id"], key="g09-ready-approve")
    assert approve_first.status_code == 200, approve_first.text
    duplicate_code = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="dup-code",
        centre={
            "centre_name": "Unique Ready Diagnostics",
            "phones": ["+919700099001"],
            "centre_code": "READY-001",
        },
        address=unique_address,
    )
    dup_detail = client.get(
        f"/v1/change-requests/{duplicate_code['id']}", headers=admin
    ).json()
    assert dup_detail["readiness"]["ready"] is False
    assert "CENTRE_CODE_EXISTS" in dup_detail["readiness"]["blockers"]
    dup_checks = {check["key"]: check for check in dup_detail["readiness"]["checks"]}
    assert dup_checks["centre_code"]["status"] == "blocked"
    assert dup_checks["duplicates"]["status"] == "warning"
    assert dup_detail["readiness"]["duplicates"]

    # Stale update readiness: request prepared for version 1, centre now v2.
    stale_a = client.post(
        f"/v1/centres/{centre_id}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {"centre_name": "Renamed A"},
            "reason": "Correction A.",
        },
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "g09-stale-a",
        },
    )
    stale_b = client.post(
        f"/v1/centres/{centre_id}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {"working_hours": "8 AM to 9 PM"},
            "reason": "Correction B.",
        },
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "g09-stale-b",
        },
    )
    assert stale_a.status_code == 201 and stale_b.status_code == 201
    ready_update = client.get(
        f"/v1/change-requests/{stale_a.json()['id']}", headers=admin
    ).json()["readiness"]
    assert ready_update["ready"] is True
    assert ready_update["current_centre_version"] == 1
    assert ready_update["expected_centre_version"] == 1
    approve_a = _decide(client, headers, stale_a.json()["id"], key="g09-stale-approve")
    assert approve_a.status_code == 200, approve_a.text

    stale_detail = client.get(
        f"/v1/change-requests/{stale_b.json()['id']}", headers=admin
    ).json()["readiness"]
    assert stale_detail["ready"] is False
    assert "STALE_CHANGE_REQUEST" in stale_detail["blockers"]
    stale_check = {
        check["key"]: check for check in stale_detail["checks"]
    }["centre_version"]
    assert stale_check["status"] == "blocked"
    assert "version 2" in stale_check["detail"]

    # Directly inserted proposals with missing mandatory fields / bad tax IDs.
    with client.app.state.session_factory() as db:
        requester = db.scalar(select(User).where(User.phone == FIELD_PHONE))
        assert requester is not None
        missing = CentreChangeRequest(
            kind=ChangeRequestKind.CREATE,
            proposed_values={
                "centre": {"centre_name": "Missing Pin Clinic", "phones": ["+919876543210"]},
                "address": {"line1": "1 Road", "district": "Pune"},
            },
            requester_user_id=requester.id,
            status=ChangeRequestStatus.PENDING,
        )
        bad_tax = CentreChangeRequest(
            kind=ChangeRequestKind.CREATE,
            proposed_values={
                "centre": {
                    "centre_name": "Bad Tax Clinic",
                    "phones": ["+919876543210"],
                    "gstin": "BADGSTIN",
                },
                "address": {
                    "line1": "1 Road",
                    "district": "Pune",
                    "pin": "411001",
                },
            },
            requester_user_id=requester.id,
            status=ChangeRequestStatus.PENDING,
        )
        db.add_all([missing, bad_tax])
        db.commit()
        missing_id, bad_tax_id = str(missing.id), str(bad_tax.id)
    missing_detail = client.get(
        f"/v1/change-requests/{missing_id}", headers=admin
    ).json()["readiness"]
    assert missing_detail["ready"] is False
    assert "MANDATORY_FIELDS_MISSING" in missing_detail["blockers"]
    missing_check = {
        check["key"]: check for check in missing_detail["checks"]
    }["mandatory_fields"]
    assert "address.pin" in missing_check["detail"]
    bad_tax_detail = client.get(
        f"/v1/change-requests/{bad_tax_id}", headers=admin
    ).json()["readiness"]
    assert bad_tax_detail["ready"] is False
    assert "INVALID_TAX_ID" in bad_tax_detail["blockers"]


def test_duplicate_resolution_link_reject_and_acknowledged_approve(
    client,
    headers,
    approved_centre,
    make_submission,
    extract_submission,
    make_proposal,
):
    # approved_centre registers FIELD_PHONE + the admin (master_data_admin /
    # system_admin) and creates the existing "Shree Diagnostics" centre.
    duplicate_centre_id = approved_centre["id"]
    factory = client.app.state.session_factory

    def count_centres() -> int:
        with factory() as db:
            return int(db.scalar(select(func.count()).select_from(Centre)) or 0)

    centres_before = count_centres()
    assert centres_before == 1

    # Matching proposal (same name/pin/phones) -> duplicate warning in detail.
    proposal = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="duplicate-1",
    )
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    detail = client.get(f"/v1/change-requests/{proposal['id']}", headers=admin)
    assert detail.status_code == 200, detail.text
    readiness = detail.json()["readiness"]
    assert readiness["ready"] is True  # duplicate is amber, not red
    assert readiness["duplicates"]
    assert readiness["duplicates"][0]["centre_id"] == duplicate_centre_id
    assert {
        check["key"]: check for check in readiness["checks"]
    }["duplicates"]["status"] == "warning"

    # Plain Approve without acknowledgement is blocked.
    unack = _decide(client, headers, proposal["id"], key="g09-dup-unack")
    assert unack.status_code == 409, unack.text
    assert unack.json()["code"] == "DUPLICATE_MATCH_UNACKNOWLEDGED"
    assert "link_duplicate" in unack.json()["allowed_actions"]

    # Link to the existing centre: no new centre, resolution recorded + audited.
    linked = _decide(
        client,
        headers,
        proposal["id"],
        key="g09-dup-link",
        decision="link_duplicate",
        duplicate_centre_id=duplicate_centre_id,
        comment="Existing approved centre.",
    )
    assert linked.status_code == 200, linked.text
    linked_body = linked.json()
    assert linked_body["request"]["status"] == "approved"
    assert linked_body["centre_id"] == duplicate_centre_id
    assert linked_body["duplicate_of_centre_id"] == duplicate_centre_id
    assert linked_body["request"]["duplicate_of_centre_id"] == duplicate_centre_id
    assert count_centres() == centres_before

    # Reject as duplicate requires a note, records duplicate_of_centre_id.
    reject_proposal = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="duplicate-2",
    )
    blank = _decide(
        client,
        headers,
        reject_proposal["id"],
        key="g09-dup-reject-blank",
        decision="reject_duplicate",
        comment="   ",
        duplicate_centre_id=duplicate_centre_id,
    )
    assert blank.status_code == 422, blank.text
    rejected = _decide(
        client,
        headers,
        reject_proposal["id"],
        key="g09-dup-reject",
        decision="reject_duplicate",
        duplicate_centre_id=duplicate_centre_id,
        comment="Same centre as the approved record.",
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["request"]["status"] == "rejected"
    assert (
        rejected.json()["request"]["duplicate_of_centre_id"]
        == duplicate_centre_id
    )
    assert count_centres() == centres_before

    # Explicit acknowledgement lets Approve create a new centre, audited.
    ack_proposal = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="duplicate-3",
    )
    approved = _decide(
        client,
        headers,
        ack_proposal["id"],
        key="g09-dup-ack",
        duplicate_acknowledged=True,
        comment="Confirmed this is a separate new branch.",
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["request"]["status"] == "approved"
    assert count_centres() == centres_before + 1

    with factory() as db:
        ack_audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "change_request.duplicate_acknowledged",
                AuditLog.entity_id == uuid.UUID(ack_proposal["id"]),
            )
        )
        assert ack_audit is not None
        assert ack_audit.after["duplicate_acknowledged"] is True
        link_audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "change_request.approved",
                AuditLog.entity_id == uuid.UUID(proposal["id"]),
            )
        )
        assert link_audit is not None
        assert link_audit.after["resolution"] == "duplicate_linked"
        assert link_audit.after["duplicate_of_centre_id"] == duplicate_centre_id
        rejected_audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "change_request.rejected",
                AuditLog.entity_id == uuid.UUID(reject_proposal["id"]),
            )
        )
        assert rejected_audit is not None
        assert rejected_audit.after["resolution"] == "duplicate_rejected"
        addresses = db.scalar(select(func.count()).select_from(Address))
        # Existing centre + the one new centre from the acknowledged approve;
        # link/reject-as-duplicate created no centre or address.
        assert addresses == 2


def test_queue_list_search_order_age_evidence_and_submission_summary(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
):
    """MDA-079/MDA-080/MDA-081/MDA-102/RM-010: filters, search, oldest-first,
    row facts and safe submission summary."""
    from tests.image_fixtures import image_bytes

    _seed_admin_and_field(client, register_user, grant_role)
    register_user(phone=OTHER_PHONE, name="Other Field", key="g09-reg-other")
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}

    first_submission = make_submission(
        message_id="g09-filter-1", key="g09-filter-sub-1"
    )
    extract_submission(
        first_submission["id"], key="g09-filter-ext-1"
    )
    attached = client.post(
        f"/v1/submissions/{first_submission['id']}/attachments",
        data={"kind": "centre_photo"},
        files={"file": ("photo.jpg", image_bytes("JPEG"), "image/jpeg")},
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "g09-filter-att-1",
        },
    )
    assert attached.status_code == 201, attached.text

    first = make_proposal(
        first_submission["id"],
        key="g09-filter-p1",
        centre={
            "centre_name": "Zeta Diagnostics",
            "phones": ["+919876543210"],
            "centre_code": "ZETA-01",
        },
        address={
            "line1": "1 Hill Road",
            "line2": None,
            "locality": "College Road",
            "district": "Nashik",
            "state": "Maharashtra",
            "pin": "422001",
            "post_office": "Nashik",
            "post_office_name": "Nashik",
        },
    )
    second = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="filter-2",
        centre={
            "centre_name": "Alpha Diagnostics",
            "phones": ["+919876543210"],
            "centre_code": "ALPHA-01",
        },
    )
    third = _submission_with_proposal(
        client,
        make_submission,
        extract_submission,
        make_proposal,
        phone=OTHER_PHONE,
        suffix="filter-other",
        centre={
            "centre_name": "Omega Diagnostics",
            "phones": ["+919876543210"],
            "centre_code": "OMEGA-01",
        },
    )

    default_page = client.get(
        "/v1/change-requests?status=pending&limit=50", headers=admin
    )
    assert default_page.status_code == 200, default_page.text
    default_body = default_page.json()
    assert [item["id"] for item in default_body["items"]] == [
        first["id"],
        second["id"],
        third["id"],
    ]
    first_row = default_body["items"][0]
    assert first_row["age_hours"] is not None
    assert first_row["age_hours"] >= 0
    assert first_row["evidence_count"] == 1
    summary = first_row["submission_summary"]
    assert summary["id"] == first_submission["id"]
    assert summary["message_id"] == "g09-filter-1"
    assert summary["attachment_count"] == 1
    assert "sender_phone" not in summary

    newest = client.get(
        "/v1/change-requests?status=pending&order=newest&limit=50",
        headers=admin,
    )
    assert [item["id"] for item in newest.json()["items"]] == [
        third["id"],
        second["id"],
        first["id"],
    ]
    bad_order = client.get(
        "/v1/change-requests?order=sideways", headers=admin
    )
    assert bad_order.status_code == 422, bad_order.text
    assert bad_order.json()["code"] == "VALIDATION_FAILED"

    by_name = client.get(
        "/v1/change-requests?status=pending&q=alpha", headers=admin
    )
    assert by_name.status_code == 200, by_name.text
    assert [item["id"] for item in by_name.json()["items"]] == [second["id"]]
    assert by_name.json()["counts"]["pending"] == 1

    by_code = client.get(
        "/v1/change-requests?status=pending&q=ZETA-01", headers=admin
    )
    assert [item["id"] for item in by_code.json()["items"]] == [first["id"]]

    by_district = client.get(
        "/v1/change-requests?status=pending&q=nashik", headers=admin
    )
    assert [item["id"] for item in by_district.json()["items"]] == [first["id"]]

    by_requester = client.get(
        "/v1/change-requests?status=pending&q=other%20field", headers=admin
    )
    assert [item["id"] for item in by_requester.json()["items"]] == [third["id"]]

    by_id = client.get(
        f"/v1/change-requests?status=pending&q={second['id'][:8]}",
        headers=admin,
    )
    assert [item["id"] for item in by_id.json()["items"]] == [second["id"]]

    kind_filtered = client.get(
        "/v1/change-requests?status=pending&kind=update", headers=admin
    )
    assert kind_filtered.status_code == 200
    assert kind_filtered.json()["items"] == []


def test_returned_resubmission_links_supersedes_and_superseded_by(
    client,
    headers,
    approved_centre,
    register_user,
    make_submission,
    extract_submission,
    make_proposal,
    grant_role,
):
    """MDA-103: returned request pairs with its corrected resubmission."""
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    centre_id = approved_centre["id"]

    def create_update(name: str, key: str, *, extra: dict | None = None):
        return client.post(
            f"/v1/centres/{centre_id}/change-requests",
            json={
                "requested_by_phone": FIELD_PHONE,
                "changes": {"working_hours": name},
                "reason": "Correction round.",
                **(extra or {}),
            },
            headers={
                **headers,
                "X-Actor-Phone": FIELD_PHONE,
                "Idempotency-Key": key,
            },
        )

    first = create_update("9 AM to 5 PM", "g09-loop-1")
    assert first.status_code == 201, first.text
    returned = _decide(
        client,
        headers,
        first.json()["id"],
        key="g09-loop-return-1",
        decision="return",
        comment="Please fix the working hours format.",
    )
    assert returned.status_code == 200, returned.text

    second = create_update("9 AM to 6 PM", "g09-loop-2")
    assert second.status_code == 201, second.text
    assert second.json()["supersedes_request_id"] == first.json()["id"]

    first_detail = client.get(
        f"/v1/change-requests/{first.json()['id']}", headers=admin
    )
    assert first_detail.status_code == 200
    assert first_detail.json()["superseded_by_request_id"] == second.json()["id"]
    assert (
        first_detail.json()["decision_comment"]
        == "Please fix the working hours format."
    )
    second_detail = client.get(
        f"/v1/change-requests/{second.json()['id']}", headers=admin
    )
    assert second_detail.json()["supersedes_request_id"] == first.json()["id"]

    returned_list = client.get(
        "/v1/change-requests?status=returned", headers=admin
    )
    assert returned_list.status_code == 200
    returned_row = next(
        item
        for item in returned_list.json()["items"]
        if item["id"] == first.json()["id"]
    )
    assert returned_row["superseded_by_request_id"] == second.json()["id"]

    # Explicit link to an already-approved request is rejected.
    approved_target = create_update("10 AM to 5 PM", "g09-loop-3")
    assert approved_target.status_code == 201
    approved = _decide(
        client,
        headers,
        approved_target.json()["id"],
        key="g09-loop-approve",
        decision="approve",
        comment="Approved.",
    )
    assert approved.status_code == 200
    bad_link = create_update(
        "10 AM to 6 PM",
        "g09-loop-4",
        extra={"supersedes_request_id": first.json()["id"]},
    )
    # first is still returned -> explicit link allowed; use an approved id instead.
    assert bad_link.status_code == 201
    bad_approved = create_update(
        "10 AM to 7 PM",
        "g09-loop-5",
        extra={"supersedes_request_id": approved_target.json()["id"]},
    )
    assert bad_approved.status_code == 422, bad_approved.text
    assert bad_approved.json()["fields"][0]["field"] == "supersedes_request_id"


def test_proposed_submission_reuse_accepts_only_own_unreplaced_returned_request(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
):
    """AND-02 (T5): reuse of a proposed submission is limited to superseding
    the caller's own returned create request from the same submission that
    has not already been replaced."""
    _seed_admin_and_field(client, register_user, grant_role)
    register_user(phone=OTHER_PHONE, name="Other Field", key="t5-reg-other")

    def submission_status(submission_id: str) -> SubmissionStatus:
        with client.app.state.session_factory() as db:
            row = db.get(Submission, uuid.UUID(submission_id))
            assert row is not None
            return row.status

    def create_and_extract(suffix: str, *, phone: str = FIELD_PHONE):
        submission = make_submission(
            phone=phone,
            message_id=f"t5-sub-{suffix}",
            key=f"t5-sub-{suffix}",
        )
        extract_submission(
            submission["id"], phone=phone, key=f"t5-extract-{suffix}"
        )
        return submission

    # Returning the request does not reset the submission; it stays proposed.
    submission_a = create_and_extract("a")
    first = make_proposal(
        submission_a["id"],
        phone=FIELD_PHONE,
        key="t5-prop-a",
        centre={
            "centre_name": "T5 Alpha Clinic",
            "phones": ["+919876543210"],
            "centre_code": None,
        },
    )
    returned = _decide(
        client,
        headers,
        first["id"],
        key="t5-return-a",
        decision="return",
        comment="Fix the PIN.",
    )
    assert returned.status_code == 200, returned.text
    assert submission_status(submission_a["id"]) == SubmissionStatus.PROPOSED

    # Allowed: same submission + own returned request from that submission.
    resubmitted = _proposal_post(
        client,
        headers,
        submission_a["id"],
        key="t5-reuse-ok",
        supersedes_request_id=first["id"],
        centre_name="T5 Alpha Clinic",
    )
    assert resubmitted.status_code == 201, resubmitted.text
    assert resubmitted.json()["supersedes_request_id"] == first["id"]
    assert resubmitted.json()["status"] == "pending"
    assert submission_status(submission_a["id"]) == SubmissionStatus.PROPOSED
    first_detail = client.get(
        f"/v1/change-requests/{first['id']}",
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert first_detail.status_code == 200, first_detail.text
    assert (
        first_detail.json()["superseded_by_request_id"]
        == resubmitted.json()["id"]
    )

    # No supersedes id: the original state refusal remains.
    no_id = _proposal_post(
        client, headers, submission_a["id"], key="t5-no-id"
    )
    assert no_id.status_code == 409, no_id.text
    assert no_id.json()["code"] == "INVALID_STATE_TRANSITION"

    # A second replacement of the same returned request is refused.
    second_replacement = _proposal_post(
        client,
        headers,
        submission_a["id"],
        key="t5-second-replacement",
        supersedes_request_id=first["id"],
    )
    assert second_replacement.status_code == 422, second_replacement.text
    assert second_replacement.json()["code"] == "VALIDATION_FAILED"
    assert "already been replaced" in second_replacement.json()["detail"]
    assert (
        second_replacement.json()["fields"][0]["field"]
        == "supersedes_request_id"
    )

    # A second proposed submission lets us test invalid supersede targets.
    submission_b = create_and_extract("b")
    own_pending = make_proposal(
        submission_b["id"],
        phone=FIELD_PHONE,
        key="t5-prop-b",
        centre={
            "centre_name": "T5 Beta Clinic",
            "phones": ["+919876543210"],
            "centre_code": None,
        },
    )
    assert submission_status(submission_b["id"]) == SubmissionStatus.PROPOSED

    # Another user's returned request is refused.
    submission_other = create_and_extract("other", phone=OTHER_PHONE)
    other_proposal = make_proposal(
        submission_other["id"],
        phone=OTHER_PHONE,
        key="t5-prop-other",
        centre={
            "centre_name": "T5 Other Clinic",
            "phones": ["+919700000111"],
            "centre_code": None,
        },
    )
    other_returned = _decide(
        client,
        headers,
        other_proposal["id"],
        key="t5-return-other",
        decision="return",
        comment="Fix.",
    )
    assert other_returned.status_code == 200, other_returned.text
    foreign = _proposal_post(
        client,
        headers,
        submission_b["id"],
        key="t5-foreign",
        supersedes_request_id=other_proposal["id"],
    )
    assert foreign.status_code == 403, foreign.text
    assert foreign.json()["code"] == "FORBIDDEN"

    # A request that is not returned (own pending) is refused.
    not_returned = _proposal_post(
        client,
        headers,
        submission_b["id"],
        key="t5-not-returned",
        supersedes_request_id=own_pending["id"],
    )
    assert not_returned.status_code == 422, not_returned.text
    assert not_returned.json()["code"] == "VALIDATION_FAILED"
    assert (
        not_returned.json()["fields"][0]["field"] == "supersedes_request_id"
    )

    # A different submission cannot supersede returned request A.
    different_submission = _proposal_post(
        client,
        headers,
        submission_b["id"],
        key="t5-different-submission",
        supersedes_request_id=first["id"],
    )
    assert different_submission.status_code == 422, different_submission.text
    assert different_submission.json()["code"] == "VALIDATION_FAILED"
    assert "different submission" in different_submission.json()["detail"]
    assert (
        different_submission.json()["fields"][0]["field"]
        == "supersedes_request_id"
    )


def test_pending_detail_queue_position_and_next_request(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
):
    """MDA-083: detail exposes oldest-first position and next pending item."""
    _seed_admin_and_field(client, register_user, grant_role)
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    created = []
    for index in range(3):
        proposal = _submission_with_proposal(
            client,
            make_submission,
            extract_submission,
            make_proposal,
            suffix=f"queue-position-{index}",
            centre={
                "centre_name": f"Queue Position Clinic {index}",
                "phones": ["+919876543210"],
                "centre_code": None,
            },
        )
        created.append(proposal)

    listing = client.get(
        "/v1/change-requests?status=pending&order=oldest&limit=50",
        headers=admin,
    )
    assert listing.status_code == 200
    ordered = [item["id"] for item in listing.json()["items"]]
    assert set(ordered) == {item["id"] for item in created}
    assert listing.json()["counts"]["pending"] == 3

    for index, request_id in enumerate(ordered):
        detail = client.get(f"/v1/change-requests/{request_id}", headers=admin)
        assert detail.status_code == 200, detail.text
        body = detail.json()
        assert body["queue_position"] == index + 1
        assert body["queue_total"] == 3
        expected_next = ordered[index + 1] if index + 1 < len(ordered) else None
        assert body["next_pending_request_id"] == expected_next

        # List rows do not claim a position until the detail is fetched.
        row = next(
            item for item in listing.json()["items"] if item["id"] == request_id
        )
        assert row["queue_position"] is None
        assert row["next_pending_request_id"] is None

    # Requesters only see their own request; queue metadata is approver-only.
    own = client.get(
        f"/v1/change-requests/{ordered[1]}",
        headers={**headers, "X-Actor-Phone": FIELD_PHONE},
    )
    assert own.status_code == 200, own.text
    assert own.json()["queue_position"] is None
    assert own.json()["queue_total"] is None
    assert own.json()["next_pending_request_id"] is None

    # Once decided, the detail no longer reports a pending position.
    decided = _decide(
        client, headers, ordered[0], key="g09-position-approve-0"
    )
    assert decided.status_code == 200, decided.text
    decided_detail = client.get(
        f"/v1/change-requests/{ordered[0]}", headers=admin
    )
    assert decided_detail.status_code == 200
    assert decided_detail.json()["queue_position"] is None
    assert decided_detail.json()["queue_total"] is None
    assert decided_detail.json()["next_pending_request_id"] is None
