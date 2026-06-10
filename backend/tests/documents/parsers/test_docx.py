import io

from docx import Document as DocxDocument

from app.services.parsers.docx import parse_docx


def _make_docx_bytes(paragraphs: list[tuple[str | None, str]]) -> bytes:
    doc = DocxDocument()
    for style, text in paragraphs:
        p = doc.add_paragraph(text)
        if style:
            p.style = doc.styles[style]
    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)
    return buf.read()


class TestParseDocx:
    def test_heading_and_body(self):
        raw = _make_docx_bytes([
            ("Heading 1", "项目报告"),
            (None, "这是正文第一段。"),
            ("Heading 2", "详细分析"),
            (None, "详细分析的内容。"),
        ])
        result = parse_docx("report.docx", raw)
        assert result.title == "report"
        assert "<h1>项目报告</h1>" in result.content_html
        assert "<p>这是正文第一段。</p>" in result.content_html
        assert "<h2>详细分析</h2>" in result.content_html

    def test_empty_docx(self):
        raw = _make_docx_bytes([])
        result = parse_docx("empty.docx", raw)
        assert result.title == "empty"

    def test_html_escape_in_text(self):
        raw = _make_docx_bytes([(None, "use <div> and &amp;")])
        result = parse_docx("test.docx", raw)
        assert "&lt;div&gt;" in result.content_html
        assert "&amp;amp;" in result.content_html
