"""Build the formatted Word manual from the Markdown source.

Usage (from repo root):
    python User_Manual/scripts/build_docx.py
Output:
    User_Manual/Anita_Field_Service_User_Manual_and_SOP_v1.0.docx
"""
from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor, Emu
from PIL import Image

BASE = Path(__file__).resolve().parents[1]
MD_PATH = BASE / "Anita_Field_Service_User_Manual_and_SOP_v1.0.md"
OUT_PATH = BASE / "Anita_Field_Service_User_Manual_and_SOP_v1.0.docx"
IMG_CACHE = BASE / "scripts" / "_build_img"
IMG_CACHE.mkdir(parents=True, exist_ok=True)

TEAL = RGBColor(0x0F, 0x5B, 0x4E)
TEAL_DARK = RGBColor(0x0B, 0x3F, 0x37)
GREY = RGBColor(0x55, 0x5F, 0x66)
LIGHT_TEAL = "E8F3EF"
LIGHT_GREY = "F2F4F5"
CODE_BG = "F4F6F8"

CONTENT_WIDTH_IN = 6.7  # A4 with 0.65in margins


# ---------------------------------------------------------------------------
# inline markdown → runs
# ---------------------------------------------------------------------------
TOKEN_RE = re.compile(r"(\*\*.+?\*\*|`[^`]*`|\*[^*\n]+\*)")


def add_inline(paragraph, text: str, *, size: float | None = None, bold: bool = False, color: RGBColor | None = None):
    for token in TOKEN_RE.split(text):
        if not token:
            continue
        if token.startswith("**") and token.endswith("**") and len(token) > 4:
            run = paragraph.add_run(token[2:-2])
            run.bold = True
        elif token.startswith("`") and token.endswith("`") and len(token) > 2:
            run = paragraph.add_run(token[1:-1])
            run.font.name = "Consolas"
            run.font.size = Pt((size or 10.5) - 1.2)
            if color is None:
                run.font.color.rgb = RGBColor(0x7A, 0x2E, 0x2E)
        elif token.startswith("*") and token.endswith("*") and len(token) > 2:
            run = paragraph.add_run(token[1:-1])
            run.italic = True
        else:
            run = paragraph.add_run(token)
        if bold:
            run.bold = True
        if size and run.font.name != "Consolas":
            run.font.size = Pt(size)
        if color is not None and run.font.name != "Consolas":
            run.font.color.rgb = color


def shade(cell_or_par, fill: str):
    el = cell_or_par._tc if hasattr(cell_or_par, "_tc") else cell_or_par._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    if hasattr(cell_or_par, "_tc"):
        el.get_or_add_tcPr().append(shd)
    else:
        el.append(shd)


def set_cell_margins(cell, top=60, start=90, bottom=60, end=90):
    tcPr = cell._tc.get_or_add_tcPr()
    mar = OxmlElement("w:tcMar")
    for tag, val in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        el = OxmlElement(f"w:{tag}")
        el.set(qn("w:w"), str(val))
        el.set(qn("w:type"), "dxa")
        mar.append(el)
    tcPr.append(mar)


def add_page_number_footer(section):
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("Anita Field Service — User Manual & SOP v1.0   ·   Page ")
    run.font.size = Pt(8.5)
    run.font.color.rgb = GREY
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    r = OxmlElement("w:r")
    t = OxmlElement("w:t")
    t.text = "1"
    r.append(t)
    fld.append(r)
    p._p.append(fld)
    run2 = p.add_run(" of ")
    run2.font.size = Pt(8.5)
    run2.font.color.rgb = GREY
    fld2 = OxmlElement("w:fldSimple")
    fld2.set(qn("w:instr"), "NUMPAGES")
    r2 = OxmlElement("w:r")
    t2 = OxmlElement("w:t")
    t2.text = "1"
    r2.append(t2)
    fld2.append(r2)
    p._p.append(fld2)

    header = section.header
    hp = header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    hr = hp.add_run("Anita Field Service · User Manual & SOP · Web + Android · v1.0")
    hr.font.size = Pt(8)
    hr.font.color.rgb = GREY


# ---------------------------------------------------------------------------
# image preparation
# ---------------------------------------------------------------------------
def prepare_image(rel_path: str) -> tuple[Path, float, float]:
    src = BASE / rel_path
    if not src.exists():
        raise FileNotFoundError(src)
    with Image.open(src) as im:
        im = im.convert("RGB")
        w, h = im.size
        portrait = h > w
        target_w = 540 if portrait else 1400
        if w > target_w:
            im = im.resize((target_w, int(h * target_w / w)), Image.LANCZOS)
        dst = IMG_CACHE / (src.stem + ".jpg")
        im.save(dst, "JPEG", quality=84, optimize=True)
        return dst, im.size[0], im.size[1]


# ---------------------------------------------------------------------------
# parsing helpers
# ---------------------------------------------------------------------------
def is_table_sep(line: str) -> bool:
    return bool(re.match(r"^\|[\s:|-]+\|$", line.strip()))


