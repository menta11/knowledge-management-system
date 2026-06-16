"""图谱模块专属 fixture"""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession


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
    """主测试用户（graph_tester）"""
    return await _register_and_login(client, "graph_tester", "graph_tester@test.com")


@pytest.fixture
async def second_user(client: AsyncClient) -> dict:
    """第二个用户，返回 {headers, user_id}"""
    headers = await _register_and_login(client, "graph_user2", "graph_user2@test.com")
    me = await client.get("/api/v1/auth/me", headers=headers)
    return {"headers": headers, "user_id": me.json()["id"]}


@pytest.fixture
async def empty_user_headers(client: AsyncClient) -> dict:
    """第三用户（无任何文档/关联），用于空数据测试"""
    return await _register_and_login(client, "graph_empty", "graph_empty@test.com")


@pytest.fixture
async def owned_doc_id(client: AsyncClient, auth_headers: dict) -> str:
    """创建一篇文档，返回其 id"""
    resp = await client.post("/api/v1/documents", json={
        "title": "图谱测试文档",
        "content": "这是图谱测试的内容。",
        "content_type": "note",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()["id"]


@pytest.fixture
async def second_user_doc_id(client: AsyncClient, second_user: dict) -> str:
    """第二个用户的文档 ID"""
    resp = await client.post("/api/v1/documents", json={
        "title": "用户2的文档",
        "content": "用户2的内容。",
        "content_type": "note",
        "is_public": False,
    }, headers=second_user["headers"])
    assert resp.status_code == 201
    return resp.json()["id"]


@pytest.fixture
async def connected_docs(client: AsyncClient, auth_headers: dict) -> dict:
    """创建两篇文档 + 一条边，返回 {source_id, target_id, edge_id, edge}"""
    # 创建两篇文档
    resp_a = await client.post("/api/v1/documents", json={
        "title": "源文档", "content": "源文档内容。", "content_type": "note",
    }, headers=auth_headers)
    assert resp_a.status_code == 201
    doc_a_id = resp_a.json()["id"]

    resp_b = await client.post("/api/v1/documents", json={
        "title": "目标文档", "content": "目标文档内容。", "content_type": "note",
    }, headers=auth_headers)
    assert resp_b.status_code == 201
    doc_b_id = resp_b.json()["id"]

    # 创建关联边
    resp_edge = await client.post("/api/v1/graph/edges", json={
        "source_id": doc_a_id,
        "target_id": doc_b_id,
        "relation_type": "related_to",
        "weight": 1.0,
    }, headers=auth_headers)
    assert resp_edge.status_code == 201

    return {
        "source_id": doc_a_id,
        "target_id": doc_b_id,
        "edge_id": resp_edge.json()["id"],
        "edge": resp_edge.json(),
    }


@pytest.fixture
async def three_docs_with_edges(client: AsyncClient, auth_headers: dict) -> dict:
    """创建 3 篇文档 + 2 条关联边（含不同 relation_type），返回 {doc_ids, edge_ids, headers}"""
    doc_ids = []
    for i in range(3):
        resp = await client.post("/api/v1/documents", json={
            "title": f"图谱文档_{i+1}",
            "content": f"图谱文档 {i+1} 的内容。",
            "content_type": "note",
        }, headers=auth_headers)
        assert resp.status_code == 201
        doc_ids.append(resp.json()["id"])

    edge_ids = []
    # 边1: doc_0 → doc_1 (related_to)
    resp1 = await client.post("/api/v1/graph/edges", json={
        "source_id": doc_ids[0],
        "target_id": doc_ids[1],
        "relation_type": "related_to",
        "weight": 0.8,
    }, headers=auth_headers)
    assert resp1.status_code == 201
    edge_ids.append(resp1.json()["id"])

    # 边2: doc_1 → doc_2 (depends_on)
    resp2 = await client.post("/api/v1/graph/edges", json={
        "source_id": doc_ids[1],
        "target_id": doc_ids[2],
        "relation_type": "depends_on",
        "weight": 0.6,
    }, headers=auth_headers)
    assert resp2.status_code == 201
    edge_ids.append(resp2.json()["id"])

    return {"doc_ids": doc_ids, "edge_ids": edge_ids, "headers": auth_headers}
