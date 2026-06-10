from app.services.parsers.html import parse_html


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