def split_table_row(line: str) -> list[str]:
    stripped = line.strip()
    if stripped.startswith("|"):
        stripped = stripped[1:]
    if stripped.endswith("|"):
        stripped = stripped[:-1]
    return [c.strip() for c in stripped.split("|")]


# ---------------------------------------------------------------------------
# document builder
# ---------------------------------------------------------------------------
def build():
    md_lines = MD_PATH.read_text(encoding="utf-8").splitlines()

    doc = Document()
    # page setup
    sec = doc.sections[0]
    sec.page_width = Emu(int(8.27 * 914400))
    sec.page_height = Emu(int(11.69 * 914400))
    sec.left_margin = sec.right_margin = Inches(0.65)
    sec.top_margin = Inches(0.6)
    sec.bottom_margin = Inches(0.6)
    add_page_number_footer(sec)

    # base styles
    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(10.5)
    normal.paragraph_format.space_after = Pt(5)
    normal.paragraph_format.line_spacing = 1.08
    for name, size, color in (("Heading 1", 20, TEAL), ("Heading 2", 15, TEAL_DARK), ("Heading 3", 12.5, TEAL), ("Heading 4", 11, TEAL_DARK)):
        st = styles[name]
        st.font.name = "Calibri"
        st.font.size = Pt(size)
        st.font.bold = True
        st.font.color.rgb = color
        st.paragraph_format.keep_with_next = True
        st.paragraph_format.space_before = Pt(14 if name != "Heading 1" else 4)
        st.paragraph_format.space_after = Pt(6)

    # collect headings for contents
    headings = []
    for i, line in enumerate(md_lines):
        if line.startswith("# ") and not line.startswith("# Anita Field Service"):
            headings.append((1, line[2:].strip()))
        elif line.startswith("## "):
            headings.append((2, line[3:].strip()))

    # ------------- COVER + PRELUDE -------------
    first_part_idx = next(i for i, l in enumerate(md_lines) if l.startswith("# Part "))
    cover = md_lines[:first_part_idx]

    # brand
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(90)
    r = p.add_run("ANITA MEDICAL")
    r.bold = True
    r.font.size = Pt(13)
    r.font.color.rgb = TEAL

    title_done = False
    i = 0
    while i < len(cover):
        line = cover[i].rstrip()
        if line.startswith("# "):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(10)
            p.paragraph_format.space_after = Pt(8)
            run = p.add_run(line[2:])
            run.bold = True
            run.font.size = Pt(27)
            run.font.color.rgb = TEAL_DARK
            title_done = True
        elif line.startswith("**") and line.endswith("**") and not line.startswith("**Document"):
            p = doc.add_paragraph()
            r = p.add_run(line.strip("*"))
            r.font.size = Pt(15)
            r.font.color.rgb = GREY
            r.bold = False
            p.paragraph_format.space_after = Pt(16)
        elif line.startswith("|"):
            rows = []
            while i < len(cover) and cover[i].strip().startswith("|"):
                if not is_table_sep(cover[i]):
                    rows.append(split_table_row(cover[i]))
                i += 1
            table = doc.add_table(rows=len(rows), cols=2)
            table.alignment = WD_TABLE_ALIGNMENT.CENTER
            table.autofit = True
            for ri, row in enumerate(rows):
                for ci, val in enumerate(row[:2]):
                    cell = table.cell(ri, ci)
                    cell.text = ""
                    par = cell.paragraphs[0]
                    par.paragraph_format.space_after = Pt(2)
                    if ri == 0:
                        shade(cell, "0F5B4E")
                        add_inline(par, val, size=9.5, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
                    else:
                        if ri % 2 == 0:
                            shade(cell, LIGHT_GREY)
                        add_inline(par, val, size=9.5, bold=(ci == 0))
                    set_cell_margins(cell)
            i -= 1
        elif line.startswith("> "):
            quote = []
            while i < len(cover) and cover[i].startswith("> "):
                quote.append(cover[i][2:].strip())
                i += 1
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(12)
            p.paragraph_format.left_indent = Inches(0.1)
            shade(p, LIGHT_TEAL)
            add_inline(p, " ".join(quote), size=9.5)
            i -= 1
        elif line.strip() == "---":
            pass
        elif line.strip():
            p = doc.add_paragraph()
            add_inline(p, line.strip())
        i += 1

    # contents page
    doc.add_page_break()
    p = doc.add_paragraph()
    r = p.add_run("Contents")
    r.bold = True
    r.font.size = Pt(18)
    r.font.color.rgb = TEAL
    p.paragraph_format.space_after = Pt(10)
    for level, text in headings:
        cp = doc.add_paragraph()
        cp.paragraph_format.space_after = Pt(1.5)
        cp.paragraph_format.left_indent = Inches(0 if level == 1 else 0.28)
        run = cp.add_run(text)
        run.font.size = Pt(10.5 if level == 1 else 9.8)
        run.bold = level == 1
        if level == 1:
            cp.paragraph_format.space_before = Pt(7)
            run.font.color.rgb = TEAL_DARK
        else:
            run.font.color.rgb = GREY

    # ------------- BODY -------------
    i = first_part_idx
    in_code = False
    code_buf: list[str] = []

    def add_code_block(lines):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.15)
        shade(p, CODE_BG)
        for idx, cl in enumerate(lines):
            run = p.add_run(cl)
            run.font.name = "Consolas"
            run.font.size = Pt(8.5)
            if idx < len(lines) - 1:
                run.add_break()
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(6)

    while i < len(md_lines):
        raw = md_lines[i]
        line = raw.rstrip()

        if line.strip().startswith("```"):
            if in_code:
                add_code_block(code_buf)
                code_buf = []
                in_code = False
            else:
                in_code = True
            i += 1
            continue
        if in_code:
            code_buf.append(raw)
            i += 1
            continue

        if not line.strip():
            i += 1
            continue

        if line.startswith("# ") and line[2:].startswith("Part "):
            p = doc.add_paragraph(style="Heading 1")
            p.paragraph_format.page_break_before = True
            add_inline(p, line[2:], size=20, bold=True, color=TEAL)
            i += 1
            continue

        if line.startswith("## "):
            p = doc.add_paragraph(style="Heading 2")
            if line[3:].startswith("Appendix "):
                p.paragraph_format.page_break_before = True
            add_inline(p, line[3:], size=15, bold=True, color=TEAL_DARK)
            i += 1
            continue

        if line.startswith("### "):
            p = doc.add_paragraph(style="Heading 3")
            add_inline(p, line[4:], size=12.5, bold=True, color=TEAL)
            i += 1
            continue

        if line.startswith("#### "):
            p = doc.add_paragraph(style="Heading 4")
            add_inline(p, line[5:], size=11, bold=True, color=TEAL_DARK)
            i += 1
            continue

        if line.strip() == "---":
            i += 1
            continue

        if line.startswith("|"):
            rows = []
            while i < len(md_lines) and md_lines[i].strip().startswith("|"):
                if not is_table_sep(md_lines[i]):
                    rows.append(split_table_row(md_lines[i]))
                i += 1
            ncols = max(len(r) for r in rows)
            table = doc.add_table(rows=len(rows), cols=ncols)
            table.style = "Table Grid"
            table.alignment = WD_TABLE_ALIGNMENT.CENTER
            font_size = 8.6 if ncols >= 6 else 9.2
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
            sp = doc.add_paragraph()
            sp.paragraph_format.space_after = Pt(2)
            sp.paragraph_format.space_before = Pt(0)
            continue

        if line.startswith("!["):
            m = re.match(r"!\[(.*?)\]\((.*?)\)", line)
            if m:
                alt, rel = m.group(1), m.group(2)
                img_path, w, h = prepare_image(rel)
                portrait = h > w
                p = doc.add_paragraph()
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p.paragraph_format.keep_with_next = True
                p.paragraph_format.space_before = Pt(6)
                p.paragraph_format.space_after = Pt(2)
                width_in = 2.7 if portrait else CONTENT_WIDTH_IN
                p.add_run().add_picture(str(img_path), width=Inches(width_in))
                cap = doc.add_paragraph()
                cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                cap.paragraph_format.space_after = Pt(10)
                cr = cap.add_run(alt)
                cr.italic = True
                cr.font.size = Pt(8.5)
                cr.font.color.rgb = GREY
                i += 1
                continue

        if line.startswith("> "):
            quote = []
            while i < len(md_lines) and md_lines[i].startswith("> "):
                quote.append(md_lines[i][2:].strip())
                i += 1
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(0.08)
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(8)
            shade(p, LIGHT_TEAL)
            add_inline(p, " ".join(quote), size=9.6)
            continue

        if line.startswith("- "):
            p = doc.add_paragraph(style="List Bullet")
            p.paragraph_format.space_after = Pt(2.5)
            add_inline(p, line[2:].strip())
            i += 1
            continue

        num = re.match(r"^(\d+)\.\s+(.*)$", line)
        if num:
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(0.32)
            p.paragraph_format.first_line_indent = Inches(-0.22)
            p.paragraph_format.space_after = Pt(2.5)
            run = p.add_run(f"{num.group(1)}.\t")
            run.font.size = Pt(10.5)
            add_inline(p, num.group(2).strip())
            i += 1
            continue

        p = doc.add_paragraph()
        add_inline(p, line.strip())
        i += 1

    if code_buf:
        add_code_block(code_buf)

    doc.core_properties.title = "Anita Field Service — User Manual and SOP (Web + Android)"
    doc.core_properties.subject = "User manual, onboarding and SOP"
    doc.core_properties.author = "Anita Field Service documentation team"
    doc.core_properties.comments = "Generated from the live application; screenshots captured from the local stack."
    doc.save(OUT_PATH)
    print("WROTE", OUT_PATH, round(OUT_PATH.stat().st_size / 1024 / 1024, 2), "MB")
    print("headings", len(headings))


if __name__ == "__main__":
    build()
