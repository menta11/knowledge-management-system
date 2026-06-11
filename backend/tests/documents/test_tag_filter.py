"""文档列表标签筛选集成测试"""

import pytest
from httpx import AsyncClient


async def _register_and_login(client: AsyncClient, username: str) -> dict:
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
async def tagged_setup(client: AsyncClient, db_session) -> dict:
    """创建用户 + 标签 + 文档 + 关联"""
    import uuid as _uuid
    from sqlalchemy import select

    from app.models.document import Document, DocumentTag
    from app.models.tag import Tag

    # 注册 + 登录
    headers = await _register_and_login(client, "tagfilter")
    me = await client.get("/api/v1/auth/me", headers=headers)
    owner_id = _uuid.UUID(me.json()["id"])

    # 创建标签
    py_tag = Tag(id=_uuid.uuid4(), name="Python", usage_count=0)
    js_tag = Tag(id=_uuid.uuid4(), name="JavaScript", usage_count=0)
    db_session.add_all([py_tag, js_tag])
    await db_session.flush()

    # 创建文档并关联标签
    docs_data = [
        ("Doc A", "Python"),
        ("Doc B", "Python"),
        ("Doc C", "JavaScript"),
    ]
    for title, tag_name in docs_data:
        doc = Document(
            id=_uuid.uuid4(), owner_id=owner_id,
            title=title, content=f"Content of {title}", content_type="note",
        )
        db_session.add(doc)
        await db_session.flush()
        tag = py_tag if tag_name == "Python" else js_tag
        db_session.add(DocumentTag(document_id=doc.id, tag_id=tag.id))
        tag.usage_count = (tag.usage_count or 0) + 1

    await db_session.commit()

    return {"headers": headers}


class TestTagFilter:
    async def test_filter_by_tag_returns_matching_docs(
        self, client: AsyncClient, tagged_setup: dict
    ):
        headers = tagged_setup["headers"]
        resp = await client.get("/api/v1/documents?tag=Python", headers=headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 2
        titles = [d["title"] for d in body["items"]]
        assert "Doc A" in titles
        assert "Doc B" in titles
        assert "Doc C" not in titles

    async def test_nonexistent_tag_returns_empty(
        self, client: AsyncClient, tagged_setup: dict
    ):
        resp = await client.get(
            "/api/v1/documents?tag=NoSuchTag",
            headers=tagged_setup["headers"],
        )
        assert resp.status_code == 200
        assert resp.json()["total"] == 0

    async def test_tag_with_search_combined(
        self, client: AsyncClient, tagged_setup: dict
    ):
        headers = tagged_setup["headers"]
        resp = await client.get(
            "/api/v1/documents?tag=Python&search=Doc A",
            headers=headers,
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 1
        assert body["items"][0]["title"] == "Doc A"
