"""PDF 文档解析器 — .pdf"""

import io
import os

from pypdf import PdfReader

from app.services.parsers import (
    ParsedDocument, _register, EmptyContentError,
)


@_register(["pdf"])
def parse_pdf(filename: str, raw: bytes) -> ParsedDocument:
    reader = PdfReader(io.BytesIO(raw))
    pages_text = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            pages_text.append(text.strip())

    full_text = "\n\n".join(pages_text).strip()
    if not full_text:
        raise EmptyContentError()

    paragraphs = [p.strip() for p in full_text.split("\n\n") if p.strip()]
    if len(paragraphs) == 1 and "\n" in full_text:
        paragraphs = [p.strip() for p in full_text.split("\n") if p.strip()]

    html_parts = [f"<p>{_escape_html(p)}</p>" for p in paragraphs if p]
    if not html_parts:
        html_parts = ["<p></p>"]

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"

    return ParsedDocument(title=title, content_html="\n".join(html_parts))


def _escape_html(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
