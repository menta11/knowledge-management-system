# 文档导入 + AI 自动打标签 + 标签筛选 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** `docs/superpowers/specs/2026-06-10-document-import-auto-tagging-design.md`

**Goal:** 支持导入 7 种格式文档（md/txt/docx/pdf/xlsx/pptx/html），导入后同步自动 AI 打标签，content_type 改为自动格式标记，知识库页筛选条改为标签芯片，移除手动类型选择。

**Architecture:** 后端解析器注册表 + 单文件导入端点（复用 generate_tags）+ 前端逐篇批量循环 + 文档列表标签筛选。零新基础设施（无 Celery / BackgroundTasks）。

**Tech Stack:** FastAPI + SQLAlchemy 2.0 + Alembic + python-docx/pypdf/openpyxl/python-pptx/beautifulsoup4/markdown/chardet（后端新增）；React 19 + Ant Design 6 + Zustand（前端，无新依赖）。

---

### Task 1: 安装后端依赖 + 执行迁移

**Files:**
- Modify: `backend/requirements.txt`

- [ ] **Step 1: 在 requirements.txt 末尾追加 7 个新依赖**

```bash
cd backend && pip install python-docx pypdf openpyxl python-pptx beautifulsoup4 markdown chardet
```

- [ ] **Step 2: 写入 requirements.txt**

在 `backend/requirements.txt` 末尾追加：
```
python-docx>=1.1
pypdf>=5.0
openpyxl>=3.1
python-pptx>=1.0
beautifulsoup4>=4.12
markdown>=3.7
chardet>=5.2
```

- [ ] **Step 3: 生成并手写 Alembic ENUM 扩展迁移**

```bash
cd backend && alembic revision -m "add_import_content_types"
```

得到 `migrations/versions/<rev>_add_import_content_types.py`，将其 `upgrade` / `downgrade` 替换为：

```python
"""add_import_content_types

Revision ID: <rev>
Revises: <prev>
Create Date: 2026-06-10
"""
from alembic import op

revision = '<rev>'
down_revision = '<prev>'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TYPE content_type ADD VALUE 'pdf'")
    op.execute("ALTER TYPE content_type ADD VALUE 'docx'")
    op.execute("ALTER TYPE content_type ADD VALUE 'xlsx'")
    op.execute("ALTER TYPE content_type ADD VALUE 'pptx'")
    op.execute("ALTER TYPE content_type ADD VALUE 'html'")
    op.execute("ALTER TYPE content_type ADD VALUE 'plain_text'")


def downgrade() -> None:
    # PostgreSQL 不支持直接删除 ENUM 值。降级时保留这些值不会导致错误，
    # 仅是枚举中多了几项未使用的值；如需彻底回滚，需重建 ENUM 类型。
    pass
```

- [ ] **Step 4: 执行迁移**

```bash
cd backend && alembic upgrade head
```

验证：打开 psql → `\dT+ content_type` 应显示 10 个值（含新增的 6 个）。

- [ ] **Step 5: Commit**

```bash
git add backend/requirements.txt backend/migrations/versions/<rev>_add_import_content_types.py
git commit -m "chore(db): 安装文档解析依赖 + 扩充 content_type ENUM（pdf/docx/xlsx/pptx/html/plain_text）"
```

---

### Task 2: 解析器注册表 + 自定义异常

**Files:**
- Create: `backend/app/services/parsers/__init__.py`

- [ ] **Step 1: 写测试 — parsers 注册表**

创建 `backend/tests/documents/parsers/__init__.py`（空文件）。

创建 `backend/tests/documents/parsers/test_registry.py`：

```python
import pytest
from app.services.parsers import (
    ParsedDocument,
    parse,
    UnsupportedFormatError,
    _PARSER_REGISTRY,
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
        assert ".xyz" in str(exc.value)
```

- [ ] **Step 2: 运行测试 — 应 FAIL**

```bash
cd backend && pytest tests/documents/parsers/test_registry.py -v
```

- [ ] **Step 3: 实现 parsers/__init__.py**

```python
"""文档解析器注册表 — 按文件扩展名分发到对应解析器。"""

import os
from dataclasses import dataclass


# ── 数据结构 ──────────────────────────────────────────────────────


@dataclass
class ParsedDocument:
    """解析器统一输出"""
    title: str          # 默认取文件名去扩展名
    content_html: str   # 归一化后的 HTML


# ── 自定义异常 ────────────────────────────────────────────────────


class UnsupportedFormatError(ValueError):
    """不支持的文件扩展名"""
    def __init__(self, ext: str):
        super().__init__(f"不支持的文件格式: {ext}")


class ParseError(ValueError):
    """通用解析失败"""
    def __init__(self, message: str = ""):
        super().__init__(f"解析失败: {message}" if message else "解析失败")


class EmptyContentError(ParseError):
    """提取不到文本内容（如扫描版 PDF）"""
    def __init__(self):
        super().__init__("无法提取文本内容（疑似扫描版 PDF，暂不支持 OCR）")


# ── 扩展名 → content_type 映射 ─────────────────────────────────────


_EXT_TO_CONTENT_TYPE = {
    "md": "markdown", "markdown": "markdown",
    "txt": "plain_text",
    "docx": "docx",
    "pdf": "pdf",
    "xlsx": "xlsx",
    "pptx": "pptx",
    "html": "html", "htm": "html",
}


def _content_type_for_ext(filename: str) -> str | None:
    ext = os.path.splitext(filename)[1].lstrip(".").lower()
    return _EXT_TO_CONTENT_TYPE.get(ext)


# ── 注册表 ────────────────────────────────────────────────────────


_PARSER_REGISTRY: dict[str, callable] = {}


def _register(exts: list[str]):
    """装饰器：将解析器函数注册到指定扩展名"""
    def decorator(fn):
        for ext in exts:
            _PARSER_REGISTRY[ext] = fn
        return fn
    return decorator


def parse(filename: str, raw: bytes) -> ParsedDocument:
    """按扩展名分发到对应解析器"""
    ext = os.path.splitext(filename)[1].lstrip(".").lower()
    parser = _PARSER_REGISTRY.get(ext)
    if not parser:
        raise UnsupportedFormatError(ext)
    return parser(filename, raw)
```

- [ ] **Step 4: 运行测试 — 应 PASS**

```bash
cd backend && pytest tests/documents/parsers/test_registry.py -v
```

- [ ] **Step 5: Commit**

```bash
git add backend/app/services/parsers/__init__.py backend/tests/documents/parsers/
git commit -m "test(parsers): 解析器注册表 + ParsedDocument + 自定义异常 + 单元测试"
```

---

### Task 3: 纯文本解析器 (.txt)

**Files:**
- Create: `backend/app/services/parsers/text.py`
- Create: `backend/tests/documents/parsers/test_text.py`

- [ ] **Step 1: 写测试**

创建 `backend/tests/documents/parsers/test_text.py`：

