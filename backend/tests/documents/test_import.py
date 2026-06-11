"""文档导入端点 + 标签筛选集成测试"""

import io

import pytest
from httpx import AsyncClient
from pypdf import PdfWriter


# ═���════════════════════════════════════════════════════════════════════
# 文档导入（POST /api/v1/documents/import）
# ══════════════════════════════════════════════════════════════════════


class TestImportMarkdown:
    """TC-IMP-001 ~ TC-IMP-004"""

    async def test_import_md_returns_201_with_document(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-IMP-001: 导入 Markdown 文件"""
        md_content = b"# Hello\n\nThis is a test document."
        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("test.md", md_content, "text/markdown")},
            headers=auth_headers,
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["document"]["title"] == "test"
        assert "<h1>Hello</h1>" in body["document"]["content"]
        assert body["document"]["content_type"] == "markdown"

    async def test_import_md_tag_status_no_provider(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-IMP-002: 无 AI Provider 时 tag_status 为 skipped"""
        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("doc.md", b"# Test\n\nContent.", "text/markdown")},
            headers=auth_headers,
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["tag_status"] == "skipped"
        assert body["document"]["id"] is not None

    async def test_import_txt_returns_plain_text(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-IMP-003: 导入 txt → plain_text 类型"""
        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("notes.txt", b"Line one.\n\nLine two.", "text/plain")},
            headers=auth_headers,
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["document"]["content_type"] == "plain_text"
        assert "<p>Line one.</p>" in body["document"]["content"]

    async def test_import_with_title_override(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-IMP-004: title 表单字段可覆盖文件名标题"""
        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("auto.md", b"# content", "text/markdown")},
            data={"title": "自定义标题"},
            headers=auth_headers,
        )
        assert resp.status_code == 201
        assert resp.json()["document"]["title"] == "自定义标题"


class TestImportEdgeCases:
    """TC-IMP-005 ~ TC-IMP-007"""

    async def test_unsupported_format(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-IMP-005: 不支持的格式 → 415"""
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
        """TC-IMP-006: 文件过大 → 413"""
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
        """TC-IMP-007: 空 PDF 提取不到文本 → 422"""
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


# ══════════════════════════════════════════════════════════════════════
# 标签筛选（GET /api/v1/documents?tag=xxx）
# ══════════════════════════════════════════════════════════════════════


class TestTagFilter:
    """TC-TAG-001 ~ TC-TAG-003"""

    async def test_filter_by_tag_returns_matching_docs(
        self, client: AsyncClient, tagged_docs: dict
    ):
        """TC-TAG-001: 按标签筛选返回匹配文档"""
        headers = tagged_docs["headers"]
        resp = await client.get("/api/v1/documents?tag=Python", headers=headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 2
        titles = [d["title"] for d in body["items"]]
        assert "Doc A" in titles
        assert "Doc B" in titles
        assert "Doc C" not in titles

    async def test_nonexistent_tag_returns_empty(
        self, client: AsyncClient, tagged_docs: dict
    ):
        """TC-TAG-002: 不存在的标签 → 空列表"""
        resp = await client.get(
            "/api/v1/documents?tag=NoSuchTag",
            headers=tagged_docs["headers"],
        )
        assert resp.status_code == 200
        assert resp.json()["total"] == 0

    async def test_tag_with_search_combined(
        self, client: AsyncClient, tagged_docs: dict
    ):
        """TC-TAG-003: tag + search 组合筛选"""
        headers = tagged_docs["headers"]
        resp = await client.get(
            "/api/v1/documents?tag=Python&search=Doc A",
            headers=headers,
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 1
        assert body["items"][0]["title"] == "Doc A"
