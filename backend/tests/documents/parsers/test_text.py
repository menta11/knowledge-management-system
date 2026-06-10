from app.services.parsers.text import parse_text, parse_markdown, _escape_html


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