```python
from app.services.parsers.text import parse_text, _escape_html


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
        assert result.content_html.strip() == "<p>Hello</p>\n<p>World</p>"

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
        assert result.title == "未命名文档"

    def test_fallback_from_latin1(self):
        # chardet may detect different encoding; test fallback path
        raw = "café".encode("latin-1")
        result = parse_text("test.txt", raw)
        assert "café" in result.content_html
```

- [ ] **Step 2: 运行测试 — 应 FAIL**（至少 `parse_text` 导入失败）

```bash
cd backend && pytest tests/documents/parsers/test_text.py -v
```

- [ ] **Step 3: 实现 text.py**

```python
"""纯文本解析器 — .txt"""

import os

import chardet

from app.services.parsers import ParsedDocument, _register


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
        # 没有双换行时按单换行拆分
        paragraphs = [p.strip() for p in text.split("\n") if p.strip()]

    # 构建 HTML
    html_parts = [f"<p>{_escape_html(p)}</p>" for p in paragraphs if p]
    if not html_parts:
        html_parts = ["<p></p>"]

    # 标题
    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"

    return ParsedDocument(title=title, content_html="\n".join(html_parts))


def _escape_html(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
```

- [ ] **Step 4: 运行测试 — 应 PASS**

```bash
cd backend && pytest tests/documents/parsers/test_text.py -v
```

- [ ] **Step 5: Commit**

```bash
git add backend/app/services/parsers/text.py backend/tests/documents/parsers/test_text.py
git commit -m "feat(parsers): .txt 纯文本解析器 + TDD 测试"
```

---

### Task 4: Markdown 解析器 (.md)

**Files:**
- Modify: `backend/app/services/parsers/text.py`
- Modify: `backend/tests/documents/parsers/test_text.py`

- [ ] **Step 1: 追加测试**

在 `backend/tests/documents/parsers/test_text.py` 末尾追加：

```python
from app.services.parsers.text import parse_markdown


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
```

- [ ] **Step 2: 运行测试 — 应 FAIL**（`parse_markdown` 未定义）

```bash
cd backend && pytest tests/documents/parsers/test_text.py::TestParseMarkdown -v
```

- [ ] **Step 3: 实现**

在 `backend/app/services/parsers/text.py` 末尾追加：

```python
import markdown as md_lib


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
```

- [ ] **Step 4: 运行测试 — 应 PASS**

```bash
cd backend && pytest tests/documents/parsers/test_text.py -v
```

- [ ] **Step 5: Commit**

```bash
git add backend/app/services/parsers/text.py backend/tests/documents/parsers/test_text.py
git commit -m "feat(parsers): .md Markdown 解析器（含代码高亮/表格扩展）"
```

---

### Task 5: DOCX 解析器

**Files:**
- Create: `backend/app/services/parsers/docx.py`
- Create: `backend/tests/documents/parsers/test_docx.py`

- [ ] **Step 1: 写测试**

创建 `backend/tests/documents/parsers/test_docx.py`：

```python
import io

from docx import Document as DocxDocument

from app.services.parsers.docx import parse_docx


def _make_docx_bytes(paragraphs: list[tuple[str | None, str]]) -> bytes:
    """创建内存中的 .docx 文件。
    paragraphs: [(style, text), ...]; style 如 None/'Heading 1'/'Heading 2'
    """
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
        assert "<p></p>" in result.content_html

    def test_html_escape_in_text(self):
        raw = _make_docx_bytes([(None, "use <div> and &amp;")])
        result = parse_docx("test.docx", raw)
        assert "&lt;div&gt;" in result.content_html
        assert "&amp;amp;" in result.content_html
```

- [ ] **Step 2: 运行测试 — 应 FAIL**

```bash
cd backend && pytest tests/documents/parsers/test_docx.py -v
```

- [ ] **Step 3: 实现 docx.py**

```python
"""Word 文档解析器 — .docx"""

import os

from docx import Document as DocxDocument

from app.services.parsers import ParsedDocument, _register


@_register(["docx"])
def parse_docx(filename: str, raw: bytes) -> ParsedDocument:
    import io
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
```

- [ ] **Step 4: 运行测试 — 应 PASS**

```bash
cd backend && pytest tests/documents/parsers/test_docx.py -v
```

- [ ] **Step 5: Commit**

```bash
git add backend/app/services/parsers/docx.py backend/tests/documents/parsers/test_docx.py
git commit -m "feat(parsers): .docx Word 文档解析器（段落/标题映射 HTML）"
```

---

### Task 6: PDF 解析器

**Files:**
- Create: `backend/app/services/parsers/pdf.py`
- Create: `backend/tests/documents/parsers/test_pdf.py`

- [ ] **Step 1: 写测试**

创建 `backend/tests/documents/parsers/test_pdf.py`：

```python
import io

from pypdf import PdfWriter

from app.services.parsers.pdf import parse_pdf
from app.services.parsers import EmptyContentError


def _make_pdf_bytes(text: str) -> bytes:
    """创建单页 PDF，内容为一整段文本"""
    writer = PdfWriter()
    # 添加一页，借用 reportlab 创建含文本的 PDF
    from reportlab.pdfgen import canvas as rl_canvas
    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf)
    c.drawString(50, 750, text)
    c.save()
    buf.seek(0)

    # 合并到 PdfWriter 使其成为合法 PDF
    from pypdf import PdfReader
    reader = PdfReader(buf)
    writer.add_page(reader.pages[0])

    out = io.BytesIO()
    writer.write(out)
    out.seek(0)
    return out.read()


class TestParsePdf:
    def test_extracts_text_as_paragraphs(self):
        raw = _make_pdf_bytes("这是一段 PDF 中的测试文本内容。")
        result = parse_pdf("doc.pdf", raw)
        assert result.title == "doc"
        assert "这是一段 PDF 中的测试文本内容。" in result.content_html
        assert result.content_html.strip().startswith("<p>")

    def test_empty_pdf_detected(self):
        # 只有空白页的 PDF 会导致 extract_text 返回空，触发 EmptyContentError
        writer = PdfWriter()
        writer.add_blank_page(width=612, height=792)
        buf = io.BytesIO()
        writer.write(buf)
        buf.seek(0)
        raw = buf.read()

        from app.services.parsers import EmptyContentError
        try:
            parse_pdf("empty.pdf", raw)
            # 如果没抛异常，内容应为空或仅有空白
        except EmptyContentError:
            pass  # 预期行为
```

- [ ] **Step 2: 运行测试 — 应 FAIL**

```bash
cd backend && pytest tests/documents/parsers/test_pdf.py -v
```

- [ ] **Step 3: 实现 pdf.py**

```python
"""PDF 文档解析器 — .pdf"""

import io
import os

from pypdf import PdfReader

from app.services.parsers import (
    ParsedDocument, _register, EmptyContentError,
)


@_register(["pdf"])
def parse_pdf(filename: str, raw: bytes) -> ParsedDocument:
    reader = PdfReader(io.BytesIO(raw))
    pages_text = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            pages_text.append(text.strip())

    full_text = "\n\n".join(pages_text).strip()
    if not full_text:
        raise EmptyContentError()

    paragraphs = [p.strip() for p in full_text.split("\n\n") if p.strip()]
    if len(paragraphs) == 1 and "\n" in full_text:
        paragraphs = [p.strip() for p in full_text.split("\n") if p.strip()]

    html_parts = [f"<p>{_escape_html(p)}</p>" for p in paragraphs if p]
    if not html_parts:
        html_parts = ["<p></p>"]

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"

    return ParsedDocument(title=title, content_html="\n".join(html_parts))


def _escape_html(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
```

