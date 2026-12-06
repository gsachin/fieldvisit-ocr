"""US-012/MOD-05: service report PDF generation, download, signed copy."""
from __future__ import annotations

import hashlib

from sqlalchemy import select

from app.db.models import ServiceReport
from tests.step5_support import (
    complete_ticket,
    in_progress_ticket,
    issue_and_verify_code,
    upload_ticket_evidence,
)


def _ready_ticket(client, headers, centre_id, mobile_headers, key: str):
    ticket = in_progress_ticket(
        client, headers, centre_id, mobile_headers, key=f"{key}-ticket"
    )
    upload_ticket_evidence(
        client, mobile_headers, ticket["id"], kind="completion_evidence", key=f"{key}-ev"
    )
    issue_and_verify_code(client, mobile_headers, ticket["id"])
    return ticket


def _complete(client, mobile_headers, ticket_id: str, key: str):
    response = complete_ticket(client, mobile_headers, ticket_id, key=key)
    assert response.status_code == 200, response.text
    return response


def test_completion_generates_pdf_and_metadata_endpoint(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(client, headers, approved_centre["id"], mobile_headers, "pdf-ok")
    _complete(client, mobile_headers, ticket["id"], "pdf-ok-complete")

    meta = client.get(
        f"/v1/tickets/{ticket['id']}/service-report", headers=mobile_headers
    )
    assert meta.status_code == 200, meta.text
    body = meta.json()
    assert body["report_number"].startswith("SR-")
    assert body["pdf_status"] == "ready"
    assert body["pdf_template_version"].startswith("service-report-v1")
    assert body["pdf_generated_at"] is not None

    download = client.get(
        f"/v1/tickets/{ticket['id']}/service-report/pdf",
        headers=mobile_headers,
        follow_redirects=False,
    )
    assert download.status_code == 200, download.text
    assert download.headers["content-type"].startswith("application/pdf")
    assert download.content.startswith(b"%PDF")
    assert len(download.content) > 1000

    factory = client.app.state.session_factory
    with factory() as db:
        report = db.scalars(select(ServiceReport)).all()[0]
        assert report.pdf_sha256
        assert report.pdf_storage_key
        snapshot = report.snapshot
        assert snapshot["problem"] is not None or snapshot.get("completion_notes")
        assert snapshot["job_status"] == "complete"
        assert snapshot["centre_name"]


def test_report_absent_before_completion(client, headers, approved_centre, mobile_headers):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="pdf-none"
    )
    meta = client.get(
        f"/v1/tickets/{ticket['id']}/service-report", headers=mobile_headers
    )
    assert meta.status_code == 404, meta.text


def test_pdf_failure_degrades_completion_then_regenerate(
    client, headers, approved_centre, mobile_headers, monkeypatch
):
    ticket = _ready_ticket(client, headers, approved_centre["id"], mobile_headers, "pdf-fail")
    # The renderer is imported inside the generation function; patch its source.
    import app.integrations.pdf.service_report as renderer_module

    def _boom(data):
        raise RuntimeError("renderer down")

    monkeypatch.setattr(renderer_module, "render_service_report_pdf", _boom)
    completed = _complete(client, mobile_headers, ticket["id"], "pdf-fail-complete")
    assert completed.json()["status"] == "completed"

    meta = client.get(
        f"/v1/tickets/{ticket['id']}/service-report", headers=mobile_headers
    )
    assert meta.json()["pdf_status"] == "pending"

    download = client.get(
        f"/v1/tickets/{ticket['id']}/service-report/pdf", headers=mobile_headers
    )
    assert download.status_code == 409, download.text
    assert download.json()["code"] == "PDF_NOT_READY"

    monkeypatch.undo()
    regenerated = client.post(
        f"/v1/tickets/{ticket['id']}/service-report/pdf",
        json={},
        headers={**mobile_headers, "Idempotency-Key": "pdf-fail-regen"},
    )
    assert regenerated.status_code == 200, regenerated.text
    assert regenerated.json()["pdf_status"] == "ready"


def test_signed_copy_upload_and_download(
    client, headers, approved_centre, mobile_headers
):
    ticket = _ready_ticket(client, headers, approved_centre["id"], mobile_headers, "pdf-sign")
    _complete(client, mobile_headers, ticket["id"], "pdf-sign-complete")

    from tests.image_fixtures import image_bytes

    payload = image_bytes("PNG")
    uploaded = client.post(
        f"/v1/tickets/{ticket['id']}/service-report/signed-copy",
        files={"file": ("signed.png", payload, "image/png")},
        headers={**mobile_headers, "Idempotency-Key": "pdf-sign-1"},
    )
    assert uploaded.status_code == 201, uploaded.text
    assert uploaded.json()["signed_uploaded_at"] is not None

    factory = client.app.state.session_factory
    with factory() as db:
        report = db.scalars(select(ServiceReport)).all()[0]
        assert report.signed_storage_key
        signed_sha = report.signed_sha256

    download = client.get(
        f"/v1/tickets/{ticket['id']}/service-report/signed-copy",
        headers=mobile_headers,
        follow_redirects=False,
    )
    assert download.status_code == 200, download.text
    # The evidence pipeline may recompress images; the stored SHA is the
    # integrity reference for exactly the bytes served back.
    assert hashlib.sha256(download.content).hexdigest() == signed_sha
    assert download.content.startswith(b"\x89PNG")
