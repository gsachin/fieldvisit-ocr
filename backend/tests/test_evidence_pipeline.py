from __future__ import annotations

from io import BytesIO

import pytest
from PIL import Image
from pypdf import PdfReader, PdfWriter

from app.security.evidence import (
    EICAR_MARKER,
    BasicDisarmer,
    EvidenceError,
    EvidencePipeline,
    ScanVerdict,
    SignatureScanner,
)
from tests.conftest import FIELD_PHONE, SERVICE_KEY
from tests.image_fixtures import image_bytes


def test_signature_scanner_rejects_eicar():
    result = SignatureScanner().scan(EICAR_MARKER.encode("ascii"), "image/jpeg")
    assert result.verdict == ScanVerdict.INFECTED


def test_image_cdr_strips_exif_and_preserves_image():
    image = Image.new("RGB", (8, 8), (200, 40, 40))
    exif = Image.Exif()
    exif[0x0112] = 6
    source = BytesIO()
    image.save(source, format="JPEG", exif=exif)

    clean, mime, extension = BasicDisarmer().disarm(source.getvalue(), "image/jpeg")
    reopened = Image.open(BytesIO(clean))

    assert mime == "image/jpeg"
    assert extension == ".jpg"
    assert reopened.format == "JPEG"
    assert dict(reopened.getexif()) == {}


def test_pdf_cdr_rebuilds_pages():
    writer = PdfWriter()
    writer.add_blank_page(width=72, height=72)
    source = BytesIO()
    writer.write(source)

    clean, mime, extension = BasicDisarmer().disarm(source.getvalue(), "application/pdf")
    reader = PdfReader(BytesIO(clean))

    assert mime == "application/pdf"
    assert extension == ".pdf"
    assert len(reader.pages) == 1


def test_pipeline_rejects_eicar():
    pipeline = EvidencePipeline(SignatureScanner(), BasicDisarmer())
    with pytest.raises(EvidenceError) as exc:
        pipeline.process(EICAR_MARKER.encode("ascii"), "image/jpeg")
    assert exc.value.code == "ATTACHMENT_INFECTED"


def test_pipeline_cleans_an_image():
    source = image_bytes("JPEG")
    result = EvidencePipeline(SignatureScanner(), BasicDisarmer()).process(
        source, "image/jpeg"
    )

    assert result.scan.verdict == ScanVerdict.CLEAN
    assert result.original_sha256 != result.stored_sha256
    assert result.cdr_applied is True


def test_pipeline_rejects_invalid_image():
    pipeline = EvidencePipeline(SignatureScanner(), BasicDisarmer())
    with pytest.raises(EvidenceError) as exc:
        pipeline.process(b"not an image", "image/jpeg")
    assert exc.value.code in {"ATTACHMENT_INVALID_IMAGE", "ATTACHMENT_CDR_FAILED"}


def test_upload_endpoint_rejects_eicar(client, headers, register_user):
    register_user()
    created = client.post(
        "/v1/submissions",
        json={
            "message_id": "eicar-sub",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "EICAR TEST",
        },
        headers={**headers, "Idempotency-Key": "eicar-sub"},
    ).json()
    response = client.post(
        f"/v1/submissions/{created['id']}/attachments",
        data={"kind": "centre_photo"},
        files={"file": ("bad.jpg", EICAR_MARKER.encode("ascii"), "image/jpeg")},
        headers={
            "X-Service-Key": SERVICE_KEY,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "eicar-attachment",
        },
    )
    assert response.status_code == 422
    assert response.json()["code"] == "ATTACHMENT_INFECTED"
