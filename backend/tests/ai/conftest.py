"""AI 模块专属 fixture — MockAIAdapter + 登录 + 对话/文档工厂"""

import uuid
from typing import AsyncIterator

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_conversation import AIMessage
from app.services.ai_providers.base import BaseAIProvider


# ── Mock AI Provider 适配器 ──────────────────────────────────────

class MockAIAdapter(BaseAIProvider):
    """模拟 AI Provider，返回预设响应，不发起真实 API 请求。

    通过 monkeypatch 注入 `get_provider_for_conversation` / `get_default_adapter`。
    """

    def __init__(
        self,
        chat_response: str = "这是 AI 的预设回复内容。",
        tokens: int = 100,
        chat_side_effect: Exception | None = None,
    ):
        super().__init__(
            api_key="sk-mock",
            base_url=None,
            default_model="mock-model",
            temperature=0.7,
            max_tokens=16384,
            provider_type="openai",
            extra_config={},
        )
        self._chat_response = chat_response
        self._tokens = tokens
        self._chat_side_effect = chat_side_effect
        self.chat_calls: list[dict] = []

    async def chat(self, messages: list[dict], **kwargs) -> tuple[str, int]:
        self.chat_calls.append({"messages": messages, "kwargs": kwargs})
        if self._chat_side_effect:
            raise self._chat_side_effect
        return self._chat_response, self._tokens

    async def chat_stream(self, messages: list[dict], **kwargs) -> AsyncIterator[str]:
        yield self._chat_response

    async def test_connection(self) -> tuple[bool, str, float, int]:
        return True, "OK", 100.0, 3

    async def fetch_models(self) -> list[dict]:
        return [
            {"model_id": "mock-model", "display_name": "Mock Model", "model_type": "chat"},
        ]

    async def generate_embedding(self, text: str) -> list[float]:
        return [0.1] * 1536


# ── 登录 fixture ──────────────────────────────────────────────────

async def _register_and_login(client: AsyncClient, username: str) -> dict:
    """注册 + 登录，返回 headers"""
    await client.post("/api/v1/auth/register", json={
        "username": username,
        "email": f"{username}@test.com",
        "password": "Test@123456",
    })
    resp = await client.post("/api/v1/auth/login", json={
        "username": username, "password": "Test@123456",
    })
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture
async def auth_headers(client: AsyncClient) -> dict:
    """主测试用户"""
    return await _register_and_login(client, "ai_tester")


# ── AI Provider 注入 fixture ─────────────────────────────────────

@pytest.fixture
def mock_adapter():
    """创建默认的 MockAIAdapter 实例"""
    return MockAIAdapter()


@pytest.fixture
def patch_provider(monkeypatch, mock_adapter: MockAIAdapter):
    """将 get_provider_for_conversation 和 get_default_adapter 替换为 mock"""

    async def _mock_get_provider(*args, **kwargs):
        return mock_adapter

    monkeypatch.setattr(
        "app.services.ai_providers.get_provider_for_conversation",
        _mock_get_provider,
    )
    monkeypatch.setattr(
        "app.services.ai_providers.get_default_adapter",
        _mock_get_provider,
    )
    return mock_adapter


# ── 对话工厂 fixture ─────────────────────────────────────────────

@pytest.fixture
async def conv_id(
    client: AsyncClient,
    auth_headers: dict,
    patch_provider: MockAIAdapter,
) -> str:
    """创建一个对话，返回其 id"""
    resp = await client.post("/api/v1/ai/conversations", json={
        "title": "测试对话",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()["id"]


@pytest.fixture
async def conv_with_message(
    client: AsyncClient,
    auth_headers: dict,
    conv_id: str,
    patch_provider: MockAIAdapter,
) -> str:
    """创建一个已有 1 轮对话（user + assistant）的对话，返回其 id"""
    patch_provider._chat_response = "AI 的首次回复。"
    resp = await client.post(
        f"/api/v1/ai/conversations/{conv_id}/messages",
        json={"content": "你好"},
        headers=auth_headers,
    )
    assert resp.status_code == 200
    return conv_id


# ── 文档工厂 fixture ─────────────────────────────────────────────

@pytest.fixture
async def doc_id(client: AsyncClient, auth_headers: dict) -> str:
    """创建一个有内容的文档，返回其 id"""
    resp = await client.post("/api/v1/documents", json={
        "title": "测试文档",
        "content": "这是测试文档的详细内容，包含足够的文本用于 AI 分析。",
        "content_type": "note",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()["id"]


@pytest.fixture
async def second_doc_id(client: AsyncClient, auth_headers: dict) -> str:
    """创建第二篇文档"""
    resp = await client.post("/api/v1/documents", json={
        "title": "第二篇文档",
        "content": "这是第二篇文档的内容，用于对比测试。",
        "content_type": "note",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()["id"]


# ── 对话消息工厂（直接 DB 操作） ──────────────────────────────────

async def _add_message(
    db_session: AsyncSession, conv_id: uuid.UUID, role: str, content: str,
    tokens: int | None = None,
) -> AIMessage:
    msg = AIMessage(
        id=uuid.uuid4(),
        conversation_id=conv_id,
        role=role,
        content=content,
        tokens_used=tokens,
    )
    db_session.add(msg)
    await db_session.flush()
    return msg
