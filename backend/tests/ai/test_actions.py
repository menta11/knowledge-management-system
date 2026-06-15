"""AI 模块 — AI 操作（总结 / 标签 / 对比 / 关联 / 问答 / 模型列表）"""

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document import Document
from app.models.tag import Tag
from app.models.document import DocumentTag
from tests.ai.conftest import MockAIAdapter


# ══════════════════════════════════════════════════════════════════
# 总结文档
# ══════════════════════════════════════════════════════════════════

class TestSummarize:
    """POST /api/v1/ai/actions/summarize"""

    async def test_summarize_success(
        self, client: AsyncClient, auth_headers: dict,
        doc_id: str, patch_provider: MockAIAdapter,
        db_session: AsyncSession,
    ):
        """TC-AI-015 总结文档 — 返回摘要 + 回填 document.summary"""
        patch_provider._chat_response = "这是一份结构化的文档摘要。"

        resp = await client.post("/api/v1/ai/actions/summarize", json={
            "document_id": doc_id,
        }, headers=auth_headers)

        assert resp.status_code == 200
        data = resp.json()
        assert data["summary"] == "这是一份结构化的文档摘要。"

        # 验证 summary 已回填到文档
        from sqlalchemy import select as _select
        result = await db_session.execute(
            _select(Document).where(Document.id == doc_id)
        )
        doc = result.scalar_one_or_none()
        assert doc.summary == "这是一份结构化的文档摘要。"

    async def test_summarize_document_not_found(
        self, client: AsyncClient, auth_headers: dict,
    ):
        """TC-AI-016 文档不存在 — 404"""
        fake_id = "00000000-0000-0000-0000-000000000000"
        resp = await client.post("/api/v1/ai/actions/summarize", json={
            "document_id": fake_id,
        }, headers=auth_headers)

        assert resp.status_code == 404
        assert "文档不存在" in resp.json()["detail"]


# ══════════════════════════════════════════════════════════════════
# 生成标签
# ══════════════════════════════════════════════════════════════════

class TestGenerateTags:
    """POST /api/v1/ai/actions/tags"""

    async def test_generate_tags_create_new(
        self, client: AsyncClient, auth_headers: dict,
        doc_id: str, patch_provider: MockAIAdapter,
        db_session: AsyncSession,
    ):
        """TC-AI-017 生成标签 — LLM 返回全新标签，自动创建并关联"""
        patch_provider._chat_response = '["机器学习", "Python", "入门教程"]'

        resp = await client.post("/api/v1/ai/actions/tags", json={
            "document_id": doc_id,
        }, headers=auth_headers)

        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data["tags"], list)
        assert len(data["tags"]) == 3

        # 验证标签已写入 DB
        from sqlalchemy import select as _select
        for tag_name in ["机器学习", "Python", "入门教程"]:
            result = await db_session.execute(
                _select(Tag).where(Tag.name == tag_name)
            )
            tag = result.scalar_one_or_none()
            assert tag is not None, f"标签 '{tag_name}' 应该被创建"
            assert tag.usage_count == 1

        # 验证 DocumentTag 关联
        link_result = await db_session.execute(
            _select(DocumentTag).where(DocumentTag.document_id == doc_id)
        )
        assert len(link_result.scalars().all()) == 3

    async def test_generate_tags_reuse_existing(
        self, client: AsyncClient, auth_headers: dict,
        doc_id: str, patch_provider: MockAIAdapter,
        db_session: AsyncSession,
    ):
        """TC-AI-018 生成标签 — LLM 返回已有标签，复用而非重复创建"""
        me = await client.get("/api/v1/auth/me", headers=auth_headers)
        user_id = me.json()["id"]

        # 预先创建 "Python" 标签
        existing_tag = Tag(name="Python", usage_count=2, owner_id=user_id)
        db_session.add(existing_tag)
        await db_session.flush()

        patch_provider._chat_response = '["Python", "数据分析"]'

        resp = await client.post("/api/v1/ai/actions/tags", json={
            "document_id": doc_id,
        }, headers=auth_headers)

        assert resp.status_code == 200
        assert "Python" in resp.json()["tags"]
        assert "数据分析" in resp.json()["tags"]

        # "Python" 不应重复创建
        from sqlalchemy import select as _select, func
        count_result = await db_session.execute(
            _select(func.count()).where(Tag.name == "Python")
        )
        assert count_result.scalar() == 1

        # "Python" usage_count 从 2 增加到 3
        py_result = await db_session.execute(
            _select(Tag).where(Tag.name == "Python")
        )
        py_tag = py_result.scalar_one()
        assert py_tag.usage_count == 3

    async def test_generate_tags_document_not_found(
        self, client: AsyncClient, auth_headers: dict,
    ):
        """TC-AI-019 文档不存在 — 404"""
        fake_id = "00000000-0000-0000-0000-000000000000"
        resp = await client.post("/api/v1/ai/actions/tags", json={
            "document_id": fake_id,
        }, headers=auth_headers)

        assert resp.status_code == 404
        assert "文档不存在" in resp.json()["detail"]


