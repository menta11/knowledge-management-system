"""搜索模块专属 fixture"""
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
    """主测试用户（search_tester）"""
    return await _register_and_login(client, "search_tester", "search_tester@test.com")


@pytest.fixture
async def second_user(client: AsyncClient) -> dict:
    """第二个用户，返回 {headers, user_id}"""
    headers = await _register_and_login(client, "search_user2", "search_user2@test.com")
    me = await client.get("/api/v1/auth/me", headers=headers)
    return {"headers": headers, "user_id": me.json()["id"]}


@pytest.fixture
async def empty_user_headers(client: AsyncClient) -> dict:
    """第三用户（无文档），用于空数据测试"""
    return await _register_and_login(client, "search_empty", "search_empty@test.com")


@pytest.fixture
async def fulltext_docs(client: AsyncClient, auth_headers: dict) -> dict:
    """创建英文文档用于全文搜索测试，返回 {doc_ids, headers}

    PostgreSQL plainto_tsquery("english") 使用英文分词，因此文档内容需为英文。
    """
    doc_data = [
        ("machine learning intro", "machine learning is a branch of artificial intelligence"),
        ("deep learning notes", "deep learning is a subset of machine learning"),
        ("python programming", "python is a popular programming language"),
        ("test document one", "this is test content number one"),
        ("test document two", "this is test content number two"),
    ]
    doc_ids = []
    for title, content in doc_data:
        resp = await client.post("/api/v1/documents", json={
            "title": title, "content": content, "content_type": "note",
        }, headers=auth_headers)
        assert resp.status_code == 201, f"Failed to create doc '{title}': {resp.text}"
        doc_ids.append(resp.json()["id"])
    return {"doc_ids": doc_ids, "headers": auth_headers}


@pytest.fixture
async def second_user_doc(client: AsyncClient, second_user: dict) -> dict:
    """第二个用户的文档（供隔离测试）"""
    resp = await client.post("/api/v1/documents", json={
        "title": "machine learning secrets",
        "content": "secret ML content.",
        "content_type": "note",
        "is_public": False,
    }, headers=second_user["headers"])
    assert resp.status_code == 201
    return {"doc_id": resp.json()["id"], "headers": second_user["headers"]}


@pytest.fixture
async def visited_docs(client: AsyncClient, auth_headers: dict) -> dict:
    """创建文档并模拟访问（GET /documents/{id} 自动记录到 document_views），返回 {doc_ids, headers}"""
    doc_ids = []
    for i in range(3):
        resp = await client.post("/api/v1/documents", json={
            "title": f"recent doc {i+1}",
            "content": f"Content for recent document {i+1}.",
            "content_type": "note",
        }, headers=auth_headers)
        assert resp.status_code == 201
        doc_id = resp.json()["id"]
        # 通过 GET /documents/{id} 触发浏览记录
        await client.get(f"/api/v1/documents/{doc_id}", headers=auth_headers)
        doc_ids.append(doc_id)
    return {"doc_ids": doc_ids, "headers": auth_headers}
