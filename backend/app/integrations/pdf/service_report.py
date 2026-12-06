"""Service report PDF renderer (MOD-05, US-012/TRD-23).

Layout follows BRD Appendix I (customer, equipment/CRM, problem,
observations/checklist, action, parts, job status, times, signature).
Data arrives as a plain dict assembled from the report's immutable
snapshot; finance/ops template sign-off (D-03) swaps the layout and
bumps TEMPLATE_VERSION without touching issued PDFs.
"""
from __future__ import annotations

import io
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

TEMPLATE_VERSION = "service-report-v1-2026-12-06"


def _esc(value: Any) -> str:
    return escape("" if value is None else str(value))


def _dash(value: Any) -> str:
    return _esc(value) if value else "—"


def render_service_report_pdf(data: dict[str, Any]) -> bytes:
    buffer = io.BytesIO()
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("sr-title", parent=styles["Title"], fontSize=18, spaceAfter=2 * mm)
    h2 = ParagraphStyle("sr-h2", parent=styles["Heading2"], fontSize=11, spaceBefore=4 * mm, spaceAfter=2 * mm)
    body = ParagraphStyle("sr-body", parent=styles["BodyText"], fontSize=9, leading=12)
    small = ParagraphStyle("sr-small", parent=body, fontSize=8, textColor=colors.HexColor("#555555"))
    cell = ParagraphStyle("sr-cell", parent=body, fontSize=8.5, leading=11)
    cell_h = ParagraphStyle("sr-cell-h", parent=cell, textColor=colors.white, alignment=1)

    seller = data.get("seller") or {}
    report = data.get("report") or {}
    customer = data.get("customer") or {}
    equipment = data.get("equipment") or {}
    visit = data.get("visit") or {}
    job = data.get("job") or {}
    signature = data.get("signature") or {}

    def footer(canvas, doc) -> None:
        canvas.saveState()
        canvas.setFont("Helvetica", 7)
        canvas.setFillColor(colors.HexColor("#666666"))
        canvas.drawString(15 * mm, 10 * mm, f"Template {TEMPLATE_VERSION}")
        canvas.drawRightString(A4[0] - 15 * mm, 10 * mm, f"Page {doc.page}")
        canvas.restoreState()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=14 * mm,
        bottomMargin=16 * mm,
        title=f"Service Report {report.get('number') or ''}".strip(),
        author=str(seller.get("legal_name") or ""),
        subject=f"Service Report {report.get('number') or ''} ({TEMPLATE_VERSION})",
    )
    elements: list[Any] = []

    seller_lines = [f"<b>{_esc(seller.get('legal_name') or 'Anita Medical Systems')}</b>"]
    if seller.get("address"):
        seller_lines.append(_esc(seller["address"]))
    if seller.get("gstin"):
        seller_lines.append(f"GSTIN: {_esc(seller['gstin'])}")
    elements.append(Paragraph("<br/>".join(seller_lines), body))
    elements.append(Spacer(1, 4 * mm))
    elements.append(Paragraph("SERVICE REPORT", title_style))

    meta = [
        ["Service Report No.", report.get("number") or "—"],
        ["Ticket", report.get("ticket_code") or "—"],
        ["CRM ID", customer.get("crm_id") or "—"],
        ["Engineer", visit.get("engineer_name") or "—"],
        ["Job status", job.get("status_label") or "Complete"],
        ["Started", job.get("started_at") or "—"],
        ["Completed", job.get("completed_at") or "—"],
    ]
    meta_table = Table(
        [[_esc(k), _esc(v)] for k, v in meta], colWidths=[38 * mm, 132 * mm]
    )
    meta_table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    elements.append(meta_table)

    customer_lines = [f"<b>{_esc(customer.get('centre_name') or '')}</b>"]
    for line in customer.get("address_lines") or []:
        customer_lines.append(_esc(line))
    if customer.get("gstin"):
        customer_lines.append(f"GSTIN: {_esc(customer['gstin'])}")
    elements.append(Paragraph("Customer", h2))
    elements.append(Paragraph("<br/>".join(customer_lines), body))

    equipment_rows = [
        ["Equipment", equipment.get("label") or "—"],
        ["Make / model", " / ".join(p for p in [equipment.get("make"), equipment.get("model_text")] if p) or "—"],
        ["Serial number", equipment.get("serial_number") or "—"],
        ["Asset ref", equipment.get("asset_ref") or "—"],
        ["Warranty / SW until", equipment.get("warranty_until") or "—"],
    ]
    equipment_table = Table(
        [[_esc(k), _esc(v)] for k, v in equipment_rows], colWidths=[38 * mm, 132 * mm]
    )
    equipment_table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    elements.append(Paragraph("Equipment", h2))
    elements.append(equipment_table)

    elements.append(Paragraph("Problem reported", h2))
    elements.append(Paragraph(_dash(visit.get("problem")), body))

    elements.append(Paragraph("Observations / checklist", h2))
    checklist = visit.get("checklist") or []
    if checklist:
        items = "".join(f"<li>{_esc(item)}</li>" for item in checklist)
        elements.append(Paragraph(f"<ul>{items}</ul>", body))
    else:
        elements.append(Paragraph("—", body))

    elements.append(Paragraph("Action taken", h2))
    elements.append(Paragraph(_dash(visit.get("action_notes")), body))

    elements.append(Paragraph("Parts used", h2))
    materials = data.get("materials") or []
    if materials:
        rows = [
            [
                Paragraph("#", cell_h),
                Paragraph("Part", cell_h),
                Paragraph("Type", cell_h),
                Paragraph("Qty", cell_h),
                Paragraph("Location", cell_h),
                Paragraph("Status", cell_h),
            ]
        ]
        for index, material in enumerate(materials, start=1):
            label = material.get("material_code") or material.get("material_id") or "—"
            if material.get("material_name"):
                label = f"{label} — {material['material_name']}"
            rows.append(
                [
                    str(index),
                    _esc(label),
                    _esc(material.get("transaction_type") or "—"),
                    _esc(material.get("quantity")),
                    _esc(material.get("stock_location") or "—"),
                    _esc(material.get("status") or "—"),
                ]
            )
        parts_table = Table(
            rows, colWidths=[10 * mm, 62 * mm, 28 * mm, 18 * mm, 28 * mm, 24 * mm], repeatRows=1
        )
        parts_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#374151")),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#9CA3AF")),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
        elements.append(parts_table)
    else:
        elements.append(Paragraph("No parts recorded for this visit.", body))

    verification = data.get("verification") or {}
    elements.append(Paragraph("Customer verification", h2))
    elements.append(
        Paragraph(
            f"Status: {_dash(verification.get('status'))}"
            + (f" at {_esc(verification['verified_at'])}" if verification.get("verified_at") else ""),
            body,
        )
    )

    elements.append(Spacer(1, 8 * mm))
    sign_table = Table(
        [
            ["Customer signature", Paragraph(_dash(signature.get("name")), body)],
            ["Method / reference", Paragraph(_dash(signature.get("reference")), body)],
            ["Company signatory", Paragraph("Authorised signatory (stamp)", body)],
        ],
        colWidths=[45 * mm, 125 * mm],
    )
    sign_table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LINEABOVE", (0, 1), (-1, 1), 0.4, colors.HexColor("#9CA3AF")),
                ("LINEABOVE", (0, 2), (-1, 2), 0.4, colors.HexColor("#9CA3AF")),
            ]
        )
    )
    elements.append(sign_table)
    elements.append(Spacer(1, 4 * mm))
    elements.append(
        Paragraph(
            f"Generated from template {TEMPLATE_VERSION}. Customer verification by six-digit code is evidence of acceptance, not a legally valid e-signature.",
            small,
        )
    )

    doc.build(elements, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()
