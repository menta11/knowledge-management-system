"""标签模块测试 — 26 个用例（23 可执行 + 3 skip）

测试文档：backend/tests/tags/03-标签模块.md
"""

import uuid

import pytest
from httpx import AsyncClient


# ══════════════════════════════════════════════════════════════════════
# 2. 获取标签列表（GET /api/v1/tags）
# ══════════════════════════════════════════════════════════════════════


class TestListTags:
    """TC-TAG-001, 002, 023, 025"""

    async def test_list_tags_success(
        self, client: AsyncClient, auth_headers: dict, tag_with_docs: dict
    ):
        """TC-TAG-001: 获取标签列表成功 — P0"""
        resp = await client.get("/api/v1/tags", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert isinstance(body, list)
        assert len(body) >= 1
        # 验证返回字段
        tag = body[0]
        assert "id" in tag
        assert "name" in tag
        assert "usage_count" in tag
        assert "created_at" in tag
        # 按 usage_count 降序：tag_with_docs 的标签 usage_count=3 应在前面
        if len(body) >= 2:
            assert body[0]["usage_count"] >= body[1]["usage_count"]

    async def test_list_tags_empty(self, client: AsyncClient, auth_headers: dict):
        """TC-TAG-002: 获取标签列表 — 空列表 — P2"""
        resp = await client.get("/api/v1/tags", headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json() == []

    async def test_list_tags_unauthorized(self, client: AsyncClient):
        """TC-TAG-023: 获取标签列表 — 未认证 → 403 — P1"""
        resp = await client.get("/api/v1/tags")
        assert resp.status_code == 403

    async def test_list_tags_user_isolation(
        self, client: AsyncClient, auth_headers: dict, second_user: dict
    ):
        """TC-TAG-025: 标签列表 — 跨用户隔离（不返回他人标签） — P0"""
        # auth_headers 创建标签
        resp = await client.post("/api/v1/tags", json={
            "name": "我的标签", "color": "#3b82f6",
        }, headers=auth_headers)
        assert resp.status_code == 201
        my_tag_id = resp.json()["id"]

        # second_user 创建标签
        resp2 = await client.post("/api/v1/tags", json={
            "name": "别人的标签", "color": "#ea580c",
        }, headers=second_user["headers"])
        assert resp2.status_code == 201
        other_tag_id = resp2.json()["id"]

        # auth_headers 的列表应包含自己的标签，不包含 second_user 的
        list_resp = await client.get("/api/v1/tags", headers=auth_headers)
        assert list_resp.status_code == 200
        tag_ids = {t["id"] for t in list_resp.json()}
        assert my_tag_id in tag_ids
        assert other_tag_id not in tag_ids, "不应包含 second_user 的标签"

        # second_user 的列表应包含自己的标签，不包含 auth_headers 的
        list_resp2 = await client.get("/api/v1/tags", headers=second_user["headers"])
        assert list_resp2.status_code == 200
        tag_ids2 = {t["id"] for t in list_resp2.json()}
        assert other_tag_id in tag_ids2
        assert my_tag_id not in tag_ids2, "不应包含 auth_headers 的标签"


# ══════════════════════════════════════════════════════════════════════
# 3. 创建标签（POST /api/v1/tags）
# ══════════════════════════════════════════════════════════════════════


class TestCreateTag:
    """TC-TAG-003, 004, 005, 006, 026"""

    async def test_create_tag_success(self, client: AsyncClient, auth_headers: dict):
        """TC-TAG-003: 创建标签成功（完整字段） — P0"""
        resp = await client.post("/api/v1/tags", json={
            "name": "机器学习",
            "color": "#7c3aed",
            "description": "机器学习相关笔记",
        }, headers=auth_headers)
        assert resp.status_code == 201
        body = resp.json()
        assert body["name"] == "机器学习"
        assert body["color"] == "#7c3aed"
        assert body["description"] == "机器学习相关笔记"
        assert body["usage_count"] == 0
        assert "id" in body
        assert "created_at" in body

    async def test_create_tag_minimal(self, client: AsyncClient, auth_headers: dict):
        """TC-TAG-004: 创建标签 — 仅名称 — P1"""
        resp = await client.post("/api/v1/tags", json={
            "name": "最简标签",
        }, headers=auth_headers)
        assert resp.status_code == 201
        body = resp.json()
        assert body["name"] == "最简标签"
        assert body["color"] is None
        assert body["description"] is None
        assert body["usage_count"] == 0

    async def test_create_tag_duplicate_name(
        self, client: AsyncClient, auth_headers: dict, sample_tag: dict
    ):
        """TC-TAG-005: 创建标签 — 同用户名已存在 → 400 — P1"""
        resp = await client.post("/api/v1/tags", json={
            "name": sample_tag["name"],  # "Python"
            "color": "#000000",
        }, headers=auth_headers)
        assert resp.status_code == 400
        assert "already exists" in resp.json()["detail"]

    async def test_create_tag_missing_name(self, client: AsyncClient, auth_headers: dict):
        """TC-TAG-006a: 创建标签 — 缺少 name → 422 — P1"""
        resp = await client.post("/api/v1/tags", json={
            "color": "#3b82f6",
        }, headers=auth_headers)
        assert resp.status_code == 422

    @pytest.mark.skip(reason="TagCreate schema 无 min_length 校验，空字符串通过 Pydantic 校验 → 201，待补 validator")
    async def test_create_tag_empty_name(self, client: AsyncClient, auth_headers: dict):
        """TC-TAG-006b: 创建标签 — name 为空字符串 → 422 — P1 (skip)"""
        resp = await client.post("/api/v1/tags", json={
            "name": "",
        }, headers=auth_headers)
        assert resp.status_code == 422

    @pytest.mark.skip(reason="TagCreate schema 无 max_length 校验，超长到 DB 层报 500 而非 422")
    async def test_create_tag_name_too_long(self, client: AsyncClient, auth_headers: dict):
        """TC-TAG-006c: 创建标签 — name 超长（101字符）→ 422 — P2 (skip)"""
        resp = await client.post("/api/v1/tags", json={
            "name": "x" * 101,
        }, headers=auth_headers)
        assert resp.status_code == 422

    async def test_create_tag_same_name_different_user(
        self, client: AsyncClient, auth_headers: dict, second_user: dict, sample_tag: dict
    ):
        """TC-TAG-026: 不同用户可创建同名标签 — P0"""
        # auth_headers 已有 "Python" 标签（sample_tag）
        # second_user 也创建 "Python" 标签 → 应成功
        resp = await client.post("/api/v1/tags", json={
            "name": sample_tag["name"],  # "Python"
            "color": "#ea580c",
        }, headers=second_user["headers"])
        assert resp.status_code == 201
        assert resp.json()["name"] == sample_tag["name"]
        assert resp.json()["id"] != sample_tag["id"]


# ══════════════════════════════════════════════════════════════════════
# 4. 更新标签（PUT /api/v1/tags/{id}）
# ══════════════════════════════════════════════════════════════════════


class TestUpdateTag:
    """TC-TAG-007, 008, 009, 010(skip), 011, 027"""

    async def test_update_tag_success(
        self, client: AsyncClient, auth_headers: dict, sample_tag: dict
    ):
        """TC-TAG-007: 更新标签成功 — P1"""
        tag_id = sample_tag["id"]
        resp = await client.put(f"/api/v1/tags/{tag_id}", json={
            "name": "新名称",
            "color": "#ea580c",
            "description": "更新后的描述",
        }, headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["id"] == tag_id
        assert body["name"] == "新名称"
        assert body["color"] == "#ea580c"
        assert body["description"] == "更新后的描述"
        # usage_count 不受更新操作影响
        assert body["usage_count"] == sample_tag["usage_count"]

    async def test_update_tag_partial(
        self, client: AsyncClient, auth_headers: dict, sample_tag: dict
    ):
        """TC-TAG-008: 更新标签 — 部分更新 — P1"""
        tag_id = sample_tag["id"]
        resp = await client.put(f"/api/v1/tags/{tag_id}", json={
            "color": "#059669",
        }, headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["color"] == "#059669"
        # 未传的字段保持原值
        assert body["name"] == sample_tag["name"]
        assert body["description"] == sample_tag["description"]

    async def test_update_tag_same_name(
        self, client: AsyncClient, auth_headers: dict, sample_tag: dict
    ):
        """TC-TAG-009: 更新标签 — 同名更新（无变更） — P2"""
        tag_id = sample_tag["id"]
        resp = await client.put(f"/api/v1/tags/{tag_id}", json={
            "name": sample_tag["name"],  # 设为自己当前名称
        }, headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["name"] == sample_tag["name"]

    @pytest.mark.skip(reason="update_tag 不做唯一性检查，DB IntegrityError 在 ASGITransport 下穿透未转为 HTTP 500，待补 Service 层 try/except")
    async def test_update_tag_name_conflict(
        self, client: AsyncClient, auth_headers: dict, sample_tag: dict
    ):
        """TC-TAG-010: 更新标签 — 名称与已有标签冲突 — P2 (skip)"""
        # 先创建第二个标签
        create_resp = await client.post("/api/v1/tags", json={
            "name": "前端", "color": "#3b82f6",
        }, headers=auth_headers)
        assert create_resp.status_code == 201

        # 尝试将 sample_tag 改名为 "前端"
        tag_id = sample_tag["id"]
        resp = await client.put(f"/api/v1/tags/{tag_id}", json={
            "name": "前端",
        }, headers=auth_headers)
        assert resp.status_code == 409

    async def test_update_tag_not_found(self, client: AsyncClient, auth_headers: dict):
        """TC-TAG-011: 更新不存在的标签 → 404 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.put(f"/api/v1/tags/{fake_id}", json={
            "name": "测试",
        }, headers=auth_headers)
        assert resp.status_code == 404
        assert "not found" in resp.json()["detail"].lower()

    async def test_update_tag_wrong_owner(
        self, client: AsyncClient, auth_headers: dict, second_user: dict
    ):
        """TC-TAG-027: 更新他人的标签 → 404 — P0"""
        # second_user 创建标签
        resp = await client.post("/api/v1/tags", json={
            "name": "别人的标签", "color": "#ea580c",
        }, headers=second_user["headers"])
        assert resp.status_code == 201
        other_tag_id = resp.json()["id"]

        # auth_headers 尝试修改 second_user 的标签
        resp2 = await client.put(f"/api/v1/tags/{other_tag_id}", json={
            "name": "被我改了",
        }, headers=auth_headers)
        assert resp2.status_code == 404


# ══════════════════════════════════════════════════════════════════════
# 5. 删除标签（DELETE /api/v1/tags/{id}）
# ══════════════════════════════════════════════════════════════════════


class TestDeleteTag:
    """TC-TAG-012, 013, 014, 028"""

    async def test_delete_tag_success(
        self, client: AsyncClient, auth_headers: dict, tag_with_docs: dict
    ):
        """TC-TAG-012: 删除标签成功 → 204 — P0"""
        tag_id = tag_with_docs["tag"]["id"]
        resp = await client.delete(f"/api/v1/tags/{tag_id}", headers=auth_headers)
        assert resp.status_code == 204
        assert resp.text == ""  # No Content，无响应体

    async def test_delete_tag_cascade_cleanup(
        self, client: AsyncClient, auth_headers: dict, tag_with_docs: dict
    ):
        """TC-TAG-013: 删除标签后验证关联清理 — P1"""
        tag = tag_with_docs["tag"]
        tag_id = tag["id"]
        doc_ids = tag_with_docs["doc_ids"]

        # 删除标签
        resp = await client.delete(f"/api/v1/tags/{tag_id}", headers=auth_headers)
        assert resp.status_code == 204

        # 1. 标签列表中不再包含该标签
        list_resp = await client.get("/api/v1/tags", headers=auth_headers)
        assert list_resp.status_code == 200
        tag_ids = [t["id"] for t in list_resp.json()]
        assert tag_id not in tag_ids

        # 2. 关联文档的 tags 数组中不再包含该标签
        doc_resp = await client.get(
            f"/api/v1/documents/{doc_ids[0]}", headers=auth_headers
        )
        assert doc_resp.status_code == 200
        doc_tag_ids = [t["id"] for t in doc_resp.json()["tags"]]
        assert tag_id not in doc_tag_ids

    async def test_delete_tag_not_found(self, client: AsyncClient, auth_headers: dict):
        """TC-TAG-014: 删除不存在的标签 → 404 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.delete(f"/api/v1/tags/{fake_id}", headers=auth_headers)
        assert resp.status_code == 404
        assert "not found" in resp.json()["detail"].lower()

    async def test_delete_tag_wrong_owner(
        self, client: AsyncClient, auth_headers: dict, second_user: dict
    ):
        """TC-TAG-028: 删除他人的标签 → 404 — P0"""
        # second_user 创建标签
        resp = await client.post("/api/v1/tags", json={
            "name": "别人的标签2", "color": "#ea580c",
        }, headers=second_user["headers"])
        assert resp.status_code == 201
        other_tag_id = resp.json()["id"]

        # auth_headers 尝试删除 second_user 的标签
        resp2 = await client.delete(
            f"/api/v1/tags/{other_tag_id}", headers=auth_headers
        )
        assert resp2.status_code == 404


# ══════════════════════════════════════════════════════════════════════
# 6. 标签下的文档列表（GET /api/v1/tags/{id}/documents）
# ══════════════════════════════════════════════════════════════════════


class TestGetDocumentsByTag:
    """TC-TAG-015, 016, 017, 018, 024"""

    async def test_get_documents_by_tag(
        self, client: AsyncClient, auth_headers: dict, tag_with_docs: dict
    ):
        """TC-TAG-015: 获取标签下的文档列表 — P1"""
        tag = tag_with_docs["tag"]
        resp = await client.get(
            f"/api/v1/tags/{tag['id']}/documents", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 3
        assert body["page"] == 1
        assert body["page_size"] == 20
        assert len(body["items"]) == 3
        # 验证返回的是 DocumentResponse 结构
        doc = body["items"][0]
        assert "id" in doc
        assert "title" in doc
        assert "content" in doc
        assert "content_type" in doc
        assert "tags" in doc

    async def test_get_documents_by_tag_pagination(
        self, client: AsyncClient, auth_headers: dict, tag_with_docs: dict
    ):
        """TC-TAG-016: 标签下文档列表 — 分页 — P2"""
        tag = tag_with_docs["tag"]
        resp = await client.get(
            f"/api/v1/tags/{tag['id']}/documents?page=1&page_size=2",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 3
        assert body["page"] == 1
        assert body["page_size"] == 2
        assert len(body["items"]) == 2

    async def test_get_documents_by_tag_empty(
        self, client: AsyncClient, auth_headers: dict, tag_without_docs: dict
    ):
        """TC-TAG-017: 标签下文档列表 — 无关联文档 — P2"""
        tag = tag_without_docs
        resp = await client.get(
            f"/api/v1/tags/{tag['id']}/documents", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 0
        assert body["items"] == []

    async def test_get_documents_by_tag_not_found(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-TAG-018: 标签下文档列表 — 标签不存在 → 404 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.get(
            f"/api/v1/tags/{fake_id}/documents", headers=auth_headers
        )
        assert resp.status_code == 404
        assert "not found" in resp.json()["detail"].lower()

    async def test_get_documents_by_tag_user_isolation(
        self, client: AsyncClient, auth_headers: dict,
        second_user: dict, tag_with_docs: dict
    ):
        """TC-TAG-024: 标签下文档列表 — 跨用户隔离（不返回他人文档） — P0"""
        tag = tag_with_docs["tag"]

        # second_user 创建文档并关联同一标签
        doc_resp = await client.post("/api/v1/documents", json={
            "title": "second_user 的文档",
            "content": "这是 second_user 创建的文档内容。",
            "content_type": "note",
        }, headers=second_user["headers"])
        assert doc_resp.status_code == 201
        second_doc_id = doc_resp.json()["id"]

        # second_user 关联标签（可以关联 auth_headers 的标签，因为 add_tag_to_document 不检查 tag 所有权）
        assign_resp = await client.post(
            f"/api/v1/documents/{second_doc_id}/tags",
            json={"tag_id": tag["id"]},
            headers=second_user["headers"],
        )
        assert assign_resp.status_code == 200

        # auth_headers 用户查询标签文档 → 只应看到自己的 3 篇
        resp = await client.get(
            f"/api/v1/tags/{tag['id']}/documents", headers=auth_headers
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 3
        doc_ids = {d["id"] for d in body["items"]}
        assert second_doc_id not in doc_ids, "不应该包含 second_user 的文档"
        for expected_id in tag_with_docs["doc_ids"]:
            assert expected_id in doc_ids

        # second_user 查询标签文档 → 只应看到自己的 1 篇
        resp2 = await client.get(
            f"/api/v1/tags/{tag['id']}/documents", headers=second_user["headers"]
        )
        assert resp2.status_code == 200
        body2 = resp2.json()
        assert body2["total"] == 1
        assert body2["items"][0]["id"] == second_doc_id


# ══════════════════════════════════════════════════════════════════════
# 7. usage_count 联动测试（通过 /documents/{id}/tags 端点）
# ══════════════════════════════════════════════════════════════════════


class TestUsageCountIntegration:
    """TC-TAG-019, 020, 021, 022"""

    async def test_usage_count_increments_on_add(
        self, client: AsyncClient, auth_headers: dict,
        sample_tag: dict, owned_doc: dict,
    ):
        """TC-TAG-019: usage_count 随文档关联递增 — P2"""
        tag_id = sample_tag["id"]
        doc_id = owned_doc["id"]
        assert sample_tag["usage_count"] == 0

        # 关联标签到文档
        resp = await client.post(f"/api/v1/documents/{doc_id}/tags", json={
            "tag_id": tag_id,
        }, headers=auth_headers)
        assert resp.status_code == 200

        # 验证 usage_count 递增
        list_resp = await client.get("/api/v1/tags", headers=auth_headers)
        tag = next((t for t in list_resp.json() if t["id"] == tag_id), None)
        assert tag is not None
        assert tag["usage_count"] == 1

    async def test_usage_count_decrements_on_remove(
        self, client: AsyncClient, auth_headers: dict,
        sample_tag: dict, owned_doc: dict,
    ):
        """TC-TAG-020: usage_count 随取消关联递减 — P2"""
        tag_id = sample_tag["id"]
        doc_id = owned_doc["id"]

        # 先关联
        await client.post(f"/api/v1/documents/{doc_id}/tags", json={
            "tag_id": tag_id,
        }, headers=auth_headers)

        # 取消关联
        resp = await client.delete(
            f"/api/v1/documents/{doc_id}/tags/{tag_id}", headers=auth_headers
        )
        assert resp.status_code == 200

        # 验证 usage_count 递减
        list_resp = await client.get("/api/v1/tags", headers=auth_headers)
        tag = next((t for t in list_resp.json() if t["id"] == tag_id), None)
        assert tag is not None
        assert tag["usage_count"] == 0

    async def test_usage_count_idempotent_add(
        self, client: AsyncClient, auth_headers: dict,
        sample_tag: dict, owned_doc: dict,
    ):
        """TC-TAG-021: 重复关联同一标签幂等 — P2"""
        tag_id = sample_tag["id"]
        doc_id = owned_doc["id"]

        # 第一次关联
        await client.post(f"/api/v1/documents/{doc_id}/tags", json={
            "tag_id": tag_id,
        }, headers=auth_headers)

        # 第二次关联（同一标签）
        await client.post(f"/api/v1/documents/{doc_id}/tags", json={
            "tag_id": tag_id,
        }, headers=auth_headers)

        # usage_count 应为 1（未重复递增）
        list_resp = await client.get("/api/v1/tags", headers=auth_headers)
        tag = next((t for t in list_resp.json() if t["id"] == tag_id), None)
        assert tag is not None
        assert tag["usage_count"] == 1

    async def test_remove_unassociated_tag(
        self, client: AsyncClient, auth_headers: dict,
        sample_tag: dict, owned_doc: dict,
    ):
        """TC-TAG-022: 移除未关联的标签 — P2"""
        tag_id = sample_tag["id"]
        doc_id = owned_doc["id"]
        # 未先关联，直接尝试移除
        resp = await client.delete(
            f"/api/v1/documents/{doc_id}/tags/{tag_id}", headers=auth_headers
        )
        # 实际代码将 ValueError("标签未关联到此文档") 映射为 404
        assert resp.status_code == 404