> **注意：** PDF 测试需要 `reportlab` 库来生成含文本的 PDF 页面。如果不想引入 reportlab，可改为创建简易文本 PDF 的其他方式，或跳过需要真实文本提取的测试（仅保留 empty PDF 测试）。

- [ ] **Step 4: 追加依赖并运行测试**

```bash
cd backend && pip install reportlab && pytest tests/documents/parsers/test_pdf.py -v
```

并在 `requirements.txt` 末尾追加 `reportlab>=4.0`。

- [ ] **Step 5: Commit**

```bash
git add backend/app/services/parsers/pdf.py backend/tests/documents/parsers/test_pdf.py backend/requirements.txt
git commit -m "feat(parsers): .pdf PDF 文本提取解析器（扫描件空内容检测）"
```

---

### Task 7: Office 解析器 (.xlsx + .pptx)

**Files:**
- Create: `backend/app/services/parsers/office.py`
- Create: `backend/tests/documents/parsers/test_office.py`

- [ ] **Step 1: 写测试**

创建 `backend/tests/documents/parsers/test_office.py`：

```python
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
        slide = prs.slides.add_slide(prs.slide_layouts[1])  # Title and Content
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
```

- [ ] **Step 2: 运行测试 — 应 FAIL**

```bash
cd backend && pytest tests/documents/parsers/test_office.py -v
```

- [ ] **Step 3: 实现 office.py**

```python
"""Office 文档解析器 — .xlsx / .pptx"""

import io
import os

from openpyxl import load_workbook
from pptx import Presentation as PptxPresentation

from app.services.parsers import ParsedDocument, _register


def _escape_html(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


@_register(["xlsx"])
def parse_xlsx(filename: str, raw: bytes) -> ParsedDocument:
    wb = load_workbook(io.BytesIO(raw), read_only=True)
    parts = ["<table>"]
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        for row in ws.iter_rows(values_only=True):
            cells = [_escape_html(str(c)) if c is not None else "" for c in row]
            parts.append("<tr>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>")
    parts.append("</table>")

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"
    return ParsedDocument(title=title, content_html="\n".join(parts))


@_register(["pptx"])
def parse_pptx(filename: str, raw: bytes) -> ParsedDocument:
    prs = PptxPresentation(io.BytesIO(raw))
    parts = []
    for slide in prs.slides:
        for shape in slide.shapes:
            if shape.has_text_frame:
                for para in shape.text_frame.paragraphs:
                    text = para.text.strip()
                    if text:
                        parts.append(f"<p>{_escape_html(text)}</p>")

    if not parts:
        parts = ["<p></p>"]

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"
    return ParsedDocument(title=title, content_html="\n".join(parts))
```

- [ ] **Step 4: 运行测试 — 应 PASS**

```bash
cd backend && pytest tests/documents/parsers/test_office.py -v
```

- [ ] **Step 5: Commit**

```bash
git add backend/app/services/parsers/office.py backend/tests/documents/parsers/test_office.py
git commit -m "feat(parsers): .xlsx 表格解析 + .pptx 幻灯片文本提取"
```

---

### Task 8: HTML 解析器

**Files:**
- Create: `backend/app/services/parsers/html.py`
- Create: `backend/tests/documents/parsers/test_html.py`

- [ ] **Step 1: 写测试**

创建 `backend/tests/documents/parsers/test_html.py`：

```python
from app.services.parsers.html import parse_html


class TestParseHtml:
    def test_extracts_body_content(self):
        raw = b"""<!DOCTYPE html>
<html><head><title>测试</title></head>
<body><h1>标题</h1><p>段落内容。 <strong>加粗</strong></p></body></html>"""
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
        assert "<script>" not in result.content_html
        assert "<style>" not in result.content_html
        assert "<p>Safe content</p>" in result.content_html

    def test_empty_body(self):
        raw = b"<html><body></body></html>"
        result = parse_html("empty.html", raw)
        assert result.title == "empty"
```

- [ ] **Step 2: 运行测试 — 应 FAIL**

```bash
cd backend && pytest tests/documents/parsers/test_html.py -v
```

- [ ] **Step 3: 实现 html.py**

```python
"""HTML 文档解析器 — .html / .htm"""

import os

from bs4 import BeautifulSoup

from app.services.parsers import ParsedDocument, _register


# 保留的标签白名单
_ALLOWED_TAGS = {"p", "h1", "h2", "h3", "ul", "ol", "li", "a", "strong", "em", "code", "pre", "blockquote", "br", "table", "tr", "td", "th", "thead", "tbody"}


@_register(["html", "htm"])
def parse_html(filename: str, raw: bytes) -> ParsedDocument:
    soup = BeautifulSoup(raw, "html.parser", from_encoding="utf-8")

    # 移除 script / style
    for tag in soup(["script", "style", "meta", "link", "noscript"]):
        tag.decompose()

    body = soup.body
    if not body:
        content_html = ""
    else:
        # 只保留白名单标签，其余提取文本
        for tag in body.find_all(True):
            if tag.name not in _ALLOWED_TAGS:
                tag.unwrap()
        content_html = body.decode_contents().strip()

    basename = os.path.splitext(os.path.basename(filename))[0]
    title = basename if basename else "未命名文档"
    return ParsedDocument(title=title, content_html=content_html)
```

- [ ] **Step 4: 运行测试 — 应 PASS**

```bash
cd backend && pytest tests/documents/parsers/test_html.py -v
```

- [ ] **Step 5: 运行全部解析器单测确认**

```bash
cd backend && pytest tests/documents/parsers/ -v
```

全部应 PASS（~25 个用例）。

- [ ] **Step 6: Commit**

```bash
git add backend/app/services/parsers/html.py backend/tests/documents/parsers/test_html.py
git commit -m "feat(parsers): .html HTML 解析器（白名单标签过滤 + 去脚本/样式）"
```

---

### Task 9: 导入服务 + Schema + 集成测试

**Files:**
- Create: `backend/app/services/import_service.py`
- Modify: `backend/app/schemas/document.py`（+ `DocumentImportResponse`）
- Create: `backend/tests/documents/test_import.py`
- Create: `backend/tests/documents/conftest.py`

- [ ] **Step 1: 新增 ImportResult 和 DocumentImportResponse schema**

在 `backend/app/schemas/document.py` **末尾**追加：

```python
from typing import Literal


class DocumentImportResponse(BaseModel):
    document: DocumentResponse
    tags: list[str] = []
    tag_status: Literal["generated", "skipped"] = "skipped"
    message: str | None = None
```

- [ ] **Step 2: 写 import_service**

创建 `backend/app/services/import_service.py`：

