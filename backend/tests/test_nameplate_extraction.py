from __future__ import annotations

from typing import Any

from app.extraction.nameplate_validation import normalize_nameplate
from tests.conftest import MOBILE_PHONE, NAMEPLATE_TEXT, OCR_TEXT
from tests.image_fixtures import image_bytes


def _create_submission(
    client,
    mobile_headers,
    *,
    kind: str,
    ocr_text: str,
    key: str,
) -> dict[str, Any]:
    response = client.post(
        "/v1/submissions",
        json={
            "message_id": f"nameplate-{key}",
            "sender_phone": MOBILE_PHONE,
            "kind": kind,
            "ocr_text": ocr_text,
        },
        headers={**mobile_headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_serial_photo_is_stored_against_an_equipment_submission(client, mobile_headers):
    submission = _create_submission(
        client,
        mobile_headers,
        kind="equipment",
        ocr_text=NAMEPLATE_TEXT,
        key="serial-photo",
    )
    response = client.post(
        f"/v1/submissions/{submission['id']}/attachments",
        data={"kind": "serial_photo"},
        files={"file": ("nameplate.png", image_bytes("PNG"), "image/png")},
        headers={**mobile_headers, "Idempotency-Key": "serial-photo-upload"},
    )
    assert response.status_code == 201, response.text
    attachment = response.json()
    assert attachment["kind"] == "serial_photo"
    assert attachment["submission_id"] == submission["id"]

    listing = client.get(
        f"/v1/submissions/{submission['id']}/attachments",
        headers=mobile_headers,
    )
    assert listing.status_code == 200, listing.text
    assert [item["id"] for item in listing.json()] == [attachment["id"]]


def test_nameplate_extraction_returns_equipment_fields(client, mobile_headers):
    submission = _create_submission(
        client,
        mobile_headers,
        kind="equipment",
        ocr_text=NAMEPLATE_TEXT,
        key="equipment-extract",
    )
    response = client.post(
        f"/v1/submissions/{submission['id']}/extract",
        json={"document_type": "nameplate"},
        headers={**mobile_headers, "Idempotency-Key": "equipment-extract-2"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["document_type"] == "nameplate"
    assert body["data"] == {
        "make": "ANITA",
        "model": "ANITA-CT-64",
        "serial_number": "AMS-2024-778812",
        "equipment_type": "Contrast injector",
    }
    assert body["missing_fields"] == []
    assert body["meta"]["prompt_version"] == "nameplate-v1"
    assert body["confidence"]["ocr"] is None


def test_nameplate_extraction_rejects_a_centre_submission(client, mobile_headers):
    submission = _create_submission(
        client,
        mobile_headers,
        kind="centre",
        ocr_text=OCR_TEXT,
        key="wrong-kind",
    )
    response = client.post(
        f"/v1/submissions/{submission['id']}/extract",
        json={"document_type": "nameplate"},
        headers={**mobile_headers, "Idempotency-Key": "wrong-kind-2"},
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"
    assert "not an equipment submission" in response.json()["detail"]


def test_material_slip_extraction_is_not_supported_yet(client, mobile_headers):
    submission = _create_submission(
        client,
        mobile_headers,
        kind="equipment",
        ocr_text=NAMEPLATE_TEXT,
        key="material-slip",
    )
    response = client.post(
        f"/v1/submissions/{submission['id']}/extract",
        json={"document_type": "material_slip"},
        headers={**mobile_headers, "Idempotency-Key": "material-slip-2"},
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"


def test_values_not_present_in_ocr_are_dropped():
    result = normalize_nameplate(
        {
            "make": "ANITA",
            "model": "ANITA-CT-64",
            "serial_number": "AMS-9999-000000",
            "equipment_type": "Contrast injector",
            "warnings": [],
        },
        NAMEPLATE_TEXT,
    )
    assert result.data["model"] == "ANITA-CT-64"
    assert result.data["serial_number"] is None
    assert "serial_number" in result.missing_fields
    assert any("Serial number" in warning for warning in result.warnings)
    assert any("serial number" in fix.lower() for fix in result.auto_fixes)
