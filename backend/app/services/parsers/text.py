"""纯文本 + Markdown 解析器 — .txt / .md"""

import os

import chardet
import markdown as md_lib

from app.services.parsers import ParsedDocument, _register


# ── 纯文本解析器 ────────────────────────────────────────────────────


@_register(["txt"])
def parse_text(filename: str, raw: bytes) -> ParsedDocument:
    # 解码
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        detected = chardet.detect(raw)
        encoding = detected.get("encoding", "utf-8") if detected else "utf-8"
        text = raw.decode(encoding, errors="replace")

    # 按段落拆分
    paragraphs = [p.strip() for p in text.split("\n\n")]
    if len(paragraphs) == 1 and "\n" in text:
        paragraphs = [p.strip() for p in text.split("\n") if p.strip()]

    # 构建 HTML
    html_parts = [f"<p>{_escape_html(p)}</p>" for p in paragraphs if p]
    if not html_parts:
        html_parts = ["<p></p>"]

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"

    return ParsedDocument(title=title, content_html="\n".join(html_parts))


# ── Markdown 解析器 ────────────────────────────────────────────────


@_register(["md", "markdown"])
def parse_markdown(filename: str, raw: bytes) -> ParsedDocument:
    text = raw.decode("utf-8", errors="replace")
    html = md_lib.markdown(
        text,
        extensions=["fenced_code", "tables", "codehilite"],
    )
    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"
    return ParsedDocument(title=title, content_html=html)


# ── HTML 转义 ──────────────────────────────────────────────────────


def _escape_html(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