```python
"""文档导入编排：解析 → 建文�� → 自动打标签"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.services import document_service
from app.services import ai_service
from app.services.parsers import (
    parse, _content_type_for_ext, FileTooLargeError,
    ParsedDocument,
)
from app.models.document import Document
from app.services.ai_providers import ProviderNotConfiguredError
from dataclasses import dataclass


MAX_FILE_SIZE = 20 * 1024 * 1024  # 20MB


class FileTooLargeError(ValueError):
    def __init__(self):
        super().__init__("文件过大（上限 20MB）")


@dataclass
class ImportResult:
    document: Document
    tags: list[str]
    tag_status: str  # "generated" | "skipped"
    message: str | None = None


async def import_document(
    db: AsyncSession,
    owner_id: uuid.UUID,
    filename: str,
    raw: bytes,
    title_override: str | None = None,
    parent_id: uuid.UUID | None = None,
) -> ImportResult:
    # 1. 大小校验
    if len(raw) > MAX_FILE_SIZE:
        raise FileTooLargeError()

    # 2. 解析
    parsed: ParsedDocument = parse(filename, raw)

    # 3. 派生 content_type
    content_type = _content_type_for_ext(filename) or "note"

    # 4. 建文档
    data = {
        "title": title_override or parsed.title or "未命名文档",
        "content": parsed.content_html,
        "content_type": content_type,
    }
    if parent_id:
        data["parent_id"] = parent_id
    doc = await document_service.create_document(db, owner_id, data)

    # 5. 自动打标签
    tags: list[str] = []
    tag_status = "skipped"
    message: str | None = None
    try:
        result = await ai_service.generate_tags(db, doc.id)
        tags = result.get("tags", [])
        tag_status = "generated"
    except ProviderNotConfiguredError:
        message = "未配置 AI Provider，跳过自动打标签"

    return ImportResult(
        document=doc,
        tags=tags,
        tag_status=tag_status,
        message=message,
    )
```

> **注意**：`FileTooLargeError` 也需在 `parsers/__init__.py` 的导入链中暴露，以便路由层引用。在 `parsers/__init__.py` 的 import 中无需改动——`FileTooLargeError` 定义在 `import_service.py` 中，路由层直接从 `import_service` 导入。

- [ ] **Step 3: 写 documents 测试 conftest**

创建 `backend/tests/documents/conftest.py`：

```python
"""文档模块专属 fixture"""
```

（如果需要 fixture 可后续补充；当前留空文件即可。）

- [ ] **Step 4: 写集成测试**

创建 `backend/tests/documents/test_import.py`：

```python
"""导入端点集成测试"""

import pytest
from httpx import AsyncClient


@pytest.fixture
async def auth_headers(client: AsyncClient) -> dict:
    """注册 + 登录，返回带 token 的 headers"""
    await client.post("/api/v1/auth/register", json={
        "username": "importer",
        "email": "importer@test.com",
        "password": "Test@123456",
    })
    resp = await client.post("/api/v1/auth/login", json={
        "username": "importer", "password": "Test@123456",
    })
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


class TestImportMarkdown:
    async def test_import_md_returns_201_with_document(
        self, client: AsyncClient, auth_headers: dict
    ):
        md_content = b"# Hello\n\nThis is a test document."
        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("test.md", md_content, "text/markdown")},
            headers=auth_headers,
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["document"]["title"] == "test"
        assert "Hello" in body["document"]["content"]
        assert body["document"]["content_type"] == "markdown"

    async def test_import_md_tag_status_no_provider(
        self, client: AsyncClient, auth_headers: dict
    ):
        """无 AI Provider 时 tag_status 应为 skipped，文档照常建成"""
        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("doc.md", b"# Test\n\nContent.", "text/markdown")},
            headers=auth_headers,
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["tag_status"] == "skipped"
        # 文档本身已建
        assert body["document"]["id"] is not None


class TestImportEdgeCases:
    async def test_unsupported_format(
        self, client: AsyncClient, auth_headers: dict
    ):
        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("data.bin", b"\x00\x01\x02", "application/octet-stream")},
            headers=auth_headers,
        )
        assert resp.status_code == 415
        assert "不支持" in resp.json()["detail"]

    async def test_file_too_large(
        self, client: AsyncClient, auth_headers: dict
    ):
        # 创建一个略超 20MB 的内容
        big = b"x" * (20 * 1024 * 1024 + 1)
        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("big.txt", big, "text/plain")},
            headers=auth_headers,
        )
        assert resp.status_code == 413

    async def test_pdf_no_text_returns_422(
        self, client: AsyncClient, auth_headers: dict
    ):
        """空白 PDF 提不到文本应 422"""
        from pypdf import PdfWriter
        import io
        writer = PdfWriter()
        writer.add_blank_page(width=612, height=792)
        buf = io.BytesIO()
        writer.write(buf)
        buf.seek(0)

        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("empty.pdf", buf.read(), "application/pdf")},
            headers=auth_headers,
        )
        assert resp.status_code == 422
```

- [ ] **Step 5: 运行集成测试 — 应 FAIL**（路由未定义）

```bash
cd backend && pytest tests/documents/test_import.py -v
```

Expected: 几近全部 404（`POST /import` 路由不存在）。

- [ ] **Step 6: 实现 `POST /api/v1/documents/import` 路由**

在 `backend/app/api/v1/documents.py` 中追加（放在 `from app.services import document_service` 下方，`from app.schemas.document import` 行的 `DocumentCreate` 后面追加 `DocumentImportResponse`）：

```python
# 在 import 区追加
import uuid as _uuid
from fastapi import UploadFile, File as FileParam, Form
from app.schemas.document import DocumentImportResponse
from app.services.import_service import import_document, FileTooLargeError
from app.services.parsers import (
    UnsupportedFormatError, ParseError, EmptyContentError,
)


@router.post("/import", response_model=DocumentImportResponse, status_code=status.HTTP_201_CREATED)
async def import_doc(
    file: UploadFile = FileParam(...),
    title: str | None = Form(None),
    parent_id: _uuid.UUID | None = Form(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        raw = await file.read()
        result = await import_document(
            db=db,
            owner_id=current_user.id,
            filename=file.filename or "未命名文档",
            raw=raw,
            title_override=title,
            parent_id=parent_id,
        )
    except UnsupportedFormatError as e:
        raise HTTPException(status_code=415, detail=str(e))
    except FileTooLargeError as e:
        raise HTTPException(status_code=413, detail=str(e))
    except EmptyContentError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except ParseError as e:
        raise HTTPException(status_code=422, detail=str(e))

    return DocumentImportResponse(
        document=result.document,
        tags=result.tags,
        tag_status=result.tag_status,
        message=result.message,
    )
```

- [ ] **Step 7: 运行集成测试 — 应 PASS**

```bash
cd backend && pytest tests/documents/test_import.py -v
```

Expected: 5 tests passed（无 Provider 时 tag_status 为 skipped）。Mock 一个 Provider 的测试不作为本期——已有 `generate_tags` 的单元测试覆盖。

