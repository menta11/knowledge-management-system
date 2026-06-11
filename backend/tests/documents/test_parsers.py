"""全格式解析器单元测试 — 注册表 + text/docx/pdf/office/html"""

import io

import pytest
from docx import Document as DocxDocument
from openpyxl import Workbook
from pptx import Presentation
from pypdf import PdfWriter, PdfReader

from app.services.parsers import (
    EmptyContentError,
    ParsedDocument,
    UnsupportedFormatError,
    _content_type_for_ext,
    parse,
)
from app.services.parsers.docx import parse_docx
from app.services.parsers.html import parse_html
from app.services.parsers.office import parse_pptx, parse_xlsx
from app.services.parsers.pdf import parse_pdf
from app.services.parsers.text import _escape_html, parse_markdown, parse_text


# ═��════════════════════════════════════════════════════════════════════
# 注册表
# ══════════════════════════════════════════════════════════════════════


class TestParsedDocument:
    def test_create(self):
        doc = ParsedDocument(title="测试", content_html="<p>内容</p>")
        assert doc.title == "测试"
        assert doc.content_html == "<p>内容</p>"


class TestContentTypeForExt:
    @pytest.mark.parametrize("ext,expected", [
        ("md", "markdown"), ("markdown", "markdown"),
        ("txt", "plain_text"),
        ("docx", "docx"),
        ("pdf", "pdf"),
        ("xlsx", "xlsx"),
        ("pptx", "pptx"),
        ("html", "html"), ("htm", "html"),
    ])
    def test_known_extensions(self, ext, expected):
        assert _content_type_for_ext(ext) == expected

    def test_unknown_extension(self):
        assert _content_type_for_ext("xyz") is None


class TestParseDispatch:
    def test_unsupported_format(self):
        with pytest.raises(UnsupportedFormatError) as exc:
            parse("test.xyz", b"content")
        assert "不支持的文件格式" in str(exc.value)
        assert "xyz" in str(exc.value)


# ══════════════════════════════════════════════════════════════════════
# 纯文本解析器
# ══════════════════════════════════════════════════════════════════════


class TestEscapeHTML:
    def test_escapes_special_chars(self):
        assert _escape_html("a < b & c > d") == "a &lt; b &amp; c &gt; d"

    def test_preserves_normal_text(self):
        assert _escape_html("hello world") == "hello world"


class TestParseText:
    def test_simple_paragraphs(self):
        raw = b"Hello\n\nWorld"
        result = parse_text("doc.txt", raw)
        assert result.title == "doc"
        assert "<p>Hello</p>" in result.content_html
        assert "<p>World</p>" in result.content_html

    def test_single_paragraph(self):
        raw = b"Just one line."
        result = parse_text("readme.txt", raw)
        assert "<p>Just one line.</p>" in result.content_html

    def test_utf8_chinese(self):
        raw = "这是中文内容。\n\n第二段。".encode("utf-8")
        result = parse_text("note.txt", raw)
        assert "这是中文内容。" in result.content_html
        assert "第二段。" in result.content_html

    def test_title_from_filename(self):
        result = parse_text("/path/to/my-doc.txt", b"content")
        assert result.title == "my-doc"

    def test_empty_filename_title(self):
        result = parse_text(".txt", b"content")
        assert result.title == ".txt"  # basename of ".txt" = ".txt"


class TestParseMarkdown:
    def test_heading_paragraph_list(self):
        raw = b"# Title\n\nSome **bold** text.\n\n- Item 1\n- Item 2"
        result = parse_markdown("doc.md", raw)
        assert result.title == "doc"
        assert "<h1>Title</h1>" in result.content_html
        assert "<strong>bold</strong>" in result.content_html
        assert "<ul>" in result.content_html
        assert "<li>Item 1</li>" in result.content_html

    def test_code_block(self):
        raw = b"```python\nprint('hello')\n```"
        result = parse_markdown("code.md", raw)
        assert "<code>" in result.content_html
        assert "print" in result.content_html

    def test_empty_markdown(self):
        raw = b""
        result = parse_markdown("empty.md", raw)
        assert result.title == "empty"
        assert result.content_html.strip() == ""

    def test_markdown_chinese(self):
        raw = "## 中文标题\n\n这是一段**重要**的中文内容。".encode("utf-8")
        result = parse_markdown("chinese.md", raw)
        assert "<h2>中文标题</h2>" in result.content_html
        assert "<strong>重要</strong>" in result.content_html


