"""搜索模块测试 — 16 个用例（13 可执行 + 3 skip）

测试文档：backend/tests/search/07-搜索模块.md
"""

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession


# ══════════════════════════════════════════════════════════════════════
# 3. 全文搜索（GET /api/v1/search）
# ══════════════════════════════════════════════════════════════════════


class TestFulltextSearch:
    """TC-SEARCH-001 ~ 006"""

    async def test_fulltext_search_success(
        self, client: AsyncClient, auth_headers: dict, fulltext_docs: dict
    ):
        """TC-SEARCH-001: 全文搜索成功 — P0"""
        resp = await client.get("/api/v1/search?q=machine", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert "items" in body
        assert "total" in body
        assert "page" in body
        assert "page_size" in body
        # 匹配 "machine learning intro" + "deep learning notes"（content 含 machine learning）
        assert body["total"] >= 1
        assert len(body["items"]) >= 1
        assert body["page"] == 1
        assert body["page_size"] == 20

        # 验证 DocumentResponse 字段
        for item in body["items"]:
            assert "id" in item
            assert "title" in item
            assert "content" in item
            assert "content_type" in item
            assert "owner_id" in item

    async def test_fulltext_search_no_match(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SEARCH-002: 全文搜索 — 无匹配 — P2"""
        resp = await client.get(
            "/api/v1/search?q=xyznonexistentterm999", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 0
        assert body["items"] == []
        assert body["page"] == 1

    async def test_fulltext_search_empty_query(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SEARCH-003: 全文搜索 — 空查询参数 → 422 — P2"""
        resp = await client.get("/api/v1/search?q=", headers=auth_headers)
        assert resp.status_code == 422

    async def test_fulltext_search_missing_query(
        self, client: AsyncClient, auth_headers: dict
    ):
        """全文搜索 — 缺失 q 参数 → 422 — P2"""
        resp = await client.get("/api/v1/search", headers=auth_headers)
        assert resp.status_code == 422

    async def test_fulltext_search_special_chars(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SEARCH-004: 全文搜索 — 特殊字符处理 — P2"""
        # O'Reilly 含单引号，参数化查询应安全处理
        resp = await client.get("/api/v1/search?q=O'Reilly", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] >= 0  # 无报错即为通过

    async def test_fulltext_search_pagination(
        self, client: AsyncClient, auth_headers: dict, fulltext_docs: dict
    ):
        """TC-SEARCH-005: 全文搜索 — 分页 — P2"""
        resp = await client.get(
            "/api/v1/search?q=test&page=1&page_size=2", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] >= 2  # test document one + two
        assert body["page"] == 1
        assert body["page_size"] == 2
        assert len(body["items"]) <= 2

    async def test_fulltext_search_user_isolation(
        self, client: AsyncClient, auth_headers: dict,
        fulltext_docs: dict, second_user_doc: dict
    ):
        """TC-SEARCH-006: 搜索结果不包含他人文档 — P2"""
        resp = await client.get(
            "/api/v1/search?q=machine", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()

        # 所有结果应只属于当前用户
        me = await client.get("/api/v1/auth/me", headers=auth_headers)
        my_id = me.json()["id"]

        for item in body["items"]:
            assert item["owner_id"] == my_id, "搜索结果不应包含其他用户的文档"

        # second_user 的文档不应在结果中
        item_ids = {item["id"] for item in body["items"]}
        assert second_user_doc["doc_id"] not in item_ids, "不应包含第二用户的文档"

    async def test_fulltext_search_content_type_filter(
        self, client: AsyncClient, auth_headers: dict, fulltext_docs: dict
    ):
        """全文搜索 — content_type 筛选 — P2"""
        resp = await client.get(
            "/api/v1/search?q=test&content_type=note", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] >= 2
        for item in body["items"]:
            assert item["content_type"] == "note"

    async def test_fulltext_search_unauthenticated(
        self, client: AsyncClient
    ):
        """全文搜索 — 未认证 → 403 — P1"""
        resp = await client.get("/api/v1/search?q=test")
        assert resp.status_code == 403


# ══════════════════════════════════════════════════════════════════════
# 4. 语义搜索（POST /api/v1/search/semantic）
# ══════════════════════════════════════════════════════════════════════


class TestSemanticSearch:
    """TC-SEARCH-007, 008(SKIP), 009(SKIP)"""

    async def test_semantic_search_no_provider(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SEARCH-007: 语义搜索 — 无 Embedding Provider → 200 [] — P1"""
        resp = await client.post("/api/v1/search/semantic", json={
            "query": "how to learn deep learning",
            "top_k": 5,
        }, headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert isinstance(body, list)
        assert body == []

    async def test_semantic_search_unauthenticated(
        self, client: AsyncClient
    ):
        """语义搜索 — 未认证 → 403 — P1"""
        resp = await client.post("/api/v1/search/semantic", json={
            "query": "test",
        })
        assert resp.status_code == 403

    @pytest.mark.skip(reason="需 Embedding Provider 生成查询向量 + 文档有 embedding")
    async def test_semantic_search_success(self):
        """TC-SEARCH-009: 语义搜索 — 成功 — P0 — SKIP"""
        pass

    @pytest.mark.skip(reason="需 Embedding Provider；无 Provider 时文档无 embedding 列数据")
    async def test_semantic_search_no_doc_embedding(self):
        """TC-SEARCH-008: 语义搜索 — 文档无 embedding — P2 — SKIP"""
        pass

    async def test_semantic_search_missing_query(
        self, client: AsyncClient, auth_headers: dict
    ):
        """语义搜索 — 缺失 query → 422 — P2"""
        resp = await client.post("/api/v1/search/semantic", json={
            "top_k": 5,
        }, headers=auth_headers)
        assert resp.status_code == 422


# ══════════════════════════════════════════════════════════════════════
# 5. 搜索建议/自动补全（GET /api/v1/search/suggestions）
# ══════════════════════════════════════════════════════════════════════


class TestSuggestions:
    """TC-SEARCH-010 ~ 013"""

    async def test_suggestions_success(
        self, client: AsyncClient, auth_headers: dict, fulltext_docs: dict
    ):
        """TC-SEARCH-010: 自动补全成功 — P1"""
        resp = await client.get(
            "/api/v1/search/suggestions?q=mach", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert isinstance(body, list)
        # 应返回标题含 "mach" 的文档标题（machine learning intro）
        # 纯字符串数组（list[str]）
        matching = [s for s in body if "mach" in s.lower()]
        assert len(matching) >= 1
        for item in body:
            assert isinstance(item, str)

    async def test_suggestions_single_char(
        self, client: AsyncClient, auth_headers: dict, fulltext_docs: dict
    ):
        """TC-SEARCH-011: 自动补全 — 单字符 — P3"""
        resp = await client.get(
            "/api/v1/search/suggestions?q=p", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert isinstance(body, list)
        # python programming 含 p
        matching = [s for s in body if "p" in s.lower()]
        assert len(matching) >= 1

    async def test_suggestions_no_match(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-SEARCH-012: 自动补全 — 无匹配 — P2"""
        resp = await client.get(
            "/api/v1/search/suggestions?q=zzznomatch999", headers=auth_headers
        )
        assert resp.status_code == 200
        assert resp.json() == []

    async def test_suggestions_user_isolation(
        self, client: AsyncClient, auth_headers: dict, second_user_doc: dict
    ):
        """TC-SEARCH-013: 自动补全 — 不返回他人文档 — P2"""
        resp = await client.get(
            "/api/v1/search/suggestions?q=machine", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        # 不应包含 second_user 的 "machine learning secrets"
        assert "machine learning secrets" not in body

    async def test_suggestions_unauthenticated(
        self, client: AsyncClient
    ):
        """自动补全 — 未认证 → 403 — P1"""
        resp = await client.get("/api/v1/search/suggestions?q=test")
        assert resp.status_code == 403

    async def test_suggestions_empty_query(
        self, client: AsyncClient, auth_headers: dict
    ):
        """自动补全 — 空查询 → 422 — P2"""
        resp = await client.get("/api/v1/search/suggestions?q=", headers=auth_headers)
        assert resp.status_code == 422


# ══════════════════════════════════════════════════════════════════════
# 6. 最近访问（GET /api/v1/search/recent）
# ══════════════════════════════════════════════════════════════════════


class TestRecent:
    """TC-SEARCH-014, 015, 016"""

    async def test_recent_success(
        self, client: AsyncClient, auth_headers: dict, visited_docs: dict
    ):
        """TC-SEARCH-014: 获取最近访问 — P1"""
        resp = await client.get("/api/v1/search/recent", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert isinstance(body, list)
        # 应返回已访问的文档（纯数组，非 {items: [...]}）
        assert len(body) >= 1
        # 验证 DocumentResponse 字段
        for item in body:
            assert "id" in item
            assert "title" in item
            assert "owner_id" in item

    async def test_recent_empty(
        self, client: AsyncClient, empty_user_headers: dict
    ):
        """TC-SEARCH-015: 最近访问 — 无记录 → [] — P3"""
        resp = await client.get("/api/v1/search/recent", headers=empty_user_headers)
        assert resp.status_code == 200
        assert resp.json() == []

    async def test_recent_limit(
        self, client: AsyncClient, auth_headers: dict, visited_docs: dict
    ):
        """TC-SEARCH-016: 最近访问 — limit 参数 — P2"""
        resp = await client.get(
            "/api/v1/search/recent?limit=2", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert len(body) <= 2

    async def test_recent_unauthenticated(
        self, client: AsyncClient
    ):
        """最近访问 — 未认证 → 403 — P1"""
        resp = await client.get("/api/v1/search/recent")
        assert resp.status_code == 403

    async def test_recent_user_isolation(
        self, client: AsyncClient, auth_headers: dict,
        visited_docs: dict, second_user: dict
    ):
        """最近访问 — 不返回其他用户的浏览记录 — P2"""
        resp = await client.get("/api/v1/search/recent", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        # 所有结果只属于当前用户
        me = await client.get("/api/v1/auth/me", headers=auth_headers)
        my_id = me.json()["id"]
        for item in body:
            assert item["owner_id"] == my_id
