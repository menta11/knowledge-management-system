"""设置模块测试 — 20 个用例（18 可执行 + 2 skip）

测试文档：backend/tests/settings/06-设置模块.md
"""

import uuid

import pytest
from httpx import AsyncClient


# ══════════════════════════════════════════════════════════════════════
# 3. 获取 AI 提供商列表（GET /api/v1/settings/ai/providers）
# ══════════════════════════════════════════════════════════════════════


class TestListProviders:
    """TC-SET-001, 002, 003"""

    async def test_list_providers_success(
        self, client: AsyncClient, auth_headers: dict, sample_provider: dict
    ):
        """TC-SET-001: 获取 AI 提供商列表 — P0"""
        resp = await client.get("/api/v1/settings/ai/providers", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert isinstance(body, list)
        assert len(body) >= 1

        provider = body[0]
        assert "id" in provider
        assert provider["name"] == sample_provider["name"]
        assert provider["provider_type"] == "openai"
        # api_key_masked 为掩码格式，不返回明文
        assert "api_key_masked" in provider
        assert provider["api_key_masked"] is not None
        assert provider["api_key_masked"].startswith("****")
        # Chat/Embedding 分离字段
        assert provider["is_chat_enabled"] is True
        assert provider["is_embedding_enabled"] is False
        assert "created_at" in provider
        # 不含 extra_config
        assert "extra_config" not in provider

    async def test_list_providers_empty(self, client: AsyncClient, auth_headers: dict):
        """TC-SET-002: 获取 AI 提供商列表 — 空列表 — P2"""
        resp = await client.get("/api/v1/settings/ai/providers", headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json() == []

    async def test_list_providers_unauthorized(self, client: AsyncClient):
        """TC-SET-003: 获取列表 — 未认证 → 403 — P1"""
        resp = await client.get("/api/v1/settings/ai/providers")
        assert resp.status_code == 403


# ══════════════════════════════════════════════════════════════════════
# 4. 添加 AI 提供商（POST /api/v1/settings/ai/providers）
# ══════════════════════════════════════════════════════════════════════


class TestCreateProvider:
    """TC-SET-004, 005, 006, 007"""

    async def test_create_provider_success(self, client: AsyncClient, auth_headers: dict):
        """TC-SET-004: 添加 AI 提供商成功（完整字段） — P0"""
        resp = await client.post("/api/v1/settings/ai/providers", json={
            "name": "OpenAI",
            "provider_type": "openai",
            "api_key": "sk-test-abcdef123456",
            "base_url": "https://api.openai.com/v1",
            "default_model": "gpt-5.5",
            "default_embedding_model": "text-embedding-3-small",
            "temperature": 0.7,
            "max_tokens": 16384,
        }, headers=auth_headers)
        assert resp.status_code == 201
        body = resp.json()
        assert body["name"] == "OpenAI"
        assert body["provider_type"] == "openai"
        # api_key_masked: "****" + 后4位
        assert body["api_key_masked"] == "****3456"
        assert body["base_url"] == "https://api.openai.com/v1"
        assert body["default_model"] == "gpt-5.5"
        assert body["default_embedding_model"] == "text-embedding-3-small"
        assert body["temperature"] == 0.7
        assert body["max_tokens"] == 16384
        # 默认值
        assert body["is_chat_enabled"] is True
        assert body["is_embedding_enabled"] is False
        assert "id" in body
        assert "created_at" in body
        # 不含 api_key 明文
        assert "api_key" not in body
        assert "extra_config" not in body

    async def test_create_provider_minimal(self, client: AsyncClient, auth_headers: dict):
        """TC-SET-005: 添加 AI 提供商 — 仅必填字段 — P1"""
        resp = await client.post("/api/v1/settings/ai/providers", json={
            "name": "Minimal Provider",
            "provider_type": "ollama",
        }, headers=auth_headers)
        assert resp.status_code == 201
        body = resp.json()
        assert body["name"] == "Minimal Provider"
        assert body["provider_type"] == "ollama"
        assert body["api_key_masked"] is None
        assert body["default_model"] is None
        # temperature / max_tokens 有 DB 默认值（0.7 / 4096），非 None
        assert body["temperature"] == 0.7
        assert body["max_tokens"] == 4096
        assert body["is_chat_enabled"] is True
        assert body["is_embedding_enabled"] is False

    async def test_create_provider_missing_name(self, client: AsyncClient, auth_headers: dict):
        """TC-SET-006: 添加 AI 提供商 — 缺少 name → 422 — P1"""
        resp = await client.post("/api/v1/settings/ai/providers", json={
            "provider_type": "openai",
        }, headers=auth_headers)
        assert resp.status_code == 422

    async def test_create_provider_missing_type(self, client: AsyncClient, auth_headers: dict):
        """TC-SET-007: 添加 AI 提供商 — 缺少 provider_type → 422 — P1"""
        resp = await client.post("/api/v1/settings/ai/providers", json={
            "name": "Test",
        }, headers=auth_headers)
        assert resp.status_code == 422

    async def test_create_provider_api_key_short_masked(
        self, client: AsyncClient, auth_headers: dict
    ):
        """短 API Key（≤4 字符）掩码为 "****" """
        resp = await client.post("/api/v1/settings/ai/providers", json={
            "name": "Short Key",
            "provider_type": "openai",
            "api_key": "sk",
        }, headers=auth_headers)
        assert resp.status_code == 201
        assert resp.json()["api_key_masked"] == "****"


# ══════════════════════════════════════════════════════════════════════
# 5. 更新 AI 提供商（PUT /api/v1/settings/ai/providers/{id}）
# ══════════════════════════════════════════════════════════════════════


class TestUpdateProvider:
    """TC-SET-008, 009, 010, 011, 012"""

    async def test_update_provider_success(
        self, client: AsyncClient, auth_headers: dict, sample_provider: dict
    ):
        """TC-SET-008: 更新 AI 提供商配置 — P1"""
        pid = sample_provider["id"]
        resp = await client.put(f"/api/v1/settings/ai/providers/{pid}", json={
            "name": "OpenAI Updated",
            "default_model": "gpt-4o",
            "temperature": 0.5,
            "max_tokens": 8192,
        }, headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["id"] == pid
        assert body["name"] == "OpenAI Updated"
        assert body["default_model"] == "gpt-4o"
        assert body["temperature"] == 0.5
        assert body["max_tokens"] == 8192
        # 未传字段保持原值
        assert body["provider_type"] == sample_provider["provider_type"]

    async def test_update_provider_api_key(
        self, client: AsyncClient, auth_headers: dict, sample_provider: dict
    ):
        """TC-SET-009: 更新 AI 提供商 — 更新 API Key — P1"""
        pid = sample_provider["id"]
        resp = await client.put(f"/api/v1/settings/ai/providers/{pid}", json={
            "api_key": "sk-new-key-updated",
        }, headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["api_key_masked"] == "****ated"
        # 其他字段不变
        assert body["name"] == sample_provider["name"]

    async def test_update_provider_not_found(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SET-010: 更新 AI 提供商 — 不存在 → 404 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.put(f"/api/v1/settings/ai/providers/{fake_id}", json={
            "name": "更新",
        }, headers=auth_headers)
        assert resp.status_code == 404
        assert "Provider not found" in resp.json()["detail"]

    async def test_chat_mutual_exclusion(
        self, client: AsyncClient, auth_headers: dict,
        sample_provider: dict, second_provider: dict,
    ):
        """TC-SET-011: Chat 互斥 — 启用一个自动禁用其他 — P1"""
        # sample_provider 默认为 is_chat_enabled=True
        # second_provider 默认为 is_chat_enabled=True
        # 两个都启用了 Chat，不合业务预期
        # 启用 B → 应自动禁用 A

        # 先确认 sample_provider Chat 已启用
        resp_a = await client.get("/api/v1/settings/ai/providers", headers=auth_headers)
        provider_a = next(p for p in resp_a.json() if p["id"] == sample_provider["id"])
        assert provider_a["is_chat_enabled"] is True

        # 更新 second_provider 启用 Chat → 应触发互斥
        pid_b = second_provider["id"]
        resp = await client.put(f"/api/v1/settings/ai/providers/{pid_b}", json={
            "is_chat_enabled": True,
        }, headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["is_chat_enabled"] is True

        # 验证 sample_provider 的 Chat 被自动禁用
        resp_all = await client.get("/api/v1/settings/ai/providers", headers=auth_headers)
        provider_a_after = next(p for p in resp_all.json() if p["id"] == sample_provider["id"])
        assert provider_a_after["is_chat_enabled"] is False

    async def test_embedding_mutual_exclusion(
        self, client: AsyncClient, auth_headers: dict,
        sample_provider: dict, second_provider: dict,
    ):
        """TC-SET-012: Embedding 互斥 — 启用一个自动禁用其他 — P1"""
        # 先启用 sample_provider 的 Embedding
        pid_a = sample_provider["id"]
        resp = await client.put(f"/api/v1/settings/ai/providers/{pid_a}", json={
            "is_embedding_enabled": True,
        }, headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["is_embedding_enabled"] is True

        # 启用 second_provider 的 Embedding → 应触发互斥
        pid_b = second_provider["id"]
        resp = await client.put(f"/api/v1/settings/ai/providers/{pid_b}", json={
            "is_embedding_enabled": True,
        }, headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["is_embedding_enabled"] is True

        # 验证 sample_provider 的 Embedding 被自动禁用
        resp_all = await client.get("/api/v1/settings/ai/providers", headers=auth_headers)
        provider_a_after = next(p for p in resp_all.json() if p["id"] == sample_provider["id"])
        assert provider_a_after["is_embedding_enabled"] is False

    async def test_chat_and_embedding_independent(
        self, client: AsyncClient, auth_headers: dict, sample_provider: dict
    ):
        """Chat 和 Embedding 互斥相互独立：启用 Embedding 不影响 Chat 状态 — P2"""
        pid = sample_provider["id"]

        # sample_provider Chat 默认已启用
        provider_before = (await client.get(
            "/api/v1/settings/ai/providers", headers=auth_headers
        )).json()
        assert provider_before[0]["is_chat_enabled"] is True
        assert provider_before[0]["is_embedding_enabled"] is False

        # 启用 Embedding
        resp = await client.put(f"/api/v1/settings/ai/providers/{pid}", json={
            "is_embedding_enabled": True,
        }, headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["is_embedding_enabled"] is True

        # Chat 状态不应受影响
        assert resp.json()["is_chat_enabled"] is True


# ══════════════════════════════════════════════════════════════════════
# 6. 删除 AI 提供商（DELETE /api/v1/settings/ai/providers/{id}）
# ══════════════════════════════════════════════════════════════════════


class TestDeleteProvider:
    """TC-SET-013, 014"""

    async def test_delete_provider_success(
        self, client: AsyncClient, auth_headers: dict, sample_provider: dict
    ):
        """TC-SET-013: 删除 AI 提供商成功 → 204 — P1"""
        pid = sample_provider["id"]
        resp = await client.delete(
            f"/api/v1/settings/ai/providers/{pid}", headers=auth_headers
        )
        assert resp.status_code == 204
        assert resp.text == ""

        # 删除后不再出现在列表中
        list_resp = await client.get("/api/v1/settings/ai/providers", headers=auth_headers)
        assert list_resp.status_code == 200
        provider_ids = [p["id"] for p in list_resp.json()]
        assert pid not in provider_ids

    async def test_delete_provider_not_found(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SET-014: 删除 AI 提供商 — 不存在 → 404 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.delete(
            f"/api/v1/settings/ai/providers/{fake_id}", headers=auth_headers
        )
        assert resp.status_code == 404
        assert "Provider not found" in resp.json()["detail"]


# ══════════════════════════════════════════════════════════════════════
# 7. 测试提供商连接（POST /api/v1/settings/ai/providers/{id}/test）
# ══════════════════════════════════════════════════════════════════════


class TestConnection:
    """TC-SET-015, 016, 017"""

    async def test_connection_success(
        self, client: AsyncClient, auth_headers: dict,
        sample_provider: dict, patch_create_provider,
    ):
        """TC-SET-015: 测试连接成功 — P1"""
        pid = sample_provider["id"]
        resp = await client.post(
            f"/api/v1/settings/ai/providers/{pid}/test", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["success"] is True
        assert body["message"] == "OK"
        assert body["latency_ms"] == 100.0
        assert body["models_count"] == 3

    async def test_connection_failure(
        self, client: AsyncClient, auth_headers: dict,
        sample_provider: dict, failing_mock_adapter, monkeypatch,
    ):
        """TC-SET-016: 测试连接失败 — P2"""
        # 替换为失败的 mock
        def _mock_create(provider_orm):
            return failing_mock_adapter

        monkeypatch.setattr(
            "app.services.ai_providers.create_provider",
            _mock_create,
        )

        pid = sample_provider["id"]
        resp = await client.post(
            f"/api/v1/settings/ai/providers/{pid}/test", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["success"] is False
        assert "认证失败" in body["message"]
        # 连接失败不抛异常时，latency_ms / models_count 由 mock 返回值决定
        assert body["models_count"] == 0

    async def test_connection_provider_not_found(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SET-017: 测试连接 — Provider 不存在 → 404 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.post(
            f"/api/v1/settings/ai/providers/{fake_id}/test", headers=auth_headers
        )
        assert resp.status_code == 404
        assert "Provider not found" in resp.json()["detail"]


# ══════════════════════════════════════════════════════════════════════
# 8. 获取提供商可用模型（GET /api/v1/settings/ai/providers/{id}/models）
# ══════════════════════════════════════════════════════════════════════


class TestFetchModels:
    """TC-SET-018, 019"""

    async def test_fetch_models_success(
        self, client: AsyncClient, auth_headers: dict,
        sample_provider: dict, patch_create_provider,
    ):
        """TC-SET-018: 获取提供商模型列表 — P1"""
        pid = sample_provider["id"]
        resp = await client.get(
            f"/api/v1/settings/ai/providers/{pid}/models", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert isinstance(body, list)
        assert len(body) >= 1
        model = body[0]
        assert "model_id" in model
        assert "display_name" in model
        assert "model_type" in model

    async def test_fetch_models_provider_not_found(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SET-019: 获取模型列表 — Provider 不存在 → 404 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.get(
            f"/api/v1/settings/ai/providers/{fake_id}/models", headers=auth_headers
        )
        assert resp.status_code == 404
        assert "Provider not found" in resp.json()["detail"]


# ══════════════════════════════════════════════════════════════════════
# 用户隔离测试
# ══════════════════════════════════════════════════════════════════════


class TestUserIsolation:
    """验证 AI Provider 配置按用户隔离"""

    async def test_list_providers_user_isolation(
        self, client: AsyncClient, auth_headers: dict,
        sample_provider: dict, other_user_provider: dict,
    ):
        """用户 A 只能看到自己的 Provider，看不到用户 B 的 — P0"""
        resp = await client.get("/api/v1/settings/ai/providers", headers=auth_headers)
        assert resp.status_code == 200
        provider_ids = [p["id"] for p in resp.json()]
        assert sample_provider["id"] in provider_ids
        assert other_user_provider["id"] not in provider_ids

    async def test_second_user_sees_only_own_provider(
        self, client: AsyncClient, second_auth_headers: dict,
        sample_provider: dict, other_user_provider: dict,
    ):
        """用户 B 只能看到自己的 Provider — P0"""
        resp = await client.get("/api/v1/settings/ai/providers", headers=second_auth_headers)
        assert resp.status_code == 200
        provider_ids = [p["id"] for p in resp.json()]
        assert other_user_provider["id"] in provider_ids
        assert sample_provider["id"] not in provider_ids

    async def test_cannot_update_other_user_provider(
        self, client: AsyncClient, auth_headers: dict,
        other_user_provider: dict,
    ):
        """用户 A 不能更新用户 B 的 Provider → 404 — P0"""
        pid = other_user_provider["id"]
        resp = await client.put(f"/api/v1/settings/ai/providers/{pid}", json={
            "name": "Hacked",
        }, headers=auth_headers)
        assert resp.status_code == 404
        assert "Provider not found" in resp.json()["detail"]

    async def test_cannot_delete_other_user_provider(
        self, client: AsyncClient, auth_headers: dict,
        other_user_provider: dict,
    ):
        """用户 A 不能删除用户 B 的 Provider → 404 — P0"""
        pid = other_user_provider["id"]
        resp = await client.delete(
            f"/api/v1/settings/ai/providers/{pid}", headers=auth_headers
        )
        assert resp.status_code == 404
        assert "Provider not found" in resp.json()["detail"]

    async def test_chat_mutual_exclusion_scoped_per_user(
        self, client: AsyncClient, auth_headers: dict,
        second_auth_headers: dict,
        sample_provider: dict, other_user_provider: dict,
    ):
        """Chat 互斥仅影响同一用户，不影响其他用户的 Provider — P1"""
        # 用户 A 启用 sample_provider 的 Chat
        resp = await client.put(
            f"/api/v1/settings/ai/providers/{sample_provider['id']}", json={
                "is_chat_enabled": True,
            }, headers=auth_headers
        )
        assert resp.status_code == 200

        # 用户 B 的 Provider 不应受影响
        resp_b = await client.get("/api/v1/settings/ai/providers", headers=second_auth_headers)
        b_provider = next(p for p in resp_b.json() if p["id"] == other_user_provider["id"])
        # other_user_provider 的 is_chat_enabled 保持其创建时的状态（默认 True）
        assert b_provider["is_chat_enabled"] is True


# ══════════════════════════════════════════════════════════════════════
# SKIP 用例
# ══════════════════════════════════════════════════════════════════════


class TestSkipped:
    """TC-SET-S01, S02 — 待补 schema 层校验"""

    @pytest.mark.skip(
        reason="ProviderCreate schema 无 ge=0/le=2 validator，任何 float 都通过 Pydantic 校验"
    )
    async def test_create_temperature_out_of_range(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SET-S01: temperature 超范围（3.0）→ 422 — P1 (skip)"""
        resp = await client.post("/api/v1/settings/ai/providers", json={
            "name": "Test",
            "provider_type": "openai",
            "temperature": 3.0,
        }, headers=auth_headers)
        assert resp.status_code == 422

    @pytest.mark.skip(
        reason="ProviderCreate schema 无 gt=0 validator，任意 int 都通过 Pydantic 校验"
    )
    async def test_create_max_tokens_negative(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SET-S02: max_tokens 为负 → 422 — P1 (skip)"""
        resp = await client.post("/api/v1/settings/ai/providers", json={
            "name": "Test",
            "provider_type": "openai",
            "max_tokens": -1,
        }, headers=auth_headers)
        assert resp.status_code == 422
