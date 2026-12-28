"""Indian identifier validation (GSTIN / PAN / PIN) and PIN location lookup.

Covers the GSTN GSTIN structure + mod-36 checksum, the Income Tax PAN
structure, the six-digit India Post PIN rule, and the centre proposal/update
paths that surface those specific messages.
"""

from __future__ import annotations

from app import address_fields
from app.finance.gst import (
    gstin_checksum,
    gstin_validation_error,
    is_valid_gstin,
    is_valid_pan,
    pan_validation_error,
)
from tests.conftest import ADMIN_PHONE, FIELD_PHONE

VALID_PAN = "AAPFU" + "0939F"
VALID_GSTIN = "27" + VALID_PAN + "1ZV"


def test_gstin_checksum_matches_gstn_reference_example():
    assert gstin_checksum("27AAPFU0939F1Z") == "V"
    assert gstin_validation_error(VALID_GSTIN) is None
    assert is_valid_gstin(VALID_GSTIN)
    assert is_valid_gstin("27aapfu0939f1zv")  # normalised


def test_gstin_errors_name_the_failing_part():
    assert gstin_validation_error("27AAPFU0939F1Z") == (
        "GSTIN must be exactly 15 characters (currently 14)."
    )
    assert "numeric state code" in gstin_validation_error("AB" + VALID_GSTIN[2:])
    assert gstin_validation_error("00" + VALID_GSTIN[2:]) == (
        "GSTIN state code '00' is not a valid GST state code."
    )
    bad_pan = "27ABCDE1234F1Z" + gstin_checksum("27ABCDE1234F1Z")
    assert gstin_validation_error(bad_pan) == (
        "GSTIN characters 3-12 are not a valid PAN: PAN 4th character must be "
        "a valid holder type (A, B, C, F, G, H, J, L, P or T); got 'D'."
    )
    assert "13th character" in gstin_validation_error("27AAPFU0939F0ZV")
    assert gstin_validation_error("27AAPFU0939F1YV") == (
        "GSTIN 14th character must be 'Z'."
    )
    wrong_check = "27" + VALID_PAN + "1Z0"
    assert gstin_validation_error(wrong_check) == (
        "GSTIN check digit (15th character) is invalid; expected 'V' for the "
        "first 14 characters."
    )


def test_pan_structure_errors_are_specific():
    assert pan_validation_error(VALID_PAN) is None
    assert is_valid_pan(VALID_PAN)
    assert pan_validation_error("AAPFU0939") == (
        "PAN must be exactly 10 characters (currently 9)."
    )
    assert pan_validation_error("AAP2U0939F") == (
        "PAN characters 1-5 must be letters (A-Z)."
    )
    assert pan_validation_error("AAADU" + "0939F") == (
        "PAN 4th character must be a valid holder type "
        "(A, B, C, F, G, H, J, L, P or T); got 'D'."
    )
    assert pan_validation_error("AAPFUA939F") == (
        "PAN characters 6-9 must be digits (0-9)."
    )
    assert pan_validation_error("AAPFU" + "0000F") == (
        "PAN characters 6-9 cannot be 0000."
    )
    assert pan_validation_error("AAPFU09391") == (
        "PAN character 10 must be a letter (A-Z)."
    )


def test_pin_structure_errors_are_specific():
    assert address_fields.pin_validation_error("411001") is None
    assert address_fields.pin_validation_error(None, required=True) == (
        "PIN code is required."
    )
    assert address_fields.pin_validation_error("4110O1") == (
        "PIN code must contain only digits (0-9)."
    )
    assert address_fields.pin_validation_error("41100") == (
        "PIN code must be exactly 6 digits (currently 5)."
    )
    assert address_fields.pin_validation_error("011001") == (
        "PIN code must start with a digit from 1 to 9."
    )


