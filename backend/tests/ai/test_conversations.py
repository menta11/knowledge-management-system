"""AI 模块 — 对话管理 + 发送消息"""

import pytest
from httpx import AsyncClient
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_conversation import AIMessage
from tests.ai.conftest import MockAIAdapter


# ══════════════════════════════════════════════════════════════════
# 对话列表
# ══════════════════════════════════════════════════════════════════

class TestListConversations:
    """GET /api/v1/ai/conversations"""

    async def test_list_conversations_returns_flat_array(
        self, client: AsyncClient, auth_headers: dict,
        conv_id: str, patch_provider: MockAIAdapter,
    ):
        """TC-AI-001 获取对话列表 — 返回当前用户的对话数组"""
        resp = await client.get("/api/v1/ai/conversations", headers=auth_headers)

        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, list)
        assert len(data) >= 1
        conv = next(c for c in data if c["id"] == conv_id)
        assert conv["title"] == "测试对话"

    async def test_list_empty(self, client: AsyncClient, auth_headers: dict):
        """TC-AI-002 空列表 — 无对话时返回 []"""
        resp = await client.get("/api/v1/ai/conversations", headers=auth_headers)

        assert resp.status_code == 200
        assert resp.json() == []


# ══════════════════════════════════════════════════════════════════
# 创建对话
# ══════════════════════════════════════════════════════════════════

class TestCreateConversation:
    """POST /api/v1/ai/conversations"""

    async def test_create_with_title_and_provider(
        self, client: AsyncClient, auth_headers: dict,
        patch_provider: MockAIAdapter,
    ):
        """TC-AI-003 创建对话 — 带 title"""
        resp = await client.post("/api/v1/ai/conversations", json={
            "title": "新对话",
        }, headers=auth_headers)

        assert resp.status_code == 201
        data = resp.json()
        assert data["title"] == "新对话"
        assert "id" in data
        assert "created_at" in data

    async def test_create_minimal(self, client: AsyncClient, auth_headers: dict,
                                   patch_provider: MockAIAdapter):
        """TC-AI-004 创建对话 — 仅 title（最小字段）"""
        resp = await client.post("/api/v1/ai/conversations", json={
            "title": "最小对话",
        }, headers=auth_headers)

        assert resp.status_code == 201
        data = resp.json()
        assert data["title"] == "最小对话"
        assert data["provider_id"] is None
        assert data["model_name"] is None

    async def test_create_requires_auth(self, client: AsyncClient):
        """未登录返回 401"""
        resp = await client.post("/api/v1/ai/conversations", json={"title": "x"})
        assert resp.status_code in (401, 403)


# ══════════════════════════════════════════════════════════════════
# 删除对话
# ══════════════════════════════════════════════════════════════════

class TestDeleteConversation:
    """DELETE /api/v1/ai/conversations/{id}"""

    async def test_delete_success(
        self, client: AsyncClient, auth_headers: dict,
        conv_with_message: str, patch_provider: MockAIAdapter,
        db_session: AsyncSession,
    ):
        """TC-AI-005 删除对话 — 级联删除消息"""
        conv_id = conv_with_message

        # 验证有消息存在
        count_resp = await db_session.execute(
            select(func.count()).where(AIMessage.conversation_id == conv_id)
        )
        assert count_resp.scalar() == 2  # user + assistant

        resp = await client.delete(
            f"/api/v1/ai/conversations/{conv_id}", headers=auth_headers,
        )

        assert resp.status_code == 204
        assert resp.content == b""

        # 消息也一并删除
        count_resp = await db_session.execute(
            select(func.count()).where(AIMessage.conversation_id == conv_id)
        )
        assert count_resp.scalar() == 0

    async def test_delete_not_found(self, client: AsyncClient, auth_headers: dict):
        """TC-AI-006 删除不存在的对话 — 404"""
        fake_id = "00000000-0000-0000-0000-000000000000"
        resp = await client.delete(
            f"/api/v1/ai/conversations/{fake_id}", headers=auth_headers,
        )
        assert resp.status_code == 404


# ══════════════════════════════════════════════════════════════════
# 消息历史
# ══════════════════════════════════════════════════════════════════

class TestGetMessages:
    """GET /api/v1/ai/conversations/{id}/messages"""

    async def test_get_messages_with_data(
        self, client: AsyncClient, auth_headers: dict,
        conv_with_message: str,
    ):
        """TC-AI-007 获取消息历史 — 返回按时间升序的消息列表"""
        resp = await client.get(
            f"/api/v1/ai/conversations/{conv_with_message}/messages",
            headers=auth_headers,
        )

        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, list)
        assert len(data) == 2
        assert data[0]["role"] == "user"
        assert data[1]["role"] == "assistant"
        assert "id" in data[0]
        assert "content" in data[0]

    async def test_get_messages_empty(
        self, client: AsyncClient, auth_headers: dict, conv_id: str,
    ):
        """TC-AI-008 空对话 — 返回空数组"""
        resp = await client.get(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            headers=auth_headers,
        )

        assert resp.status_code == 200
        assert resp.json() == []

    async def test_get_messages_not_found(
        self, client: AsyncClient, auth_headers: dict,
    ):
        """对话不存在 — 404"""
        fake_id = "00000000-0000-0000-0000-000000000000"
        resp = await client.get(
            f"/api/v1/ai/conversations/{fake_id}/messages",
            headers=auth_headers,
        )
        assert resp.status_code == 404


