"""文档模块专属 fixture"""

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
    """主测试用户（doc_tester）"""
    return await _register_and_login(client, "doc_tester", "doc_tester@test.com")


@pytest.fixture
async def second_user(client: AsyncClient) -> dict:
    """第二个用户，返回 {headers, user_id}"""
    headers = await _register_and_login(client, "user2", "user2@test.com")
    me = await client.get("/api/v1/auth/me", headers=headers)
    return {"headers": headers, "user_id": me.json()["id"]}


@pytest.fixture
async def owned_doc_id(client: AsyncClient, auth_headers: dict) -> str:
    """创建一篇文档，返回其 id"""
    resp = await client.post("/api/v1/documents", json={
        "title": "测试文档",
        "content": "这是测试内容。",
        "content_type": "note",
    }, headers=auth_headers)
    assert resp.status_code == 201
    return resp.json()["id"]


@pytest.fixture
async def favorited_doc_id(client: AsyncClient, auth_headers: dict) -> str:
    """创建文档并收藏，返回文档 id"""
    resp = await client.post("/api/v1/documents", json={
        "title": "已收藏文档",
        "content": "这篇文档已被收藏。",
        "content_type": "note",
    }, headers=auth_headers)
    assert resp.status_code == 201
    doc_id = resp.json()["id"]
    fav_resp = await client.post(
        f"/api/v1/documents/{doc_id}/favorite", headers=auth_headers
    )
    assert fav_resp.status_code == 200
    assert fav_resp.json()["favorited"] is True
    return doc_id


@pytest.fixture
async def second_user_doc(client: AsyncClient, second_user: dict) -> dict:
    """第二个用户的文档，返回 {doc_id, headers(第二个用户), owner_headers(第二个用户)}"""
    headers = second_user["headers"]
    resp = await client.post("/api/v1/documents", json={
        "title": "用户2的文档",
        "content": "用户2的内容。",
        "content_type": "note",
        "is_public": False,
    }, headers=headers)
    return {"doc_id": resp.json()["id"], "headers": headers}


@pytest.fixture
async def second_user_public_doc(client: AsyncClient, second_user: dict) -> dict:
    """第二个用户的公开文档"""
    headers = second_user["headers"]
    resp = await client.post("/api/v1/documents", json={
        "title": "公开文档",
        "content": "公开内容。",
        "content_type": "note",
        "is_public": True,
    }, headers=headers)
    return {"doc_id": resp.json()["id"], "headers": headers}


@pytest.fixture
async def tagged_docs(client: AsyncClient, auth_headers: dict, db_session: AsyncSession) -> dict:
    """创建用户 + 标签 + 文档 + 关联，返回 {headers}"""
    from app.models.document import Document, DocumentTag
    from app.models.tag import Tag

    me = await client.get("/api/v1/auth/me", headers=auth_headers)
    owner_id = uuid.UUID(me.json()["id"])

    py_tag = Tag(id=uuid.uuid4(), name="Python", usage_count=0, owner_id=owner_id)
    js_tag = Tag(id=uuid.uuid4(), name="JavaScript", usage_count=0, owner_id=owner_id)
    db_session.add_all([py_tag, js_tag])
    await db_session.flush()

    docs_data = [
        ("Doc A", "Python"),
        ("Doc B", "Python"),
        ("Doc C", "JavaScript"),
    ]
    for title, tag_name in docs_data:
        doc = Document(
            id=uuid.uuid4(), owner_id=owner_id,
            title=title, content=f"Content of {title}", content_type="note",
        )
        db_session.add(doc)
        await db_session.flush()
        tag = py_tag if tag_name == "Python" else js_tag
        db_session.add(DocumentTag(document_id=doc.id, tag_id=tag.id))
        tag.usage_count = (tag.usage_count or 0) + 1

    await db_session.commit()
    return {"headers": auth_headers}