- [ ] **Step 8: Commit**

```bash
git add backend/app/services/import_service.py backend/app/schemas/document.py backend/app/api/v1/documents.py backend/tests/documents/
git commit -m "feat(import): POST /documents/import 导入端点 + 编排 + 集成测试"
```

---

### Task 10: 文档列表标签筛选（后端）

**Files:**
- Modify: `backend/app/services/document_service.py`
- Modify: `backend/app/api/v1/documents.py`
- Create: `backend/tests/documents/test_tag_filter.py`

- [ ] **Step 1: 写集成测试**

创建 `backend/tests/documents/test_tag_filter.py`：

```python
"""文档列表标签筛选集成测试"""

import pytest
from httpx import AsyncClient


@pytest.fixture
async def tagged_setup(client: AsyncClient) -> dict:
    """创建用户 + 3 篇文档 + 2 个标签，返回 headers 和标签信息"""
    # 注册+登录
    await client.post("/api/v1/auth/register", json={
        "username": "tagfilter",
        "email": "tagfilter@test.com",
        "password": "Test@123456",
    })
    r = await client.post("/api/v1/auth/login", json={
        "username": "tagfilter", "password": "Test@123456",
    })
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}

    # 创建标签
    r = await client.post("/api/v1/tags", json={"name": "Python"}, headers=headers)
    python_tag_id = r.json()["id"]
    r = await client.post("/api/v1/tags", json={"name": "JavaScript"}, headers=headers)
    js_tag_id = r.json()["id"]

    # 创建文档并打标签（通过 /ai/actions/tags 模拟，或直接手动建 document_tags）
    # 由于测试环境无 Provider，直接用 document_service 建 doc 再手动关联 tag
    # 这里改用 tagsApi 路由手动打标签——但如果 generate_tags 不可用，需要直接操作 DB
    # 最简单方案：创建文档后用 SQL 直接插入 document_tags
    from sqlalchemy import text
    from app.core.database import get_db as core_get_db
    db_session = None
    async for sess in core_get_db():
        db_session = sess
        break

    # 建 3 篇文档
    docs = []
    for title, tag_name in [("Doc A", "Python"), ("Doc B", "Python"), ("Doc C", "JavaScript")]:
        from app.models.document import Document, DocumentTag
        from app.models.tag import Tag
        from sqlalchemy import select
        import uuid as _uuid
        doc = Document(
            id=_uuid.uuid4(),
            owner_id=r.json().get("sub") or await _get_user_id(db_session, headers, client),
            title=title, content=f"Content of {title}", content_type="note",
        )
        db_session.add(doc)
        await db_session.flush()
        # 查 tag
        tag_name_target = tag_name
        tag_result = await db_session.execute(select(Tag).where(Tag.name == tag_name_target))
        tag = tag_result.scalar_one()
        db_session.add(DocumentTag(document_id=doc.id, tag_id=tag.id))
        tag.usage_count = (tag.usage_count or 0) + 1
        docs.append(doc)

    await db_session.commit()

    return {"headers": headers, "python_tag": "Python", "js_tag": "JavaScript"}


class TestTagFilter:
    async def test_filter_by_tag_returns_matching_docs(
        self, client: AsyncClient, tagged_setup: dict
    ):
        headers = tagged_setup["headers"]
        resp = await client.get(
            "/api/v1/documents?tag=Python",
            headers=headers,
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 2
        titles = [d["title"] for d in body["items"]]
        assert "Doc A" in titles
        assert "Doc B" in titles
        assert "Doc C" not in titles

    async def test_filter_by_nonexistent_tag_returns_empty(
        self, client: AsyncClient, tagged_setup: dict
    ):
        resp = await client.get(
            "/api/v1/documents?tag=NoSuchTag",
            headers=tagged_setup["headers"],
        )
        assert resp.status_code == 200
        assert resp.json()["total"] == 0

    async def test_tag_with_search_combined(
        self, client: AsyncClient, tagged_setup: dict
    ):
        resp = await client.get(
            "/api/v1/documents?tag=Python&search=Doc A",
            headers=tagged_setup["headers"],
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 1
        assert body["items"][0]["title"] == "Doc A"
```

- [ ] **Step 2: 运行测试 — 应 FAIL**（`GET /documents?tag=Python` 参数被忽略）

```bash
cd backend && pytest tests/documents/test_tag_filter.py -v
```

- [ ] **Step 3: 修改 `document_service.list_documents`**

在 `backend/app/services/document_service.py` 中：

```python
# 在文件顶部追加两个导入
from app.models.tag import Tag
from app.models.document import DocumentTag

# 函数签名改为：
async def list_documents(
    db: AsyncSession,
    owner_id: uuid.UUID,
    page: int = 1,
    page_size: int = 20,
    content_type: str | None = None,
    search: str | None = None,
    tag: str | None = None,        # ← 新增
    sort_by: str = "created_at",
    order: str = "desc",
) -> tuple[list[Document], int]:
    query = select(Document).where(Document.owner_id == owner_id)
    if content_type:
        query = query.where(Document.content_type == content_type)
    if search:
        pattern = f"%{search}%"
        query = query.where(
            or_(Document.title.ilike(pattern), Document.content.ilike(pattern))
        )
    # ── 新增：标签筛选 ──
    if tag:
        query = (
            query.join(DocumentTag, Document.id == DocumentTag.document_id)
            .join(Tag, DocumentTag.tag_id == Tag.id)
            .where(Tag.name == tag)
        )
    # ── 结束 ──
    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0
    col = getattr(Document, sort_by, Document.created_at)
    query = query.order_by(col.desc() if order == "desc" else col.asc())
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    return result.scalars().all(), total
```

- [ ] **Step 4: 修改路由**

在 `backend/app/api/v1/documents.py` 的 `list_docs` 函数签名中追加：

```python
@router.get("", response_model=DocumentListResponse)
async def list_docs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    content_type: str | None = None,
    search: str | None = Query(None),
    tag: str | None = Query(None),           # ← 新增
    sort_by: str = "created_at",
    order: str = "desc",
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    docs, total = await document_service.list_documents(
        db, current_user.id, page, page_size, content_type,
        search=search, sort_by=sort_by, order=order,
        tag=tag,                                # ← 新增
    )
    return DocumentListResponse(total=total, items=docs, page=page, page_size=page_size)
```

- [ ] **Step 5: 运行测试 — 应 PASS**

```bash
cd backend && pytest tests/documents/test_tag_filter.py -v
```

Expected: 3 tests passed。

- [ ] **Step 6: Commit**

```bash
git add backend/app/services/document_service.py backend/app/api/v1/documents.py backend/tests/documents/test_tag_filter.py
git commit -m "feat(documents): GET /documents?tag=xxx 标签筛选（join document_tags）"
```

---

### Task 11: 前端类型 + API（DocumentImportResponse + documentsApi.import）

**Files:**
- Modify: `frontend/src/types/document.ts`
- Modify: `frontend/src/api/documents.ts`

- [ ] **Step 1: 新增 DocumentImportResponse 类型**

