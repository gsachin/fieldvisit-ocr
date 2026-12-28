"""GST quotation PDF renderer (MOD-04 Slice B, TRD-13).

Field layout follows BRD Appendix J as superseded by the D-03 approved
template when finance signs it: swap this module's layout/fields then and
bump TEMPLATE_VERSION; already-issued PDFs keep the version stamped in
their metadata and in the quotations row. All money is integer paise,
formatted Indian-style here at render time only.
"""
from __future__ import annotations

import io
from decimal import Decimal
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

TEMPLATE_VERSION = "quotation-v2-2026-12-28"


def _indian_group(number: int) -> str:
    """Format an integer with Indian digit grouping (1,23,45,678)."""
    digits = str(abs(number))
    if len(digits) <= 3:
        return digits
    head, tail = digits[:-3], digits[-3:]
    groups: list[str] = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return ",".join(groups + [tail])


def format_paise(paise: Any) -> str:
    value = int(paise)
    sign = "-" if value < 0 else ""
    rupees, rem = divmod(abs(value), 100)
    return f"{sign}{_indian_group(rupees)}.{rem:02d}"


def _quantity(value: Any) -> str:
    dec = Decimal(str(value))
    return format(dec.normalize(), "f") if dec == dec.to_integral() else format(dec.normalize(), "f")


def _esc(value: Any) -> str:
    return escape("" if value is None else str(value))


