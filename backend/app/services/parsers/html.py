"""HTML 文档解析器 — .html / .htm"""

import os

from bs4 import BeautifulSoup

from app.services.parsers import ParsedDocument, _register


_ALLOWED_TAGS = {
    "p", "h1", "h2", "h3", "ul", "ol", "li",
    "a", "strong", "em", "code", "pre", "blockquote", "br",
    "table", "tr", "td", "th", "thead", "tbody",
}


@_register(["html", "htm"])
def parse_html(filename: str, raw: bytes) -> ParsedDocument:
    soup = BeautifulSoup(raw, "html.parser", from_encoding="utf-8")

    for tag in soup(["script", "style", "meta", "link", "noscript"]):
        tag.decompose()

    body = soup.body
    if not body:
        content_html = ""
    else:
        for tag in body.find_all(True):
            if tag.name not in _ALLOWED_TAGS:
                tag.unwrap()
        content_html = body.decode_contents().strip()

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"
    return ParsedDocument(title=title, content_html=content_html)
