"""文档模块专属 fixture"""

import pytest
from httpx import AsyncClient


@pytest.fixture
async def auth_headers(client: AsyncClient) -> dict:
    """注册 + 登录，返回带 token 的 headers"""
    await client.post("/api/v1/auth/register", json={
        "username": "doc_tester",
        "email": "doc_tester@test.com",
        "password": "Test@123456",
    })
    resp = await client.post("/api/v1/auth/login", json={
        "username": "doc_tester", "password": "Test@123456",
    })
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}