def render_quotation_pdf(data: dict[str, Any]) -> bytes:
    buffer = io.BytesIO()
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("q-title", parent=styles["Title"], fontSize=18, spaceAfter=2 * mm)
    h2 = ParagraphStyle("q-h2", parent=styles["Heading2"], fontSize=11, spaceBefore=4 * mm, spaceAfter=2 * mm)
    body = ParagraphStyle("q-body", parent=styles["BodyText"], fontSize=9, leading=12)
    small = ParagraphStyle("q-small", parent=body, fontSize=8, textColor=colors.HexColor("#555555"))
    cell = ParagraphStyle("q-cell", parent=body, fontSize=8.5, leading=11)
    cell_r = ParagraphStyle("q-cell-r", parent=cell, alignment=2)
    cell_h = ParagraphStyle("q-cell-h", parent=cell, textColor=colors.white, alignment=1)

    quotation = data.get("quotation") or {}
    seller = data.get("seller") or {}
    buyer = data.get("buyer") or {}
    totals = data.get("totals") or {}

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
        title=f"Quotation {quotation.get('number') or ''}".strip(),
        author=str(seller.get("legal_name") or ""),
        subject=f"GST Quotation {quotation.get('number') or ''} ({TEMPLATE_VERSION})",
    )
    elements: list[Any] = []

    seller_lines = [
        f"<b>{_esc(seller.get('legal_name') or 'Anita Medical Systems')}</b>",
    ]
    if seller.get("address"):
        seller_lines.append(_esc(seller["address"]))
    if seller.get("gstin"):
        seller_lines.append(f"GSTIN: {_esc(seller['gstin'])}")
    elements.append(Paragraph("<br/>".join(seller_lines), body))
    elements.append(Spacer(1, 4 * mm))
    elements.append(Paragraph("QUOTATION", title_style))

    meta = [
        [_esc("Quotation No."), _esc(quotation.get("number") or "DRAFT")],
        [_esc("Issue date"), _esc(quotation.get("issued_at") or "")],
        [_esc("Valid until"), _esc(quotation.get("valid_until") or "")],
        [_esc("Ticket"), _esc(quotation.get("ticket_code") or "")],
        [_esc("CRM ID"), _esc(quotation.get("crm_id") or "")],
        [_esc("Engineer"), _esc(quotation.get("engineer_name") or "")],
        [_esc("Place of supply"), _esc(quotation.get("place_of_supply") or "")],
    ]
    meta_table = Table(meta, colWidths=[38 * mm, 132 * mm])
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

    buyer_lines = [f"<b>{_esc(buyer.get('centre_name') or '')}</b>"]
    for line in buyer.get("address_lines") or []:
        buyer_lines.append(_esc(line))
    if buyer.get("gstin"):
        buyer_lines.append(f"GSTIN: {_esc(buyer['gstin'])}")
    elements.append(Paragraph("Billed to", h2))
    elements.append(Paragraph("<br/>".join(buyer_lines), body))

    header = [
        Paragraph("#", cell_h),
        Paragraph("Description", cell_h),
        Paragraph("HSN/SAC", cell_h),
        Paragraph("Qty", cell_h),
        Paragraph("Rate", cell_h),
        Paragraph("Discount", cell_h),
        Paragraph("Taxable", cell_h),
        Paragraph("GST %", cell_h),
        Paragraph("Tax", cell_h),
        Paragraph("Total", cell_h),
    ]
    rows = [header]
    for line in data.get("lines") or []:
        rows.append(
            [
                Paragraph(str(line.get("line_no", "")), cell_r),
                Paragraph(
                    f"{_esc(line.get('description'))}"
                    + (f"<br/>({_esc(line.get('unit'))})" if line.get("unit") else ""),
                    cell,
                ),
                Paragraph(_esc(line.get("hsn_sac") or "-"), cell_r),
                Paragraph(_quantity(line.get("quantity", 0)), cell_r),
                Paragraph(format_paise(line.get("rate_paise", 0)), cell_r),
                Paragraph(format_paise(line.get("discount_paise", 0)), cell_r),
                Paragraph(format_paise(line.get("taxable_paise", 0)), cell_r),
                Paragraph(_quantity(Decimal(line.get("gst_rate_bp", 0)) / 100), cell_r),
                Paragraph(format_paise(line.get("tax_paise", 0)), cell_r),
                Paragraph(
                    format_paise(
                        int(line.get("taxable_paise", 0) or 0) + int(line.get("tax_paise", 0) or 0)
                    ),
                    cell_r,
                ),
            ]
        )
    lines_table = Table(
        rows,
        colWidths=[8 * mm, 42 * mm, 16 * mm, 12 * mm, 20 * mm, 18 * mm, 20 * mm, 12 * mm, 18 * mm, 20 * mm],
        repeatRows=1,
    )
    lines_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#374151")),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#9CA3AF")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    elements.append(Paragraph("Items", h2))
    elements.append(lines_table)

    summary_rows = [
        ["Subtotal", format_paise(totals.get("subtotal_paise", 0))],
        ["Discount", format_paise(totals.get("discount_paise", 0))],
        ["Taxable value", format_paise(totals.get("taxable_paise", 0))],
    ]
    if int(totals.get("igst_paise", 0) or 0):
        summary_rows.append(["IGST", format_paise(totals.get("igst_paise", 0))])
    else:
        summary_rows.append(["CGST", format_paise(totals.get("cgst_paise", 0))])
        summary_rows.append(["SGST", format_paise(totals.get("sgst_paise", 0))])
    summary_rows.append(["Total tax", format_paise(totals.get("tax_paise", 0))])
    # T14/D6: contingency is its own line, outside the GST base.
    if int(totals.get("contingency_paise", 0) or 0):
        summary_rows.append(
            ["Contingency", format_paise(totals.get("contingency_paise", 0))]
        )
    summary_rows.append(
        [
            "Grand total (INR)",
            format_paise(
                totals.get("grand_total_paise", totals.get("total_paise", 0))
            ),
        ]
    )
    summary_table = Table(summary_rows, colWidths=[55 * mm, 35 * mm])
    summary_table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica"),
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("LINEABOVE", (0, -1), (-1, -1), 0.8, colors.black),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    # Right-align summary block within the page width via a 2-col outer table.
    outer = Table([[None, summary_table]], colWidths=[80 * mm, 90 * mm])
    outer.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
    elements.append(Spacer(1, 3 * mm))
    elements.append(outer)

    elements.append(Paragraph("Amount in words", h2))
    elements.append(Paragraph(_esc(totals.get("amount_words") or ""), body))

    if quotation.get("terms"):
        elements.append(Paragraph("Terms", h2))
        elements.append(Paragraph(_esc(quotation["terms"]).replace("\n", "<br/>"), body))

    elements.append(Spacer(1, 10 * mm))
    sign_table = Table(
        [["", _esc(seller.get("legal_name") or "")], ["Authorised Signatory", "(signature)"]],
        colWidths=[120 * mm, 50 * mm],
    )
    sign_table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("LINEABOVE", (1, 1), (1, 1), 0.6, colors.black),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    elements.append(sign_table)
    elements.append(Spacer(1, 4 * mm))
    elements.append(
        Paragraph(f"Generated from template {TEMPLATE_VERSION}. This quotation is valid until the date shown above.", small)
    )

    doc.build(elements, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()
