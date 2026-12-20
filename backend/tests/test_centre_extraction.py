from __future__ import annotations

from app.extraction.centre_validation import normalize_centre
from tests.conftest import CENTRE_PAYLOAD, FIELD_PHONE, OCR_TEXT


def test_extract_centre(client, headers, register_user, make_submission, extract_submission):
    register_user()
    submission = make_submission()
    result = extract_submission(submission["id"])

    assert result["data"]["centre_name"] == "Shree Diagnostics"
    assert result["data"]["phones"] == ["+919876543210"]
    assert result["data"]["services"] == ["CT scan", "X-ray"]
    assert result["missing_fields"] == []
    assert result["meta"]["prompt_version"] == "centre-v1"
    assert result["confidence"]["ocr"] is None


def test_extract_without_text_returns_422(client, headers, register_user, make_submission):
    register_user()
    submission = make_submission(message_id="wamid-empty", key="sub-empty", ocr_text=None)

    response = client.post(
        f"/v1/submissions/{submission['id']}/extract",
        json={"document_type": "centre_card"},
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "extract-empty",
        },
    )
    assert response.status_code == 422
    assert response.json()["code"] == "NO_TEXT_FOUND"


def test_extract_requires_actor(client, headers, register_user, make_submission):
    register_user()
    submission = make_submission(message_id="wamid-no-actor", key="sub-no-actor")

    no_actor = {k: v for k, v in headers.items() if k != "X-Actor-Phone"}
    response = client.post(
        f"/v1/submissions/{submission['id']}/extract",
        json={"document_type": "centre_card"},
        headers={**no_actor, "Idempotency-Key": "extract-no-actor"},
    )
    assert response.status_code == 401
    assert response.json()["code"] == "ACTOR_REQUIRED"


def test_validation_drops_ungrounded_service():
    raw = dict(CENTRE_PAYLOAD)
    raw["services"] = ["MRI"]  # not printed in OCR_TEXT

    result = normalize_centre(
        raw,
        OCR_TEXT,
        {"centre_name", "phones", "address.line1", "address.pin", "address.district"},
    )

    assert result.data["services"] == []
    assert "Removed a service that was not clearly printed." in result.auto_fixes


def test_validation_flags_invalid_pin():
    raw = dict(CENTRE_PAYLOAD)
    raw["address"] = {**CENTRE_PAYLOAD["address"], "pin": "41100"}

    result = normalize_centre(raw, OCR_TEXT, {"address.pin"})

    assert result.data["address"]["pin"] is None
    assert "address.pin" in result.missing_fields
