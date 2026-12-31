"""Generic Markdown-to-DOCX builder for User_Manual documents.

Usage:
    python User_Manual/scripts/md_to_docx.py <input.md> <output.docx> "<header text>" "<footer prefix>"
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Emu, Inches, Pt, RGBColor
from PIL import Image

BASE = Path(__file__).resolve().parents[2]
IMG_CACHE = BASE / "User_Manual" / "scripts" / "_build_img_generic"
IMG_CACHE.mkdir(parents=True, exist_ok=True)

TEAL = RGBColor(0x0F, 0x5B, 0x4E)
TEAL_DARK = RGBColor(0x0B, 0x3F, 0x37)
GREY = RGBColor(0x55, 0x5F, 0x66)
LIGHT_TEAL = "E8F3EF"
LIGHT_GREY = "F2F4F5"
CONTENT_WIDTH_IN = 6.7

TOKEN_RE = re.compile(r"(\*\*.+?\*\*|`[^`]*`|\*[^*\n]+\*)")


def add_inline(paragraph, text: str, *, size: float | None = None, bold: bool = False, color: RGBColor | None = None):
    for token in TOKEN_RE.split(text):
        if not token:
            continue
        if token.startswith("**") and token.endswith("**") and len(token) > 4:
            run = paragraph.add_run(token[2:-2]); run.bold = True
        elif token.startswith("`") and token.endswith("`") and len(token) > 2:
            run = paragraph.add_run(token[1:-1])
            run.font.name = "Consolas"
            run.font.size = Pt((size or 10.5) - 1.2)
            if color is None:
                run.font.color.rgb = RGBColor(0x7A, 0x2E, 0x2E)
        elif token.startswith("*") and token.endswith("*") and len(token) > 2:
            run = paragraph.add_run(token[1:-1]); run.italic = True
        else:
            run = paragraph.add_run(token)
        if bold:
            run.bold = True
        if size and run.font.name != "Consolas":
            run.font.size = Pt(size)
        if color is not None and run.font.name != "Consolas":
            run.font.color.rgb = color


def shade(el, fill: str):
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    if hasattr(el, "_tc"):
        el._tc.get_or_add_tcPr().append(shd)
    else:
        el._p.get_or_add_pPr().append(shd)


def set_cell_margins(cell, top=60, start=90, bottom=60, end=90):
    tcPr = cell._tc.get_or_add_tcPr()
    mar = OxmlElement("w:tcMar")
    for tag, val in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        e = OxmlElement(f"w:{tag}"); e.set(qn("w:w"), str(val)); e.set(qn("w:type"), "dxa"); mar.append(e)
    tcPr.append(mar)


def add_header_footer(section, header_text: str, footer_prefix: str):
    hp = section.header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    hr = hp.add_run(header_text); hr.font.size = Pt(8); hr.font.color.rgb = GREY

    fp = section.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = fp.add_run(footer_prefix + "   ·   Page ")
    r.font.size = Pt(8.5); r.font.color.rgb = GREY
    for instr, suffix in (("PAGE", " of "), ("NUMPAGES", "")):
        fld = OxmlElement("w:fldSimple"); fld.set(qn("w:instr"), instr)
        rr = OxmlElement("w:r"); tt = OxmlElement("w:t"); tt.text = "1"; rr.append(tt); fld.append(rr)
        fp._p.append(fld)
        if suffix:
            rs = fp.add_run(suffix); rs.font.size = Pt(8.5); rs.font.color.rgb = GREY


def is_table_sep(line: str) -> bool:
    return bool(re.match(r"^\|[\s:|-]+\|$", line.strip()))


def split_row(line: str) -> list[str]:
    s = line.strip()
    if s.startswith("|"): s = s[1:]
    if s.endswith("|"): s = s[:-1]
    return [c.strip() for c in s.split("|")]


def add_table(doc, rows):
    ncols = max(len(r) for r in rows)
    table = doc.add_table(rows=len(rows), cols=ncols)
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    font_size = 8.2 if ncols >= 5 else 8.8 if ncols == 4 else 9.3
    for ri, row in enumerate(rows):
        for ci in range(ncols):
            val = row[ci] if ci < len(row) else ""
            cell = table.cell(ri, ci)
            par = cell.paragraphs[0]
            par.paragraph_format.space_after = Pt(1.5)
            par.paragraph_format.space_before = Pt(1)
            if ri == 0:
                shade(cell, "0F5B4E")
                add_inline(par, val, size=font_size, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
            else:
                if ri % 2 == 0:
                    shade(cell, LIGHT_GREY)
                add_inline(par, val, size=font_size)
            set_cell_margins(cell)
    sp = doc.add_paragraph(); sp.paragraph_format.space_after = Pt(2)
    return table


def build(md_path: Path, out_path: Path, header_text: str, footer_prefix: str):
    lines = md_path.read_text(encoding="utf-8").splitlines()
    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Emu(int(8.27 * 914400)); sec.page_height = Emu(int(11.69 * 914400))
    sec.left_margin = sec.right_margin = Inches(0.65)
    sec.top_margin = sec.bottom_margin = Inches(0.6)
    add_header_footer(sec, header_text, footer_prefix)

    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"; normal.font.size = Pt(10.5)
    normal.paragraph_format.space_after = Pt(5); normal.paragraph_format.line_spacing = 1.08
    for name, size, color in (("Heading 1", 20, TEAL), ("Heading 2", 14.5, TEAL_DARK), ("Heading 3", 12, TEAL), ("Heading 4", 11, TEAL_DARK)):
        st = doc.styles[name]
        st.font.name = "Calibri"; st.font.size = Pt(size); st.font.bold = True; st.font.color.rgb = color
        st.paragraph_format.keep_with_next = True
        st.paragraph_format.space_before = Pt(14 if name != "Heading 1" else 4)
        st.paragraph_format.space_after = Pt(6)

    # cover = everything before first '---'
    try:
        cover_end = next(i for i, l in enumerate(lines) if l.strip() == "---")
    except StopIteration:
        cover_end = 0
    cover = lines[:cover_end]

    p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(70)
    r = p.add_run("ANITA MEDICAL"); r.bold = True; r.font.size = Pt(13); r.font.color.rgb = TEAL

    i = 0
    while i < len(cover):
        line = cover[i].rstrip()
        if line.startswith("# "):
            p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(10); p.paragraph_format.space_after = Pt(8)
            run = p.add_run(line[2:]); run.bold = True; run.font.size = Pt(26); run.font.color.rgb = TEAL_DARK
        elif line.startswith("**") and line.endswith("**") and not line.startswith("**Document"):
            p = doc.add_paragraph(); run = p.add_run(line.strip("*"))
            run.font.size = Pt(14.5); run.font.color.rgb = GREY; p.paragraph_format.space_after = Pt(16)
        elif line.startswith("|"):
            rows = []
            while i < len(cover) and cover[i].strip().startswith("|"):
                if not is_table_sep(cover[i]):
                    rows.append(split_row(cover[i]))
                i += 1
            table = doc.add_table(rows=len(rows), cols=2)
            table.alignment = WD_TABLE_ALIGNMENT.CENTER
            for ri, row in enumerate(rows):
                for ci, val in enumerate(row[:2]):
                    cell = table.cell(ri, ci); par = cell.paragraphs[0]
                    par.paragraph_format.space_after = Pt(2)
                    if ri == 0:
                        shade(cell, "0F5B4E")
                        add_inline(par, val, size=9.3, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
                    else:
                        if ri % 2 == 0: shade(cell, LIGHT_GREY)
                        add_inline(par, val, size=9.3, bold=(ci == 0))
                    set_cell_margins(cell)
            i -= 1
        elif line.startswith("> "):
            quote = []
            while i < len(cover) and cover[i].startswith("> "):
                quote.append(cover[i][2:].strip()); i += 1
            p = doc.add_paragraph(); p.paragraph_format.left_indent = Inches(0.1); p.paragraph_format.space_before = Pt(10)
            shade(p, LIGHT_TEAL); add_inline(p, " ".join(quote), size=9.6); i -= 1
        elif line.strip():
            p = doc.add_paragraph(); add_inline(p, line.strip())
        i += 1

    # contents page
    doc.add_page_break()
    p = doc.add_paragraph(); r = p.add_run("Contents"); r.bold = True; r.font.size = Pt(18); r.font.color.rgb = TEAL
    p.paragraph_format.space_after = Pt(10)
    body_start = cover_end + 1
    for line in lines[body_start:]:
        if line.startswith("## "):
            cp = doc.add_paragraph(); cp.paragraph_format.space_after = Pt(2); cp.paragraph_format.space_before = Pt(3)
            run = cp.add_run(line[3:].strip()); run.font.size = Pt(10.3); run.font.color.rgb = TEAL_DARK; run.bold = True
        elif line.startswith("### "):
            cp = doc.add_paragraph(); cp.paragraph_format.space_after = Pt(1); cp.paragraph_format.left_indent = Inches(0.3)
            run = cp.add_run(line[4:].strip()); run.font.size = Pt(9.4); run.font.color.rgb = GREY

    # body
    i = body_start
    in_code = False
    code_buf: list[str] = []

    def add_code_block(buf):
        p = doc.add_paragraph(); p.paragraph_format.left_indent = Inches(0.15); shade(p, "F4F6F8")
        for idx, cl in enumerate(buf):
            run = p.add_run(cl); run.font.name = "Consolas"; run.font.size = Pt(8.5)
            if idx < len(buf) - 1: run.add_break()
        p.paragraph_format.space_before = Pt(4); p.paragraph_format.space_after = Pt(6)

    while i < len(lines):
        line = lines[i].rstrip()
        if line.strip().startswith("```"):
            if in_code:
                add_code_block(code_buf); code_buf = []; in_code = False
            else:
                in_code = True
            i += 1; continue
        if in_code:
            code_buf.append(lines[i]); i += 1; continue
        if not line.strip() or line.strip() == "---":
            i += 1; continue
        if line.startswith("#### "):
            p = doc.add_paragraph(style="Heading 4"); add_inline(p, line[5:], size=11, bold=True, color=TEAL_DARK); i += 1; continue
        if line.startswith("### "):
            p = doc.add_paragraph(style="Heading 3"); add_inline(p, line[4:], size=12, bold=True, color=TEAL); i += 1; continue
        if line.startswith("## "):
            p = doc.add_paragraph(style="Heading 2"); add_inline(p, line[3:], size=14.5, bold=True, color=TEAL_DARK); i += 1; continue
        if line.startswith("# "):
            p = doc.add_paragraph(style="Heading 1"); add_inline(p, line[2:], size=20, bold=True, color=TEAL); i += 1; continue
        if line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                if not is_table_sep(lines[i]):
                    rows.append(split_row(lines[i]))
                i += 1
            add_table(doc, rows); continue
        if line.startswith("!["):
            m = re.match(r"!\[(.*?)\]\((.*?)\)", line)
            if m:
                alt, rel = m.group(1), m.group(2)
                src = BASE / rel
                with Image.open(src) as im:
                    im = im.convert("RGB"); w, h = im.size
                    target_w = 540 if h > w else 1400
                    if w > target_w: im = im.resize((target_w, int(h * target_w / w)), Image.LANCZOS)
                    dst = IMG_CACHE / (src.stem + ".jpg"); im.save(dst, "JPEG", quality=84, optimize=True)
                    portrait = h > w
                p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p.add_run().add_picture(str(dst), width=Inches(2.7 if portrait else CONTENT_WIDTH_IN))
                cap = doc.add_paragraph(); cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                cr = cap.add_run(alt); cr.italic = True; cr.font.size = Pt(8.5); cr.font.color.rgb = GREY
                i += 1; continue
        if line.startswith("> "):
            quote = []
            while i < len(lines) and lines[i].startswith("> "):
                quote.append(lines[i][2:].strip()); i += 1
            p = doc.add_paragraph(); p.paragraph_format.left_indent = Inches(0.08)
            p.paragraph_format.space_before = Pt(4); p.paragraph_format.space_after = Pt(8)
            shade(p, LIGHT_TEAL); add_inline(p, " ".join(quote), size=9.6); continue
        if line.startswith("- "):
            p = doc.add_paragraph(style="List Bullet"); p.paragraph_format.space_after = Pt(2.5)
            add_inline(p, line[2:].strip()); i += 1; continue
        num = re.match(r"^(\d+)\.\s+(.*)$", line)
        if num:
            p = doc.add_paragraph(); p.paragraph_format.left_indent = Inches(0.32)
            p.paragraph_format.first_line_indent = Inches(-0.22); p.paragraph_format.space_after = Pt(2.5)
            run = p.add_run(f"{num.group(1)}.\t"); run.font.size = Pt(10.5)
            add_inline(p, num.group(2).strip()); i += 1; continue
        p = doc.add_paragraph(); add_inline(p, line.strip()); i += 1

    if code_buf:
        add_code_block(code_buf)

    title_line = next((l[2:].strip() for l in lines if l.startswith("# ")), md_path.stem)
    doc.core_properties.title = title_line
    doc.core_properties.subject = "Anita Field Service — User Manual supporting document"
    doc.core_properties.author = "Anita Field Service documentation team"
    doc.core_properties.comments = "Generated from the live application review."
    doc.save(out_path)
    print("WROTE", out_path, round(out_path.stat().st_size / 1024, 1), "KB")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("md")
    ap.add_argument("docx")
    ap.add_argument("header")
    ap.add_argument("footer")
    a = ap.parse_args()
    build(Path(a.md), Path(a.docx), a.header, a.footer)
