from __future__ import annotations

from io import BytesIO
from types import SimpleNamespace

import pytest
from PIL import Image
from pypdf import PdfReader, PdfWriter
from pypdf.generic import (
    ArrayObject,
    DictionaryObject,
    FloatObject,
    NameObject,
    TextStringObject,
)

from app.security.evidence import (
    EICAR_MARKER,
    BasicDisarmer,
    EvidenceError,
    EvidencePipeline,
    ScanVerdict,
    SignatureScanner,
    build_evidence_pipeline,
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


def test_pdf_cdr_removes_page_level_active_content():
    writer = PdfWriter()
    page = writer.add_blank_page(width=72, height=72)
    action = DictionaryObject(
        {
            NameObject("/S"): NameObject("/JavaScript"),
            NameObject("/JS"): TextStringObject("app.alert(1)"),
        }
    )
    page[NameObject("/AA")] = DictionaryObject({NameObject("/O"): action})
    source = BytesIO()
    writer.write(source)

    clean, _, _ = BasicDisarmer().disarm(source.getvalue(), "application/pdf")
    reopened = PdfReader(BytesIO(clean)).pages[0]

    assert "/AA" not in reopened


def test_pdf_cdr_output_bytes_contain_no_active_content_objects():
    # Cleanup (ex-#17): deleting references in pass 1 still serialized the
    # cloned-but-unreferenced objects. The two-pass rebuild must leave no
    # active-content object anywhere in the output bytes.
    marker = "CDR-CLEANUP-MARKER"
    writer = PdfWriter()
    page = writer.add_blank_page(width=72, height=72)
    action = DictionaryObject(
        {
            NameObject("/S"): NameObject("/JavaScript"),
            NameObject("/JS"): TextStringObject(f"app.alert('{marker}')"),
        }
    )
    page[NameObject("/AA")] = DictionaryObject({NameObject("/O"): action})
    annot = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Annot"),
            NameObject("/Subtype"): NameObject("/Link"),
            NameObject("/Rect"): ArrayObject(
                [FloatObject(0), FloatObject(0), FloatObject(10), FloatObject(10)]
            ),
            NameObject("/A"): action,
        }
    )
    page[NameObject("/Annots")] = ArrayObject([writer._add_object(annot)])
    writer.root_object[NameObject("/OpenAction")] = action
    names = DictionaryObject(
        {
            NameObject("/JavaScript"): DictionaryObject(
                {NameObject("/Names"): ArrayObject([TextStringObject("evil"), action])}
            )
        }
    )
    writer.root_object[NameObject("/Names")] = names
    writer.add_attachment("evil.txt", f"payload {marker}".encode())
    source = BytesIO()
    writer.write(source)

    clean, _, _ = BasicDisarmer().disarm(source.getvalue(), "application/pdf")

    assert marker.encode() not in clean
    assert b"/JavaScript" not in clean
    assert b"/OpenAction" not in clean
    assert b"/EmbeddedFiles" not in clean
    assert len(PdfReader(BytesIO(clean)).pages) == 1


def test_prod_alias_requires_clamav():
    settings = SimpleNamespace(
        clamav_host=None,
        environment="prod",
        av_required=True,
        cdr_max_pixels=40_000_000,
    )
    with pytest.raises(RuntimeError, match="CLAMAV_HOST"):
        build_evidence_pipeline(settings)


def test_whitespace_production_environment_requires_clamav():
    # Cleanup (ex-#26): "production " must not fall back to the dev scanner.
    settings = SimpleNamespace(
        clamav_host=None,
        environment=" production ",
        av_required=True,
        cdr_max_pixels=40_000_000,
    )
    with pytest.raises(RuntimeError, match="CLAMAV_HOST"):
        build_evidence_pipeline(settings)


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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "eicar-sub"},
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