# ══════════════════════════════════════════════════════════════════
# 对比文档
# ══════════════════════════════════════════════════════════════════

class TestCompare:
    """POST /api/v1/ai/actions/compare"""

    async def test_compare_success(
        self, client: AsyncClient, auth_headers: dict,
        doc_id: str, second_doc_id: str, patch_provider: MockAIAdapter,
    ):
        """TC-AI-020 对比文档 — 返回差异分析报告"""
        patch_provider._chat_response = "两篇文档的关键差异：..."

        resp = await client.post("/api/v1/ai/actions/compare", json={
            "document_id_a": doc_id,
            "document_id_b": second_doc_id,
        }, headers=auth_headers)

        assert resp.status_code == 200
        data = resp.json()
        assert "comparison" in data
        assert "关键差异" in data["comparison"]

    async def test_compare_doc_not_found(
        self, client: AsyncClient, auth_headers: dict,
        doc_id: str, patch_provider: MockAIAdapter,
    ):
        """TC-AI-021 文档 B 不存在 — 404"""
        fake_id = "00000000-0000-0000-0000-000000000000"
        resp = await client.post("/api/v1/ai/actions/compare", json={
            "document_id_a": doc_id,
            "document_id_b": fake_id,
        }, headers=auth_headers)

        assert resp.status_code == 404
        assert "文档不存在" in resp.json()["detail"]


# ══════════════════════════════════════════════════════════════════
# 发现关联
# ══════════════════════════════════════════════════════════════════

class TestRelate:
    """POST /api/v1/ai/actions/relate"""

    async def test_find_related_success(
        self, client: AsyncClient, auth_headers: dict,
        doc_id: str, second_doc_id: str, patch_provider: MockAIAdapter,
    ):
        """TC-AI-022 发现关联 — 返回相关文档列表"""
        import json as _json
        patch_provider._chat_response = _json.dumps([
            {"document_id": second_doc_id, "relevance": "high", "reason": "主题相关"},
        ])

        resp = await client.post("/api/v1/ai/actions/relate", json={
            "document_id": doc_id,
        }, headers=auth_headers)

        assert resp.status_code == 200
        data = resp.json()
        assert "related" in data
        assert isinstance(data["related"], list)


# ══════════════════════════════════════════════════════════════════
# 文档问答
# ══════════════════════════════════════════════════════════════════

class TestAsk:
    """POST /api/v1/ai/actions/ask"""

    async def test_ask_success(
        self, client: AsyncClient, auth_headers: dict,
        doc_id: str, patch_provider: MockAIAdapter,
    ):
        """TC-AI-023 文档问答 — 基于文档内容回答用户问题"""
        patch_provider._chat_response = "根据文档内容，答案是..."

        resp = await client.post("/api/v1/ai/actions/ask", json={
            "document_id": doc_id,
            "question": "这篇文章的核心观点是什么？",
        }, headers=auth_headers)

        assert resp.status_code == 200
        data = resp.json()
        assert data["answer"] == "根据文档内容，答案是..."

        # 验证文档内容被注入到 prompt
        assert len(patch_provider.chat_calls) >= 1
        last_call = patch_provider.chat_calls[-1]
        user_content = last_call["messages"][-1]["content"]
        assert "核心观点" in user_content
        assert "测试文档的详细内容" in user_content


# ══════════════════════════════════════════════════════════════════
# 模型列表
# ══════════════════════════════════════════════════════════════════

class TestModels:
    """GET /api/v1/ai/models"""

    async def test_get_models_empty(
        self, client: AsyncClient, auth_headers: dict,
    ):
        """TC-AI-024 获取模型列表 — 无 Provider 时返回空数组"""
        resp = await client.get("/api/v1/ai/models", headers=auth_headers)

        assert resp.status_code == 200
        assert resp.json() == []
