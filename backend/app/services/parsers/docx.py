"""Word 文档解析器 — .docx"""

import io
import os

from docx import Document as DocxDocument

from app.services.parsers import ParsedDocument, _register


@_register(["docx"])
def parse_docx(filename: str, raw: bytes) -> ParsedDocument:
    doc = DocxDocument(io.BytesIO(raw))

    parts = []
    for p in doc.paragraphs:
        text = _escape_html(p.text.strip())
        if not text:
            continue
        style = p.style.name if p.style else ""
        if style.startswith("Heading 1") or style == "Heading 1":
            parts.append(f"<h1>{text}</h1>")
        elif style.startswith("Heading 2") or style == "Heading 2":
            parts.append(f"<h2>{text}</h2>")
        elif style.startswith("Heading 3") or style == "Heading 3":
            parts.append(f"<h3>{text}</h3>")
        else:
            parts.append(f"<p>{text}</p>")

    if not parts:
        parts = ["<p></p>"]

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"

    return ParsedDocument(title=title, content_html="\n".join(parts))


def _escape_html(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
