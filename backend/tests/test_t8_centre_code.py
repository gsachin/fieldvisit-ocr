"""T8/WEB-04: generate unique centre codes on approval.

Covers the D8 answer:
- approval generates AM-<2-digit state>-<6 digits> only when blank;
- state resolution prefers valid GSTIN first two digits, then address.state,
  else reserved 00 (state not recorded);
- existing supplied codes are kept and generated codes skip collisions;
- approving an update for a legacy centre with a blank code assigns one, while
  a later approval never changes an existing code.
"""

from __future__ import annotations

from datetime import datetime, timezone

from app.db.models import Address, Centre
from app.db.models.enums import (
    AddressSource,
    AddressVerification,
    CentreStatus,
)
from tests.conftest import ADMIN_PHONE, FIELD_PHONE

KA_GSTIN = "29" + "ABCPE" + "1234F1Z7"


def _seed_users(client, register_user, grant_role) -> None:
    register_user(phone=FIELD_PHONE, key="t8-reg-field")
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="t8-reg-admin")
    grant_role(ADMIN_PHONE, "master_data_admin")


def _new_centre_approval(
    client,
    headers,
    make_submission,
    extract_submission,
    make_proposal,
    *,
    suffix: str,
    centre: dict | None = None,
    address: dict | None = None,
) -> dict:
    submission = make_submission(
        message_id=f"t8-sub-{suffix}", key=f"t8-sub-key-{suffix}"
    )
    extract_submission(
        submission["id"], key=f"t8-extract-key-{suffix}"
    )
    centre_payload = {
        "centre_name": f"T8 Centre {suffix}",
        "owner_name": "Dr. Test",
        "contact_name": None,
        "phones": ["+919876543210"],
        "services": ["X-ray"],
        "working_hours": "9 AM to 5 PM",
        "centre_code": None,
        **(centre or {}),
    }
    address_payload = {
        "line1": "12 MG Road",
        "line2": None,
        "locality": "Shivajinagar",
        "district": "Pune",
        "state": "Maharashtra",
        "pin": "411001",
        "post_office": "Pune City",
        "post_office_name": "Pune City",
        **(address or {}),
    }
    proposal = make_proposal(
        submission["id"],
        key=f"t8-proposal-key-{suffix}",
        centre=centre_payload,
        address=address_payload,
    )
    decided = client.post(
        f"/v1/change-requests/{proposal['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Verified.",
            "reviewer_phone": ADMIN_PHONE,
            "duplicate_acknowledged": True,
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": f"t8-decision-key-{suffix}",
        },
    )
    assert decided.status_code == 200, decided.text
    centre_id = decided.json()["centre_id"]
    assert centre_id is not None
    response = client.get(f"/v1/centres/{centre_id}", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def _insert_legacy_blank_centre(client, *, state: str | None = "Maharashtra") -> str:
    factory = client.app.state.session_factory
    with factory() as db:
        address = Address(
            line1="1 Legacy Road",
            district="Pune",
            state=state,
            pin="411001",
            source=AddressSource.MANUAL,
            verification_status=AddressVerification.UNVERIFIED,
        )
        db.add(address)
        db.flush()
        centre = Centre(
            centre_name="Legacy Blank Code Centre",
            centre_code=None,
            phones=["+919876543210"],
            address=address,
            services=[],
            working_hours="9 AM to 5 PM",
            status=CentreStatus.ACTIVE,
            version=1,
            approved_at=datetime.now(timezone.utc),
        )
        db.add(centre)
        db.commit()
        return str(centre.id)


def test_approval_generates_per_state_codes_keeps_existing_and_skips_collisions(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
) -> None:
    _seed_users(client, register_user, grant_role)

    existing = _new_centre_approval(
        client,
        headers,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="existing",
        centre={"centre_code": "AM-27-000001"},
    )
    assert existing["centre_code"] == "AM-27-000001"

    # Existing generated-looking code is kept; the generator skips it.
    first = _new_centre_approval(
        client,
        headers,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="first",
    )
    assert first["centre_code"] == "AM-27-000002"

    # Independent counter per state.
    karnataka = _new_centre_approval(
        client,
        headers,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="karnataka",
        address={"state": "Karnataka", "district": "Bengaluru", "pin": "560001"},
    )
    assert karnataka["centre_code"] == "AM-29-000001"

    legacy = _new_centre_approval(
        client,
        headers,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="legacy",
        centre={"centre_code": "LEGACY-01"},
    )
    assert legacy["centre_code"] == "LEGACY-01"

    next_mh = _new_centre_approval(
        client,
        headers,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="next-mh",
    )
    assert next_mh["centre_code"] == "AM-27-000003"


def test_centre_code_state_resolution_gstin_then_state_then_00(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
) -> None:
    _seed_users(client, register_user, grant_role)

    # Valid GSTIN state code wins over a different address state.
    gstin_wins = _new_centre_approval(
        client,
        headers,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="gstin-wins",
        centre={"gstin": KA_GSTIN},
        address={"state": "Maharashtra"},
    )
    assert gstin_wins["centre_code"] == "AM-29-000001"

    tamil_nadu = _new_centre_approval(
        client,
        headers,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="tamil-nadu",
        address={"state": "Tamil Nadu", "district": "Chennai", "pin": "600001"},
    )
    assert tamil_nadu["centre_code"] == "AM-33-000001"

    unknown_state = _new_centre_approval(
        client,
        headers,
        make_submission,
        extract_submission,
        make_proposal,
        suffix="unknown-state",
        address={"state": None},
    )
    assert unknown_state["centre_code"] == "AM-00-000001"


def test_update_approval_assigns_code_only_when_blank_and_never_replaces_existing(
    client,
    headers,
    register_user,
    grant_role,
    decide_request,
) -> None:
    _seed_users(client, register_user, grant_role)
    centre_id = _insert_legacy_blank_centre(client, state="Maharashtra")

    def _create_update(changes: dict, *, key: str) -> dict:
        response = client.post(
            f"/v1/centres/{centre_id}/change-requests",
            json={
                "requested_by_phone": FIELD_PHONE,
                "changes": changes,
                "reason": "Legacy centre correction.",
            },
            headers={
                **headers,
                "X-Actor-Phone": FIELD_PHONE,
                "Idempotency-Key": key,
            },
        )
        assert response.status_code == 201, response.text
        return response.json()

    first = _create_update({"working_hours": "10 AM to 6 PM"}, key="t8-update-1")
    decide_request(first["id"], key="t8-update-decide-1")
    generated = client.get(f"/v1/centres/{centre_id}", headers=headers).json()
    assert generated["centre_code"] == "AM-27-000001"
    assert generated["working_hours"] == "10 AM to 6 PM"

    second = _create_update({"centre_name": "Renamed Legacy Centre"}, key="t8-update-2")
    decide_request(second["id"], key="t8-update-decide-2")
    unchanged = client.get(f"/v1/centres/{centre_id}", headers=headers).json()
    assert unchanged["centre_name"] == "Renamed Legacy Centre"
    assert unchanged["centre_code"] == "AM-27-000001"
    assert unchanged["version"] == 3
