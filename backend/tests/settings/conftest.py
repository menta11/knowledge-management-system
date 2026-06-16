"""设置模块专属 fixture — auth + provider 工厂 + MockAIAdapter"""

import pytest
from httpx import AsyncClient


# ── 登录 fixture ──────────────────────────────────────────────────

@pytest.fixture
async def auth_headers(client: AsyncClient) -> dict:
    """主测试用户"""
    await client.post("/api/v1/auth/register", json={
        "username": "settings_tester",
        "email": "settings_tester@test.com",
        "password": "Test@123456",
    })
    resp = await client.post("/api/v1/auth/login", json={
        "username": "settings_tester", "password": "Test@123456",
    })
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


# ── Provider 工厂 fixture ─────────────────────────────────────────

async def _create_provider(
    client: AsyncClient, headers: dict, name: str, provider_type: str = "openai",
    api_key: str = "sk-test-fake-key-1234567890",
    proto: str = "https",
) -> dict:
    """创建 provider 并返回响应体"""
    resp = await client.post("/api/v1/settings/ai/providers", json={
        "name": name,
        "provider_type": provider_type,
        "api_key": api_key,
        "base_url": f"{proto}://api.{'openai' if provider_type == 'openai' else provider_type}.com/v1",
        "default_model": "gpt-4",
    }, headers=headers)
    assert resp.status_code == 201, f"Failed to create provider '{name}': {resp.text}"
    return resp.json()


@pytest.fixture
async def sample_provider(client: AsyncClient, auth_headers: dict) -> dict:
    """创建一个默认 OpenAI 类型的 Provider"""
    return await _create_provider(client, auth_headers, "Test OpenAI")


@pytest.fixture
async def second_provider(client: AsyncClient, auth_headers: dict) -> dict:
    """创建第二个 Provider（anthropic 类型），用于互斥测试"""
    return await _create_provider(
        client, auth_headers, "Test Anthropic", provider_type="anthropic",
        api_key="sk-ant-test-key-123456",
    )


# ── Mock AI Adapter（用于 test_connection / fetch_models）──────────

class MockProviderAdapter:
    """模拟 AI Provider 适配器，用于 test_connection / fetch_models 端点测试。

    通过 monkeypatch 注入 `app.services.settings_service.create_provider`。
    """

    def __init__(
        self,
        test_success: bool = True,
        test_message: str = "OK",
        test_latency: float = 100.0,
        test_models_count: int = 3,
        models: list[dict] | None = None,
    ):
        self._test_success = test_success
        self._test_message = test_message
        self._test_latency = test_latency
        self._test_models_count = test_models_count
        self._models = models or [
            {"model_id": "mock-model", "display_name": "Mock Model", "model_type": "chat"},
            {"model_id": "mock-embedding", "display_name": "Mock Embedding", "model_type": "embedding"},
        ]

    async def test_connection(self) -> tuple[bool, str, float, int]:
        return self._test_success, self._test_message, self._test_latency, self._test_models_count

    async def fetch_models(self) -> list[dict]:
        return self._models


@pytest.fixture
def mock_adapter() -> MockProviderAdapter:
    """创建默认的成功 MockProviderAdapter"""
    return MockProviderAdapter()


@pytest.fixture
def failing_mock_adapter() -> MockProviderAdapter:
    """创建失败的 MockProviderAdapter"""
    return MockProviderAdapter(
        test_success=False,
        test_message="认证失败：API Key 无效",
        test_latency=89.5,
        test_models_count=0,
        models=[],
    )


@pytest.fixture
def patch_create_provider(monkeypatch, mock_adapter: MockProviderAdapter):
    """将 ai_providers.create_provider 替换为返回 mock 的工厂函数。

    settings_service 的 test_connection / fetch_models 在函数内部
    from app.services.ai_providers import create_provider，
    因此 monkeypatch 的 target 必须是 app.services.ai_providers.create_provider。
    """

    def _mock_create(provider_orm):
        return mock_adapter

    monkeypatch.setattr(
        "app.services.ai_providers.create_provider",
        _mock_create,
    )
    return mock_adapter


# ── 用户隔离测试 fixture ────────────────────────────────────────────


@pytest.fixture
async def second_auth_headers(client: AsyncClient) -> dict:
    """第二个测试用户"""
    await client.post("/api/v1/auth/register", json={
        "username": "settings_tester_2",
        "email": "settings_tester_2@test.com",
        "password": "Test@123456",
    })
    resp = await client.post("/api/v1/auth/login", json={
        "username": "settings_tester_2", "password": "Test@123456",
    })
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture
async def other_user_provider(client: AsyncClient, second_auth_headers: dict) -> dict:
    """属于第二个用户的 Provider，用于用户隔离测试"""
    return await _create_provider(client, second_auth_headers, "Other User Provider")