def test_create_proposal_returns_specific_tax_and_pin_messages(
    client,
    headers,
    register_user,
    make_submission,
    extract_submission,
):
    register_user(phone=FIELD_PHONE, key="ids-reg-field")
    submission = make_submission(key="ids-sub")
    extract_submission(submission["id"])
    base = {
        "submission_id": submission["id"],
        "requested_by_phone": FIELD_PHONE,
        "centre": {
            "centre_name": "Identifier Clinic",
            "phones": ["+919876543210"],
            "services": ["X-ray"],
        },
        "address": {
            "line1": "1 Main Road",
            "district": "Pune",
            "pin": "411001",
        },
    }
    cases = [
        ({"centre": {**base["centre"], "gstin": "27" + VALID_PAN + "1Z0"}}, "gstin",
         "check digit (15th character) is invalid"),
        ({"centre": {**base["centre"], "pan": "AAADU" + "0939F"}}, "pan",
         "4th character must be a valid holder type"),
        ({"address": {**base["address"], "pin": "41A001"}}, "address.pin",
         "PIN code must contain only digits (0-9)."),
        ({"address": {**base["address"], "pin": "4110"}}, "address.pin",
         "PIN code must be exactly 6 digits (currently 4)."),
        ({"address": {**base["address"], "pin": "011001"}}, "address.pin",
         "PIN code must start with a digit from 1 to 9."),
    ]
    for index, (override, field, expected) in enumerate(cases):
        body = {**base, **override}
        response = client.post(
            "/v1/centres/proposals",
            json=body,
            headers={
                **headers,
                "X-Actor-Phone": FIELD_PHONE,
                "Idempotency-Key": f"ids-proposal-{index}",
            },
        )
        assert response.status_code == 422, response.text
        fields = {item["field"]: item["message"] for item in response.json()["fields"]}
        assert field in fields, fields
        assert expected in fields[field], fields[field]


def test_update_request_pin_validation_and_location_apply(
    client,
    headers,
    approved_centre,
):
    centre_id = approved_centre["id"]
    bad_pin = client.post(
        f"/v1/centres/{centre_id}/change-requests",
        json={"changes": {}, "address": {"pin": "41A01"}, "reason": "Fix PIN"},
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "ids-update-bad-pin",
        },
    )
    assert bad_pin.status_code == 422, bad_pin.text
    assert bad_pin.json()["fields"][0]["field"] == "pin"
    assert "only digits" in bad_pin.json()["fields"][0]["message"]

    good = client.post(
        f"/v1/centres/{centre_id}/change-requests",
        json={
            "changes": {},
            "address": {"pin": "410208"},
            "location": {"latitude": 19.08, "longitude": 73.09},
            "reason": "PIN corrected from signboard",
        },
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "ids-update-location",
        },
    )
    assert good.status_code == 201, good.text
    request_id = good.json()["id"]
    assert good.json()["proposed_values"]["location"] == {
        "latitude": 19.08,
        "longitude": 73.09,
    }
    decided = client.post(
        f"/v1/change-requests/{request_id}/decision",
        json={
            "decision": "approve",
            "comment": "Verified from board.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "ids-update-location-decide",
        },
    )
    assert decided.status_code == 200, decided.text
    centre = client.get(f"/v1/centres/{centre_id}", headers=headers).json()
    assert centre["address"]["pin"] == "410208"
    assert centre["latitude"] == 19.08
    assert centre["longitude"] == 73.09


def test_address_resolve_pin_validation_and_unconfigured_geocoder(
    client, headers, register_user
):
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="ids-reg-admin")
    invalid = client.post(
        "/v1/address/resolve", json={"pin": "12345"}, headers=headers
    )
    assert invalid.status_code == 422, invalid.text
    fields = invalid.json()["fields"]
    assert fields[0]["field"] == "pin"
    assert "exactly 6 digits" in fields[0]["message"]

    # Default development geocoder is null; a valid PIN lookup explains the
    # missing geocoder instead of returning a fake location.
    unconfigured = client.post(
        "/v1/address/resolve", json={"pin": "410208"}, headers=headers
    )
    assert unconfigured.status_code == 503, unconfigured.text
    assert unconfigured.json()["code"] == "GEOCODER_NOT_CONFIGURED"
    assert "PIN code location lookup" in unconfigured.json()["detail"]
