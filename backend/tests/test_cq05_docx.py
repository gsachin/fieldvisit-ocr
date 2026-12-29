"""CQW-02 §8.5 / D-CQW-06: Word (.docx) upload container validation.

A .docx is accepted only after the container checks in app/security/docx.py:
ZIP magic, bounded entries and compression ratio (zip-bomb guard), no
zip-slip paths, no macro parts, and the two required Word parts. Legacy .doc
(OLE2) is deliberately refused 415. Images/PDF paths are unchanged.
"""
from __future__ import annotations

import io
import zipfile

from pypdf import PdfWriter

from tests.image_fixtures import image_bytes
from tests.step5_support import in_progress_ticket

DOCX_MIME = (
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
)


def _docx(extra: dict[str, bytes] | None = None, *, with_document: bool = True) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        if with_document:
            archive.writestr("word/document.xml", "<w:document/>")
        for name, content in (extra or {}).items():
            archive.writestr(name, content)
    return out.getvalue()


def _pdf() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=72, height=72)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def _ticket(client, headers, approved_centre, mobile_headers, key: str) -> str:
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key=key
    )
    return ticket["id"]


def _upload(
    client,
    headers,
    ticket_id: str,
    *,
    key: str,
    content: bytes,
    filename: str,
    mime: str,
    kind: str = "quotation_note",
):
    return client.post(
        f"/v1/tickets/{ticket_id}/attachments",
        data={"kind": kind},
        files={"file": (filename, content, mime)},
        headers={**headers, "Idempotency-Key": key},
    )


def test_valid_docx_is_accepted_and_bytes_round_trip(
    client, headers, approved_centre, mobile_headers
):
    ticket_id = _ticket(client, headers, approved_centre, mobile_headers, "docx-valid")
    content = _docx()
    response = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-valid-q",
        content=content,
        filename="visit-notes.docx",
        mime=DOCX_MIME,
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["mime"] == DOCX_MIME
    assert body["kind"] == "quotation_note"
    assert body["original_filename"] == "visit-notes.docx"
    assert body["size_bytes"] == len(content)

    # Before linking, the uploader can read the stored bytes back unchanged.
    content_get = client.get(
        f"/v1/attachments/{body['id']}/content", headers=mobile_headers
    )
    assert content_get.status_code == 200, content_get.text
    assert content_get.content == content
    assert content_get.headers["content-type"].startswith(DOCX_MIME)


def test_docx_missing_required_part_is_rejected(
    client, headers, approved_centre, mobile_headers
):
    ticket_id = _ticket(client, headers, approved_centre, mobile_headers, "docx-part")
    response = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-part-q",
        content=_docx(with_document=False),
        filename="missing.docx",
        mime=DOCX_MIME,
    )
    assert response.status_code == 415, response.text
    assert response.json()["code"] == "ATTACHMENT_INVALID_DOCX"


def test_legacy_doc_is_rejected_415(
    client, headers, approved_centre, mobile_headers
):
    ticket_id = _ticket(client, headers, approved_centre, mobile_headers, "docx-doc")
    # Legacy .doc advertises the OLE2 media type, which is not allowed at all.
    ole2 = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"0" * 64
    via_mime = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-doc-mime",
        content=ole2,
        filename="legacy.doc",
        mime="application/msword",
    )
    assert via_mime.status_code == 415, via_mime.text
    assert via_mime.json()["code"] == "UNSUPPORTED_MEDIA_TYPE"

    # Even if a client mislabels OLE2 bytes as the docx media type, the
    # container validator refuses the non-ZIP content.
    mislabelled = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-doc-mislabel",
        content=ole2,
        filename="legacy.docx",
        mime=DOCX_MIME,
    )
    assert mislabelled.status_code == 415, mislabelled.text
    assert mislabelled.json()["code"] == "ATTACHMENT_INVALID_DOCX"


def test_docx_macro_is_rejected_422(
    client, headers, approved_centre, mobile_headers
):
    ticket_id = _ticket(client, headers, approved_centre, mobile_headers, "docx-macro")
    content = _docx({"word/vbaProject.bin": b"macro-payload"})
    response = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-macro-q",
        content=content,
        filename="macro.docx",
        mime=DOCX_MIME,
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "ATTACHMENT_DOCX_MACRO"


def test_docx_zip_slip_entry_is_rejected_422(
    client, headers, approved_centre, mobile_headers
):
    ticket_id = _ticket(client, headers, approved_centre, mobile_headers, "docx-slip")
    content = _docx({"../evil.txt": b"escape"})
    response = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-slip-q",
        content=content,
        filename="slip.docx",
        mime=DOCX_MIME,
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "ATTACHMENT_UNSAFE_DOCX"


def test_docx_zip_bomb_ratio_is_rejected_422(
    client, headers, approved_centre, mobile_headers
):
    ticket_id = _ticket(client, headers, approved_centre, mobile_headers, "docx-bomb")
    content = _docx({"word/big.xml": b"A" * 400_000})
    response = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-bomb-q",
        content=content,
        filename="bomb.docx",
        mime=DOCX_MIME,
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "ATTACHMENT_UNSAFE_DOCX"
    assert "compressed" in response.json()["detail"].lower()


def test_oversized_docx_upload_is_rejected_413(
    client, headers, approved_centre, mobile_headers
):
    ticket_id = _ticket(client, headers, approved_centre, mobile_headers, "docx-big")
    max_bytes = client.app.state.settings.ocr_max_bytes
    assert max_bytes == 10 * 1024 * 1024
    oversized = b"PK\x03\x04" + b"\x00" * max_bytes
    response = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-big-q",
        content=oversized,
        filename="big.docx",
        mime=DOCX_MIME,
    )
    assert response.status_code == 413, response.text
    assert response.json()["code"] == "ATTACHMENT_TOO_LARGE"


def test_empty_upload_is_rejected_422(
    client, headers, approved_centre, mobile_headers
):
    ticket_id = _ticket(client, headers, approved_centre, mobile_headers, "docx-empty")
    response = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-empty-q",
        content=b"",
        filename="empty.docx",
        mime=DOCX_MIME,
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"
    assert "empty" in response.json()["detail"].lower()


def test_image_and_pdf_uploads_still_work(
    client, headers, approved_centre, mobile_headers
):
    ticket_id = _ticket(client, headers, approved_centre, mobile_headers, "docx-media")
    image = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-media-image",
        content=image_bytes("PNG"),
        filename="note.png",
        mime="image/png",
    )
    assert image.status_code == 201, image.text
    assert image.json()["mime"] == "image/png"

    pdf = _upload(
        client,
        mobile_headers,
        ticket_id,
        key="docx-media-pdf",
        content=_pdf(),
        filename="note.pdf",
        mime="application/pdf",
    )
    assert pdf.status_code == 201, pdf.text
    assert pdf.json()["mime"] == "application/pdf"
    assert pdf.json()["kind"] == "quotation_note"
    pdf_content = client.get(
        f"/v1/attachments/{pdf.json()['id']}/content", headers=mobile_headers
    )
    assert pdf_content.status_code == 200, pdf_content.text
    assert pdf_content.content.startswith(b"%PDF")
