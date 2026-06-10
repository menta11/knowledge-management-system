import pytest
from app.services.parsers import (
    ParsedDocument,
    parse,
    UnsupportedFormatError,
    _content_type_for_ext,
)


class TestParsedDocument:
    def test_create_parsed_document(self):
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