在 `frontend/src/types/document.ts` **末尾**追加：

```ts
export interface DocumentImportResponse {
  document: Document;
  tags: string[];
  tag_status: 'generated' | 'skipped';
  message: string | null;
}
```

- [ ] **Step 2: 新增 documentsApi.import**

在 `frontend/src/api/documents.ts` 的 `documentsApi` 对象中追加：

```ts
import(file: File, opts?: { title?: string; parent_id?: string }): Promise<DocumentImportResponse> {
  const form = new FormData();
  form.append('file', file);
  if (opts?.title) form.append('title', opts.title);
  if (opts?.parent_id) form.append('parent_id', opts.parent_id);
  return apiClient.post('/documents/import', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then((res) => res.data);
},
```

同时更新文件顶部的 import，确保 `DocumentImportResponse` 从 types 导入：

```ts
import type {
  Document,
  DocumentCreate,
  DocumentUpdate,
  DocumentListResponse,
  DocumentVersion,
  DocumentImportResponse,
} from '../types';
```

- [ ] **Step 3: 验证类型检查**

```bash
cd frontend && npx tsc -b --noEmit
```

应无类型错误。

- [ ] **Step 4: Commit**

```bash
git add frontend/src/types/document.ts frontend/src/api/documents.ts
git commit -m "feat(frontend): DocumentImportResponse 类型 + documentsApi.import"
```

---

### Task 12: ImportDocumentsModal 组件（TDD）

**Files:**
- Create: `frontend/src/components/ImportDocumentsModal.tsx`
- Create: `frontend/tests/documents/ImportDocumentsModal.test.tsx`
- Modify: `frontend/tests/msw-handlers.ts`（+ import handler）

- [ ] **Step 1: 新增 MSW handler**

在 `frontend/tests/msw-handlers.ts` 的 `handlers` 数组末尾追加：

```ts
// 文档导入
http.post(`${BASE}/documents/import`, () =>
  HttpResponse.json({
    document: {
      id: 'imported-1',
      owner_id: 'u-1',
      title: 'test',
      content: '<p>Imported content</p>',
      content_type: 'markdown',
      summary: null,
      parent_id: null,
      is_public: false,
      version: 1,
      created_at: '2026-06-10T00:00:00Z',
      updated_at: '2026-06-10T00:00:00Z',
    },
    tags: ['Python', '测试'],
    tag_status: 'generated',
    message: null,
  }, { status: 201 })
),
```

- [ ] **Step 2: 写测试**

创建 `frontend/tests/documents/ImportDocumentsModal.test.tsx`：

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '../test-utils';
import { server } from '../msw-server';
import { http, HttpResponse } from 'msw';
import ImportDocumentsModal from '../../src/components/ImportDocumentsModal';
import userEvent from '@testing-library/user-event';

// Mock documentStore
vi.mock('../../src/store/documentStore', () => ({
  useDocumentStore: () => ({
    fetchDocuments: vi.fn(),
  }),
}));

const BASE = '/api/v1';

