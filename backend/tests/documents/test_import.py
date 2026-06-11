"""导入端点集成测试"""

import io

import pytest
from httpx import AsyncClient
from pypdf import PdfWriter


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
        assert body["document"]["id"] is not None

    async def test_import_txt_returns_plain_text(
        self, client: AsyncClient, auth_headers: dict
    ):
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
        """可覆盖标题"""
        resp = await client.post(
            "/api/v1/documents/import",
            files={"file": ("auto.md", b"# content", "text/markdown")},
            data={"title": "自定义标题"},
            headers=auth_headers,
        )
        assert resp.status_code == 201
        assert resp.json()["document"]["title"] == "自定义标题"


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
