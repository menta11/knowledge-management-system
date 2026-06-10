import io

from openpyxl import Workbook
from pptx import Presentation

from app.services.parsers.office import parse_xlsx, parse_pptx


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