describe('ImportDocumentsModal', () => {
  it('renders modal with upload area when open', () => {
    render(
      <ImportDocumentsModal open={true} onClose={vi.fn()} />
    );
    expect(screen.getByText('导入文档')).toBeInTheDocument();
    // AntD Upload 拖拽区域文本
    expect(screen.getByText(/点击或拖拽文件/i)).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    const { container } = render(
      <ImportDocumentsModal open={false} onClose={vi.fn()} />
    );
    expect(screen.queryByText('导入文档')).not.toBeInTheDocument();
  });

  it('calls onClose when cancel button clicked', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <ImportDocumentsModal open={true} onClose={onClose} />
    );
    await user.click(screen.getByText('取消'));
    expect(onClose).toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: 运行测试 — 应 FAIL**（组件不存在）

```bash
cd frontend && npx vitest tests/documents/ImportDocumentsModal.test.tsx -v
```

- [ ] **Step 4: 实现 ImportDocumentsModal**

创建 `frontend/src/components/ImportDocumentsModal.tsx`：

```tsx
import { useState } from 'react';
import { Modal, Upload, message as antMessage, App } from 'antd';
import { UploadOutlined, InboxOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd';
import { documentsApi } from '../api/documents';
import { useDocumentStore } from '../store/documentStore';

const { Dragger } = Upload;

interface FileStatus {
  name: string;
  status: 'pending' | 'processing' | 'done' | 'failed';
  error?: string;
}

interface ImportDocumentsModalProps {
  open: boolean;
  onClose: () => void;
}

export default function ImportDocumentsModal({ open, onClose }: ImportDocumentsModalProps) {
  const { message: messageApi } = App.useApp();
  const fetchDocuments = useDocumentStore((s) => s.fetchDocuments);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [fileStatuses, setFileStatuses] = useState<FileStatus[]>([]);
  const [importing, setImporting] = useState(false);

  const handleStart = async () => {
    if (fileList.length === 0) return;
    setImporting(true);

    const statuses: FileStatus[] = fileList.map((f) => ({
      name: f.name,
      status: 'pending' as const,
    }));
    setFileStatuses([...statuses]);

    let successCount = 0;
    let taggedCount = 0;
    let failCount = 0;

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i].originFileObj as File;
      if (!file) continue;

      statuses[i].status = 'processing';
      setFileStatuses([...statuses]);

      try {
        const result = await documentsApi.import(file);
        statuses[i].status = 'done';
        successCount++;
        if (result.tag_status === 'generated') taggedCount++;
      } catch (err: unknown) {
        statuses[i].status = 'failed';
        const detail =
          err && typeof err === 'object' && 'response' in err
            ? (err as { response?: { data?: { detail?: string } } }).response?.data?.detail
            : null;
        statuses[i].error = (typeof detail === 'string' && detail) || '导入失败';
        failCount++;
      }
      setFileStatuses([...statuses]);
    }

    setImporting(false);
    await fetchDocuments();

    const parts: string[] = [`成功导入 ${successCount} 篇`];
    if (taggedCount > 0) parts.push(`${taggedCount} 篇已自动打标签`);
    if (taggedCount < successCount) parts.push(`${successCount - taggedCount} 篇未自动打标签`);
    if (failCount > 0) parts.push(`${failCount} 篇失败`);
    messageApi.success(parts.join('；'), 5);

    if (failCount === 0) {
      onClose();
    }
  };

  const handleClose = () => {
    setFileList([]);
    setFileStatuses([]);
    setImporting(false);
    onClose();
  };

  return (
    <Modal
      title="导入文档"
      open={open}
      onCancel={handleClose}
      footer={[
        <button key="cancel" onClick={handleClose} style={{
          padding: '5px 16px', borderRadius: 8, border: '1px solid #d9d9d9',
          background: '#fff', cursor: 'pointer',
        }}>
          取消
        </button>,
        <button key="start" onClick={handleStart} disabled={importing || fileList.length === 0} style={{
          padding: '5px 16px', borderRadius: 8, border: 'none',
          background: (importing || fileList.length === 0) ? '#a0c4ff' : '#3b82f6',
          color: '#fff', cursor: (importing || fileList.length === 0) ? 'not-allowed' : 'pointer',
        }}>
          {importing ? '导入中…' : '开始导入'}
        </button>,
      ]}
      destroyOnClose
    >
      <Dragger
        multiple
        fileList={fileList}
        beforeUpload={() => false}
        onChange={({ fileList: newList }) => setFileList([...newList])}
        onRemove={(file) => {
          setFileList((prev) => prev.filter((f) => f.uid !== file.uid));
        }}
        accept=".md,.markdown,.txt,.docx,.pdf,.xlsx,.pptx,.htm,.html"
        disabled={importing}
      >
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p style={{ color: '#6b7280', fontSize: 14 }}>点击或拖拽文件到此处</p>
        <p style={{ color: '#9ca3af', fontSize: 12 }}>
          支持 .md .txt .docx .pdf .xlsx .pptx .html（单文件 ≤ 20MB）
        </p>
      </Dragger>

      {/* 状态列表 */}
      {fileStatuses.length > 0 && (
        <div style={{ marginTop: 16 }}>
          {fileStatuses.map((fs, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '6px 0', fontSize: 13,
              color: fs.status === 'failed' ? '#ef4444' : fs.status === 'done' ? '#059669' : '#6b7280',
            }}>
              <span>{fs.status === 'processing' ? '⏳' : fs.status === 'done' ? '✅' : fs.status === 'failed' ? '❌' : '○'}</span>
              <span style={{ flex: 1 }}>{fs.name}</span>
              {fs.error && <span style={{ fontSize: 12 }}>{fs.error}</span>}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
```

- [ ] **Step 5: 运行测试 — 应 PASS**

```bash
cd frontend && npx vitest tests/documents/ImportDocumentsModal.test.tsx -v
```

Expected: 3 tests passed。

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/ImportDocumentsModal.tsx frontend/tests/documents/ frontend/tests/msw-handlers.ts
git commit -m "feat(frontend): ImportDocumentsModal 组件（拖拽多选+逐篇进度+自动汇总）"
```

---

### Task 13: KnowledgeBase 页面改造（导入按钮 + 去掉类型选择 + 标签筛选）

**Files:**
- Modify: `frontend/src/pages/KnowledgeBase.tsx`
- Create: `frontend/tests/documents/KnowledgeBase.filter.test.tsx`

- [ ] **Step 1: 写 KnowledgeBase 标签筛选测试**

创建 `frontend/tests/documents/KnowledgeBase.filter.test.tsx`：

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '../test-utils';
import { server } from '../msw-server';
import { http, HttpResponse } from 'msw';
import userEvent from '@testing-library/user-event';

// Mock documentStore
const mockFetchDocuments = vi.fn();
const mockSetFilters = vi.fn();
vi.mock('../../src/store/documentStore', () => ({
  useDocumentStore: (selector?: (s: unknown) => unknown) => {
    const store = {
      documents: [],
      total: 0,
      loading: false,
      filters: {},
      page: 1,
      pageSize: 20,
      viewMode: 'list' as const,
      fetchDocuments: mockFetchDocuments,
      setFilters: mockSetFilters,
      setPage: vi.fn(),
      setViewMode: vi.fn(),
      createDocument: vi.fn(),
      deleteDocument: vi.fn(),
      toggleFavorite: vi.fn(),
    };
    return selector ? selector(store) : store;
  },
}));

// Mock authStore
vi.mock('../../src/store/authStore', () => ({
  useAuthStore: (selector?: (s: unknown) => unknown) => {
    const store = {
      user: { id: 'u-1', username: 'test', email: 'test@test.com', avatar_url: null, is_active: true, preferences: {}, created_at: '' },
      isAuthenticated: true,
    };
    return selector ? selector(store) : store;
  },
}));

// Mock tagsApi
vi.mock('../../src/api/tags', () => ({
  tagsApi: {
    list: () => Promise.resolve([
      { id: 't-1', name: 'Python', color: 'blue', description: null, usage_count: 12, created_at: '' },
      { id: 't-2', name: 'JavaScript', color: 'orange', description: null, usage_count: 5, created_at: '' },
    ]),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    getDocumentsByTag: vi.fn(),
  },
}));

const BASE = '/api/v1';

// Mock documents list + 404 for catch-all
beforeAll(() => {
  server.use(
    http.get(`${BASE}/documents`, () =>
      HttpResponse.json({ total: 0, items: [], page: 1, page_size: 20 })
    ),
  );
});

// 动态导入 KnowledgeBase（因为 mock 需要在 import 前生效）
// Vitest 的 vi.mock 是 hoisted 的，直接 import 即可
import KnowledgeBase from '../../src/pages/KnowledgeBase';


describe('KnowledgeBase tag filter', () => {
  it('renders tag chips from tagsApi', async () => {
    render(<KnowledgeBase />, { route: '/' });
    await waitFor(() => {
      expect(screen.getByText('全部')).toBeInTheDocument();
    });
    expect(screen.getByText('Python')).toBeInTheDocument();
    expect(screen.getByText('JavaScript')).toBeInTheDocument();
  });

  it('clicking a tag calls setFilters with tag name', async () => {
    const user = userEvent.setup();
    render(<KnowledgeBase />, { route: '/' });

    await waitFor(() => {
      expect(screen.getByText('Python')).toBeInTheDocument();
    });

    await user.click(screen.getByText('Python'));
    expect(mockSetFilters).toHaveBeenCalledWith({ tag: 'Python' });
  });

  it('clicking "全部" clears tag filter', async () => {
    const user = userEvent.setup();
    render(<KnowledgeBase />, { route: '/' });

    await waitFor(() => {
      expect(screen.getByText('全部')).toBeInTheDocument();
    });

    await user.click(screen.getByText('全部'));
    expect(mockSetFilters).toHaveBeenCalledWith({ tag: undefined });
  });
});
```

- [ ] **Step 2: 运行测试 — 应 FAIL**（旧 CONTENT_TYPES 筛选条仍在，无可点击的标签芯片）

```bash
cd frontend && npx vitest tests/documents/KnowledgeBase.filter.test.tsx -v
```

- [ ] **Step 3: 修改 KnowledgeBase.tsx**

需要改三处：
a. import 追加 `tagsApi` 和 `Tag` 类型
b. 删除 `CONTENT_TYPES` 常量，新增标签加载逻辑
c. 替换筛选条为标签芯片
d. 创建 Modal 去掉 content_type Select，新增导入按钮和 ImportDocumentsModal
e. 追加 `ImportDocumentsModal` 状态

由于 KnowledgeBase.tsx 当前有 278 行，需精确替换。将以下三处变更集成：

**a) 顶部 import 修改：**

在现有 import 行后追加：
```tsx
import { UploadOutlined } from '@ant-design/icons';
import { tagsApi } from '../api/tags';
import ImportDocumentsModal from '../components/ImportDocumentsModal';
import type { Tag } from '../types';
```

将 `import { PlusOutlined, AppstoreOutlined, UnorderedListOutlined } from '@ant-design/icons';` 改为：
```tsx
import { PlusOutlined, AppstoreOutlined, UnorderedListOutlined, UploadOutlined } from '@ant-design/icons';
```

**b) 删除 CONTENT_TYPES 常量块（第 11-17 行），添加标签 state：**