# ══════════════════════════════════════════════════════════════════
# 发送消息
# ══════════════════════════════════════════════════════════════════

class TestSendMessage:
    """POST /api/v1/ai/conversations/{id}/messages"""

    async def test_send_message_success(
        self, client: AsyncClient, auth_headers: dict,
        conv_id: str, patch_provider: MockAIAdapter,
    ):
        """TC-AI-009 发送消息 — 保存 user + assistant 消息"""
        patch_provider._chat_response = "你好！有什么可以帮助你的？"

        resp = await client.post(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            json={"content": "你好"},
            headers=auth_headers,
        )

        assert resp.status_code == 200
        data = resp.json()
        assert data["role"] == "assistant"
        assert data["content"] == "你好！有什么可以帮助你的？"
        assert data["tokens_used"] == 100

        # 验证消息已持久化
        msgs = await client.get(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            headers=auth_headers,
        )
        assert len(msgs.json()) == 2

    async def test_send_message_with_document_id(
        self, client: AsyncClient, auth_headers: dict,
        conv_id: str, doc_id: str, patch_provider: MockAIAdapter,
    ):
        """TC-AI-010 发送消息 — 带 document_id 引用文档"""
        patch_provider._chat_response = "这篇文档主要讨论了..."

        resp = await client.post(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            json={"content": "这篇文章讲了什么？", "document_id": doc_id},
            headers=auth_headers,
        )

        assert resp.status_code == 200
        data = resp.json()
        assert data["role"] == "assistant"
        assert "文档" in data["content"]

        # 验证文档内容被注入到 prompt 中
        assert len(patch_provider.chat_calls) == 1
        system_content = patch_provider.chat_calls[0]["messages"][0]["content"]
        assert "测试文档" in system_content
        assert "测试文档的详细内容" in system_content

    async def test_send_message_auto_title(
        self, client: AsyncClient, auth_headers: dict,
        patch_provider: MockAIAdapter,
    ):
        """TC-AI-011 首条消息自动设标题（取消息前 100 字符）"""
        patch_provider._chat_response = "已收到。"

        # 创建无标题对话
        resp = await client.post("/api/v1/ai/conversations", json={
            "title": None,
        }, headers=auth_headers)
        conv_id = resp.json()["id"]

        msg = "这是用来测试自动标题功能的消息内容" * 3  # 超过 100 字符
        await client.post(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            json={"content": msg},
            headers=auth_headers,
        )

        # 检查标题已设置
        convs = await client.get("/api/v1/ai/conversations", headers=auth_headers)
        conv = next(c for c in convs.json() if c["id"] == conv_id)
        assert conv["title"] is not None
        assert len(conv["title"]) <= 100

    async def test_send_message_document_not_found(
        self, client: AsyncClient, auth_headers: dict,
        conv_id: str, patch_provider: MockAIAdapter,
    ):
        """TC-AI-012 document_id 对应的文档不存在 — 404"""
        fake_doc_id = "00000000-0000-0000-0000-000000000000"
        resp = await client.post(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            json={"content": "你好", "document_id": fake_doc_id},
            headers=auth_headers,
        )

        assert resp.status_code == 404
        assert "文档不存在" in resp.json()["detail"]

    async def test_send_message_conversation_not_found(
        self, client: AsyncClient, auth_headers: dict,
    ):
        """TC-AI-013 对话不存在 — 404"""
        fake_id = "00000000-0000-0000-0000-000000000000"
        resp = await client.post(
            f"/api/v1/ai/conversations/{fake_id}/messages",
            json={"content": "你好"},
            headers=auth_headers,
        )
        assert resp.status_code == 404

    async def test_send_message_provider_unavailable(
        self, client: AsyncClient, auth_headers: dict,
        conv_id: str, patch_provider: MockAIAdapter,
    ):
        """TC-AI-014 AI Provider 不可用 — 503"""
        patch_provider._chat_side_effect = ConnectionError("Mock connection error")

        resp = await client.post(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            json={"content": "你好"},
            headers=auth_headers,
        )

        assert resp.status_code == 503
        # 用户消息仍然保存了
        msgs = await client.get(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            headers=auth_headers,
        )
        assert len(msgs.json()) == 1  # 只有用户消息，没有 assistant
