"""协作模块专属 fixture"""

import uuid
from datetime import datetime, timedelta, timezone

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
    """主测试用户（collab_tester）"""
    return await _register_and_login(client, "collab_tester", "collab_tester@test.com")


@pytest.fixture
async def second_user(client: AsyncClient) -> dict:
    """第二个用户，被分享者"""
    headers = await _register_and_login(client, "collab_user2", "collab_user2@test.com")
    me = await client.get("/api/v1/auth/me", headers=headers)
    return {"headers": headers, "user_id": me.json()["id"]}


@pytest.fixture
async def third_user(client: AsyncClient) -> dict:
    """第三个用户，与被分享者/所有者都无关"""
    headers = await _register_and_login(client, "collab_user3", "collab_user3@test.com")
    me = await client.get("/api/v1/auth/me", headers=headers)
    return {"headers": headers, "user_id": me.json()["id"]}


@pytest.fixture
async def owned_doc(client: AsyncClient, auth_headers: dict) -> dict:
    """主用户拥有的文档"""
    resp = await client.post("/api/v1/documents", json={
        "title": "协作测试文档",
        "content": "这是协作测试的文档内容。",
        "content_type": "note",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()


@pytest.fixture
async def shared_doc(
    client: AsyncClient, auth_headers: dict, second_user: dict, owned_doc: dict
) -> dict:
    """主用户拥有的文档，已分享给 second_user（view 权限）"""
    future = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
    resp = await client.post("/api/v1/collaboration/shares", json={
        "document_id": owned_doc["id"],
        "shared_with": second_user["user_id"],
        "permission": "view",
        "expires_at": future,
    }, headers=auth_headers)
    assert resp.status_code == 201
    return {
        "doc": owned_doc,
        "share": resp.json(),
        "owner_headers": auth_headers,
        "shared_with_headers": second_user["headers"],
    }


@pytest.fixture
async def shared_with_comment_perm(
    client: AsyncClient, auth_headers: dict, second_user: dict, owned_doc: dict
) -> dict:
    """文档分享给 second_user（comment 权限）"""
    resp = await client.post("/api/v1/collaboration/shares", json={
        "document_id": owned_doc["id"],
        "shared_with": second_user["user_id"],
        "permission": "comment",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return {
        "doc": owned_doc,
        "share": resp.json(),
        "owner_headers": auth_headers,
        "shared_with_headers": second_user["headers"],
    }


@pytest.fixture
async def expired_share(
    client: AsyncClient, auth_headers: dict, second_user: dict, owned_doc: dict
) -> dict:
    """已过期的分享（用于过期相关用例）"""
    past = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    resp = await client.post("/api/v1/collaboration/shares", json={
        "document_id": owned_doc["id"],
        "shared_with": second_user["user_id"],
        "permission": "view",
        "expires_at": past,
    }, headers=auth_headers)
    # 过期时间校验：Pydantic 直接 422
    assert resp.status_code == 422
    return {"doc": owned_doc, "owner_headers": auth_headers}


@pytest.fixture
async def sample_comment(
    client: AsyncClient, auth_headers: dict, owned_doc: dict
) -> dict:
    """主用户在 owned_doc 上发表一条顶层评论"""
    resp = await client.post("/api/v1/collaboration/comments", json={
        "document_id": owned_doc["id"],
        "content": "这是一条测试评论",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()
