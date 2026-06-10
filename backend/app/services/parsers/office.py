"""Office 文档解析器 — .xlsx / .pptx"""

import io
import os

from openpyxl import load_workbook
from pptx import Presentation as PptxPresentation

from app.services.parsers import ParsedDocument, _register


def _escape_html(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


@_register(["xlsx"])
def parse_xlsx(filename: str, raw: bytes) -> ParsedDocument:
    wb = load_workbook(io.BytesIO(raw), read_only=True)
    parts = ["<table>"]
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        for row in ws.iter_rows(values_only=True):
            cells = [_escape_html(str(c)) if c is not None else "" for c in row]
            parts.append("<tr>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>")
    parts.append("</table>")

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"
    return ParsedDocument(title=title, content_html="\n".join(parts))


@_register(["pptx"])
def parse_pptx(filename: str, raw: bytes) -> ParsedDocument:
    prs = PptxPresentation(io.BytesIO(raw))
    parts = []
    for slide in prs.slides:
        for shape in slide.shapes:
            if shape.has_text_frame:
                for para in shape.text_frame.paragraphs:
                    text = para.text.strip()
                    if text:
                        parts.append(f"<p>{_escape_html(text)}</p>")

    if not parts:
        parts = ["<p></p>"]

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"
    return ParsedDocument(title=title, content_html="\n".join(parts))
