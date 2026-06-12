"""标签模块专属 fixture"""

import pytest
from httpx import AsyncClient


async def _register_and_login(
    client: AsyncClient, username: str, email: str | None = None, password: str = "Test@123456"
) -> dict:
    """注册 + 登录，返回带 Bearer Token 的 headers"""
    await client.post("/api/v1/auth/register", json={
        "username": username,
        "email": email or f"{username}@test.com",
        "password": password,
    })
    resp = await client.post("/api/v1/auth/login", json={
        "username": username, "password": password,
    })
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture
async def auth_headers(client: AsyncClient) -> dict:
    """主测试用户（tag_tester）"""
    return await _register_and_login(client, "tag_tester", "tag_tester@test.com")


@pytest.fixture
async def second_user(client: AsyncClient) -> dict:
    """第二个用户，用于验证标签为全局资源"""
    headers = await _register_and_login(client, "tag_user2", "tag_user2@test.com")
    me = await client.get("/api/v1/auth/me", headers=headers)
    return {"headers": headers, "user_id": me.json()["id"]}


@pytest.fixture
async def sample_tag(client: AsyncClient, auth_headers: dict) -> dict:
    """创建一个标签，返回完整响应体"""
    resp = await client.post("/api/v1/tags", json={
        "name": "Python",
        "color": "#3b82f6",
        "description": "Python 相关笔记",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()


@pytest.fixture
async def tag_without_docs(client: AsyncClient, auth_headers: dict) -> dict:
    """创建一个无文档关联的标签"""
    resp = await client.post("/api/v1/tags", json={
        "name": "空标签",
        "color": "#6b7280",
        "description": "无关联文档",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()


@pytest.fixture
async def tag_with_docs(client: AsyncClient, auth_headers: dict, sample_tag: dict) -> dict:
    """创建一个标签并关联 3 篇文档，返回 {tag, doc_ids, headers}"""
    tag = sample_tag
    doc_ids = []
    for i in range(3):
        # 创建文档
        doc_resp = await client.post("/api/v1/documents", json={
            "title": f"标签文档_{i+1}",
            "content": f"标签文档 {i+1} 的内容。",
            "content_type": "note",
        }, headers=auth_headers)
        assert doc_resp.status_code == 201
        doc_id = doc_resp.json()["id"]
        # 关联标签
        assign_resp = await client.post(f"/api/v1/documents/{doc_id}/tags", json={
            "tag_id": tag["id"],
        }, headers=auth_headers)
        assert assign_resp.status_code == 200, f"Failed to assign tag: {assign_resp.text}"
        doc_ids.append(doc_id)

    return {"tag": tag, "doc_ids": doc_ids, "headers": auth_headers}


@pytest.fixture
async def owned_doc(client: AsyncClient, auth_headers: dict) -> dict:
    """创建一篇文档，返回完整响应体"""
    resp = await client.post("/api/v1/documents", json={
        "title": "测试文档",
        "content": "这是测试内容。",
        "content_type": "note",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()