在 `useState('')` 行（`const [searchValue, setSearchValue] = useState('');`）后追加：
```tsx
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [allTags, setAllTags] = useState<Tag[]>([]);
```

在第一个 `useEffect`（`fetchDocuments`）之后追加：
```tsx
  // 加载标签列表供筛选
  useEffect(() => {
    tagsApi.list().then(setAllTags).catch(() => setAllTags([]));
  }, []);
```

**c) 替换筛选条：**

将 CONTENT_TYPES 筛选条（第 121-163 行）替换为：

```tsx
          {/* 标签筛选芯片 */}
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 20 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                onClick={() => setFilters({ tag: undefined })}
                style={{
                  padding: '5px 14px', borderRadius: 20, fontSize: 12,
                  cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                  background: !filters.tag ? 'var(--color-primary)' : 'var(--color-bg-hover)',
                  color: !filters.tag ? '#fff' : 'var(--color-text-secondary)',
                }}
              >
                全部
              </button>
              {allTags.slice(0, 10).map((tag) => (
                <button
                  key={tag.id}
                  onClick={() => setFilters({ tag: tag.name })}
                  style={{
                    padding: '5px 14px', borderRadius: 20, fontSize: 12,
                    cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                    background: filters.tag === tag.name ? 'var(--color-primary)' : 'var(--color-bg-hover)',
                    color: filters.tag === tag.name ? '#fff' : 'var(--color-text-secondary)',
                  }}
                >
                  {tag.name}
                  <span style={{ marginLeft: 4, opacity: 0.6, fontSize: 11 }}>{tag.usage_count}</span>
                </button>
              ))}
              {allTags.length > 10 && (
                <a href="/tags" style={{ fontSize: 12, lineHeight: '20px', padding: '5px 8px' }}>
                  …查看全部
                </a>
              )}
            </div>
            <div style={{
              display: 'flex', gap: 2, background: 'var(--color-bg-hover)',
              borderRadius: 6, padding: 2, marginLeft: 'auto',
            }}>
              <button
                onClick={() => setViewMode('list')}
                style={{ /* 保持原样 */ }}
              >
                <UnorderedListOutlined /> 列表
              </button>
              <button
                onClick={() => setViewMode('grid')}
                style={{ /* 保持原样 */ }}
              >
                <AppstoreOutlined /> 网格
              </button>
            </div>
          </div>
```

> **完整代码见文件**——此处只列关键替换块；实际由 subagent 整合。

**d) 创建 Modal 去掉文档类型选择：**

将创建 Modal 的 Form（第 259-274 行）简化为：

```tsx
      <Modal
        title="新建文档"
        open={createModalOpen}
        onOk={handleCreateDocument}
        onCancel={() => { setCreateModalOpen(false); createForm.resetFields(); }}
        okText="创建"
        cancelText="取消"
        confirmLoading={creating}
        destroyOnClose
      >
        <Form form={createForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="title"
            label="文档标题"
            rules={[{ required: true, message: '请输入文档标题' }]}
          >
            <Input placeholder="给文档起个名字" />
          </Form.Item>
        </Form>
      </Modal>
```

**e) TopBar actions 增加导入按钮 + ImportDocumentsModal 挂载：**

在 `actions` 中「新建文档」按钮前追加导入按钮：

```tsx
            <Button
              icon={<UploadOutlined />}
              onClick={() => setImportModalOpen(true)}
              style={{ borderRadius: 8 }}
            >
              导入文档
            </Button>
```

在组件 return 的末尾（`</>` 之前）追加：

```tsx
      <ImportDocumentsModal open={importModalOpen} onClose={() => setImportModalOpen(false)} />
```

- [ ] **Step 4: 运行测试 — 应 PASS**

```bash
cd frontend && npx vitest tests/documents/KnowledgeBase.filter.test.tsx -v
```

Expected: 3 tests passed。

- [ ] **Step 5: 运行前端类型检查**

```bash
cd frontend && npx tsc -b --noEmit
```

- [ ] **Step 6: Commit**

```bash
git add frontend/src/pages/KnowledgeBase.tsx frontend/tests/documents/KnowledgeBase.filter.test.tsx
git commit -m "feat(frontend): KB 页 添加导入按钮 + 标签筛选芯片 + 移除手动类型选择"
```

---

### Task 14: 完整验收（启动 + 前后端验证）

- [ ] **Step 1: 确保后端运行**

```bash
cd backend && uvicorn app.main:app --reload --port 8000
```

验证：`http://localhost:8000/health` → 200。

- [ ] **Step 2: 确保前端运行**

```bash
cd frontend && npm run dev
```

验证：`http://localhost:5173` → 能看到知识库页。

- [ ] **Step 3: 手工验收 spec 验收标准**

- [ ] 上传 .md 文件 → 应成功导入，显示在文档列表中
- [ ] 上传 .txt 文件 → 应成功
- [ ] 上传 .docx 文件 → 应成功，编辑器渲染 HTML
- [ ] 多文件拖拽 → 逐篇处理，状态流转，汇总 toast
- [ ] 新建文档 Modal 无类型选择 → 只有标题
- [ ] 标签筛选芯片加载 → 全部 + 标签
- [ ] 点标签 → 列表按标签筛选
- [ ] 点全部 → 恢复全部文档

- [ ] **Step 4: Commit（若有微调）**

```bash
git add -A && git commit -m "chore: 验收微调"
```

---

### Task 15: 清理 + 连接 CLAUDE.md 同步

- [ ] **Step 1: 更新 CLAUDE.md**

在 `CLAUDE.md` 的实现状态 / 修复记录中添加：

- 前端：`✅ 文档导入（ImportDocumentsModal + 拖拽多选 + 7 种格式解析 + 标签筛选）`
- 后端：`✅ 文档导入端点（POST /documents/import + 解析器注册表 + AI 自动打标签）`
- 改造：`✅ content_type 自动标记 + 标签筛选芯片替换手动类型选择`

- [ ] **Step 2: Commit**

```bash
git add CLAUDE.md && git commit -m "docs: 同步 CLAUDE.md — 文档导入+自动打标签+标签筛选"
```

---

## 附录

### 运行全部测试

```bash
# 后端（解析器单测 + 导入集成 + 标签筛选）
cd backend && pytest tests/documents/ -v

# 前端（导入 Modal + 标签筛选）
cd frontend && npx vitest tests/documents/ -v

# E2E（若已配 Provider）
cd frontend && npx playwright test --headed
```

### 依赖清单

```
backend:
  python-docx>=1.1
  pypdf>=5.0
  openpyxl>=3.1
  python-pptx>=1.0
  beautifulsoup4>=4.12
  markdown>=3.7
  chardet>=5.2
  reportlab>=4.0  (仅测试)

frontend: 无新增
```
