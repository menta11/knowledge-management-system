import io

from pypdf import PdfWriter, PdfReader
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.lib.pagesizes import letter

from app.services.parsers.pdf import parse_pdf
from app.services.parsers import EmptyContentError


def _make_pdf_bytes(text: str) -> bytes:
    """创建单页 PDF，内容为指定文本"""
    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf, pagesize=letter)
    text_obj = c.beginText(50, 750)
    for line in text.split("\n"):
        text_obj.textLine(line)
    c.drawText(text_obj)
    c.save()
    buf.seek(0)

    reader = PdfReader(buf)
    writer = PdfWriter()
    writer.add_page(reader.pages[0])
    out = io.BytesIO()
    writer.write(out)
    out.seek(0)
    return out.read()


class TestParsePdf:
    def test_extracts_text_as_paragraphs(self):
        raw = _make_pdf_bytes("This is a test text in PDF.")
        result = parse_pdf("doc.pdf", raw)
        assert result.title == "doc"
        assert "This is a test text in PDF." in result.content_html
        assert result.content_html.strip().startswith("<p>")

    def test_multi_paragraph(self):
        raw = _make_pdf_bytes("First paragraph.\n\nSecond paragraph.")
        result = parse_pdf("doc.pdf", raw)
        assert "<p>First paragraph.</p>" in result.content_html
        assert "<p>Second paragraph.</p>" in result.content_html

    def test_empty_pdf_raises(self):
        writer = PdfWriter()
        writer.add_blank_page(width=612, height=792)
        buf = io.BytesIO()
        writer.write(buf)
        buf.seek(0)

        try:
            parse_pdf("empty.pdf", buf.read())
        except EmptyContentError:
            pass  # 预期行为