# ══════════════════════════════════════════════════════════════════════
# Word 解析器
# ══════════════════════════════════════════════════════════════════════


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


# ═════════════════════════���════════════════════════════════════════════
# PDF 解析器
# ══════════════════════════════════════════════════════════════════════


def _make_pdf_bytes(text: str) -> bytes:
    """创建单页 PDF，内容为指定文本"""
    from reportlab.pdfgen import canvas as rl_canvas
    from reportlab.lib.pagesizes import letter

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

        with pytest.raises(EmptyContentError):
            parse_pdf("empty.pdf", buf.read())


# ══════════════════════════════════════════════════════════════════════
# Office 解析器（xlsx + pptx）
# ══════════════════════════════════════════════════════════════════════


def _make_xlsx_bytes(rows: list[list[str]]) -> bytes:
    wb = Workbook()
    ws = wb.active
    for row in rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()


def _make_pptx_bytes(slide_texts: list[str]) -> bytes:
    prs = Presentation()
    for text in slide_texts:
        slide = prs.slides.add_slide(prs.slide_layouts[1])
        slide.placeholders[1].text = text
    buf = io.BytesIO()
    prs.save(buf)
    buf.seek(0)
    return buf.read()


class TestParseXlsx:
    def test_simple_table(self):
        raw = _make_xlsx_bytes([
            ["Name", "Age"],
            ["Alice", "30"],
            ["Bob", "25"],
        ])
        result = parse_xlsx("data.xlsx", raw)
        assert result.title == "data"
        assert "<table>" in result.content_html
        assert "<tr><td>Name</td><td>Age</td></tr>" in result.content_html
        assert "<td>Alice</td>" in result.content_html

    def test_empty_workbook(self):
        raw = _make_xlsx_bytes([])
        result = parse_xlsx("empty.xlsx", raw)
        assert result.title == "empty"
        assert "<table>" in result.content_html
        assert "</table>" in result.content_html


class TestParsePptx:
    def test_slides_as_paragraphs(self):
        raw = _make_pptx_bytes(["第一张幻灯片", "第二张幻灯片内容"])
        result = parse_pptx("slides.pptx", raw)
        assert result.title == "slides"
        assert "<p>第一张幻灯片</p>" in result.content_html
        assert "<p>第二张幻灯片内容</p>" in result.content_html

    def test_empty_presentation(self):
        raw = _make_pptx_bytes([])
        result = parse_pptx("empty.pptx", raw)
        assert result.title == "empty"
        assert result.content_html == "<p></p>"


# ══════════════════════════════════════════════════════════════════════
# HTML 解析器
# ══════════════════════════════════════════════════════════════════════


class TestParseHtml:
    def test_extracts_body_content(self):
        raw = (
            '<!DOCTYPE html>\n'
            '<html><head><title>测试</title></head>\n'
            '<body><h1>标题</h1><p>段落内容。 <strong>加粗</strong></p></body></html>'
        ).encode("utf-8")
        result = parse_html("page.html", raw)
        assert result.title == "page"
        assert "<h1>标题</h1>" in result.content_html
        assert "<p>段落内容。 <strong>加粗</strong></p>" in result.content_html

    def test_strips_scripts_and_styles(self):
        raw = b"""<html><body>
<script>alert('xss')</script>
<style>body { color: red; }</style>
<p>Safe content</p>
</body></html>"""
        result = parse_html("test.html", raw)
        assert "alert" not in result.content_html
        assert "<style>" not in result.content_html
        assert "<p>Safe content</p>" in result.content_html

    def test_empty_body(self):
        raw = b"<html><body></body></html>"
        result = parse_html("empty.html", raw)
        assert result.title == "empty"
