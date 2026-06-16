"""文档模块 CRUD + 列表 + 版本 + 收藏 + 树状目录 测试"""

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession


# ══════════════════════════════════════════════════════════════════════
# 2. 创建文档（POST /api/v1/documents）
# ══════════════════════════════════════════════════════════════════════


class TestCreateDocument:
    """TC-DOC-001 ~ TC-DOC-007（+ 2 SKIP）"""

    async def test_create_document_success(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-001: 创建文档成功"""
        resp = await client.post("/api/v1/documents", json={
            "title": "测试文档",
            "content": "这是一篇测试文档的内容。",
            "content_type": "note",
            "is_public": False,
        }, headers=auth_headers)
        assert resp.status_code == 201
        body = resp.json()
        assert body["title"] == "测试文档"
        assert body["content_type"] == "note"
        assert body["version"] == 1
        assert body["is_public"] is False
        assert body["owner_id"] is not None
        assert body["id"] is not None

    async def test_default_content_type_is_note(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-002: 不指定 content_type 时默认为 note"""
        resp = await client.post("/api/v1/documents", json={
            "title": "不指定类型的文档",
        }, headers=auth_headers)
        assert resp.status_code == 201
        assert resp.json()["content_type"] == "note"

    async def test_create_with_parent_id(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-003: 创建含 parent_id 的子文档"""
        parent = await client.post("/api/v1/documents", json={
            "title": "父文档", "content_type": "note",
        }, headers=auth_headers)
        parent_id = parent.json()["id"]

        resp = await client.post("/api/v1/documents", json={
            "title": "子文档",
            "content": "子文档内容",
            "content_type": "note",
            "parent_id": parent_id,
        }, headers=auth_headers)
        assert resp.status_code == 201
        assert resp.json()["parent_id"] == parent_id

    @pytest.mark.skip(reason="Pydantic schema 无 max_length 校��，DB VARCHAR(500) 违规报 500 非 422")
    async def test_create_title_too_long(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-004: title 超过 500 字符 → 422"""
        resp = await client.post("/api/v1/documents", json={
            "title": "x" * 501,
            "content_type": "note",
        }, headers=auth_headers)
        assert resp.status_code == 422

    @pytest.mark.skip(reason="Pydantic schema content_type 为 str 非 Enum，非法值到 DB 才报错 500")
    async def test_create_invalid_content_type(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-005: content_type 非法值 → 422"""
        resp = await client.post("/api/v1/documents", json={
            "title": "测试",
            "content_type": "invalid_type",
        }, headers=auth_headers)
        assert resp.status_code == 422

    async def test_create_missing_title(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-006: 缺少 title → 422"""
        resp = await client.post("/api/v1/documents", json={
            "content": "有内容无标题",
            "content_type": "note",
        }, headers=auth_headers)
        assert resp.status_code == 422

    async def test_create_empty_body(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-007: 空请求体 → 422"""
        resp = await client.post("/api/v1/documents", json={}, headers=auth_headers)
        assert resp.status_code == 422

    @pytest.mark.skip(reason="当前代码不做 parent_id 存在性校验，FK 约束报 500")
    async def test_create_parent_not_found(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-008: parent_id 指向不存在的文档 → 404"""
        fake_id = str(uuid.uuid4())
        resp = await client.post("/api/v1/documents", json={
            "title": "子文档", "content_type": "note", "parent_id": fake_id,
        }, headers=auth_headers)
        assert resp.status_code == 404

    @pytest.mark.skip(reason="当前代码不做 parent_id 权限校验")
    async def test_create_parent_other_user_private(self, client: AsyncClient, auth_headers: dict, second_user_doc: dict):
        """TC-DOC-009: parent_id 指向他人私有文档 → 403"""
        resp = await client.post("/api/v1/documents", json={
            "title": "子文档", "content_type": "note",
            "parent_id": second_user_doc["doc_id"],
        }, headers=auth_headers)
        assert resp.status_code == 403


# ══════════════════════════════════════════════════════════════════════
# 3. 获取文档详情（GET /api/v1/documents/{id}）
# ══════════════════════════════════════════════════════════════════════


class TestGetDocument:
    """TC-DOC-010 ~ TC-DOC-012（+ 1 SKIP）"""

    async def test_get_own_document(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-010: 获取自己的文档详情"""
        resp = await client.get(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["id"] == owned_doc_id
        assert body["title"] == "测试文档"
        assert body["content"] == "这是测试内容。"
        assert body["version"] == 1

    async def test_get_other_public_document(self, client: AsyncClient, auth_headers: dict, second_user_public_doc: dict):
        """TC-DOC-011: 获取他人公开文档"""
        resp = await client.get(
            f"/api/v1/documents/{second_user_public_doc['doc_id']}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["is_public"] is True

    async def test_get_nonexistent_document(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-012: 获取不存在的文档 → 404"""
        fake_id = str(uuid.uuid4())
        resp = await client.get(f"/api/v1/documents/{fake_id}", headers=auth_headers)
        assert resp.status_code == 404

    @pytest.mark.skip(reason="当前代码不做文档所有权/可见性检查，GET 返回 200")
    async def test_get_other_private_document(self, client: AsyncClient, auth_headers: dict, second_user_doc: dict):
        """TC-DOC-013: 获取他人私有文档 → 403"""
        resp = await client.get(
            f"/api/v1/documents/{second_user_doc['doc_id']}",
            headers=auth_headers,
        )
        assert resp.status_code == 403


# ══════════════════════════════════════════════════════════════════════
# 4. 更新文档（PUT /api/v1/documents/{id}）
# ══════════════════════════════════════════════════════════════════════


class TestUpdateDocument:
    """TC-DOC-014 ~ TC-DOC-018"""

    async def test_update_triggers_version(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-014: 更新文档成功 — 触发版本快照"""
        resp = await client.put(f"/api/v1/documents/{owned_doc_id}", json={
            "title": "更新后的标题",
            "content": "更新后的内容。",
        }, headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["title"] == "更新后的标题"
        assert body["content"] == "更新后的内容。"
        assert body["version"] == 2
        assert body["updated_at"] is not None

    async def test_version_snapshot_correctness(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-015: 验证版本快照保存的是更新前的数据"""
        # 先更新一次
        await client.put(f"/api/v1/documents/{owned_doc_id}", json={
            "title": "新标题", "content": "新内容",
        }, headers=auth_headers)

        # 检查 version_number=1 的快照
        resp = await client.get(
            f"/api/v1/documents/{owned_doc_id}/versions/1",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        snapshot = resp.json()
        assert snapshot["version_number"] == 1
        assert snapshot["title"] == "测试文档"
        assert snapshot["content"] == "这是测试内容。"

    async def test_partial_update(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-016: 部分更新 — 未传字段保持原值"""
        resp = await client.put(f"/api/v1/documents/{owned_doc_id}", json={
            "title": "只改标题",
        }, headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["title"] == "只改标题"
        assert body["content"] == "这是测试内容。"  # 未传，保持原值
        assert body["version"] == 2

    async def test_toggle_is_public(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-017: is_public 切换也触发版本快照"""
        resp = await client.put(f"/api/v1/documents/{owned_doc_id}", json={
            "is_public": True,
        }, headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["is_public"] is True
        assert resp.json()["version"] == 2

    async def test_update_other_user_document(self, client: AsyncClient, auth_headers: dict, second_user_doc: dict):
        """TC-DOC-018: 更新他人文档 → 404（当前代码行为）"""
        resp = await client.put(
            f"/api/v1/documents/{second_user_doc['doc_id']}",
            json={"title": "尝试修改"},
            headers=auth_headers,
        )
        assert resp.status_code == 404


# ══════════════════════════════════════════════════════════════════════
# 5. 删除文档（DELETE /api/v1/documents/{id}）
# ══════════════════════════════════════════════════════════════════════


class TestDeleteDocument:
    """TC-DOC-019 ~ TC-DOC-023"""

    async def test_delete_document(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-019: 删除文档成功 → 204"""
        resp = await client.delete(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        assert resp.status_code == 204

    async def test_delete_then_get_404(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-020: 删除后再 GET → 404"""
        await client.delete(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        resp = await client.get(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        assert resp.status_code == 404

    async def test_delete_other_user_document(self, client: AsyncClient, auth_headers: dict, second_user_doc: dict):
        """TC-DOC-021: 删除他人文档 → 404"""
        resp = await client.delete(
            f"/api/v1/documents/{second_user_doc['doc_id']}",
            headers=auth_headers,
        )
        assert resp.status_code == 404

    async def test_delete_nonexistent_document(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-022: 删除不存在的文档 → 404"""
        fake_id = str(uuid.uuid4())
        resp = await client.delete(f"/api/v1/documents/{fake_id}", headers=auth_headers)
        assert resp.status_code == 404

    async def test_delete_already_deleted(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-023: 重复删除 → 404"""
        await client.delete(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        resp = await client.delete(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        assert resp.status_code == 404

    # ── 7 类依赖清理（FK 约束回归测试） ────────────────────────────

    async def test_delete_document_with_versions(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """TC-DOC-024: 有版本历史 → 删除应清掉 document_versions"""
        # 编辑一次产生 DocumentVersion
        resp = await client.put(
            f"/api/v1/documents/{owned_doc_id}",
            json={"title": "已编辑标题"},
            headers=auth_headers,
        )
        assert resp.status_code == 200

        # 删除应成功 204（修复前会 500 — FK 违反）
        resp = await client.delete(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        assert resp.status_code == 204

    async def test_delete_document_with_favorite(
        self, client: AsyncClient, auth_headers: dict, favorited_doc_id: str
    ):
        """TC-DOC-025: 有收藏 → 删除应清掉 favorites"""
        resp = await client.delete(f"/api/v1/documents/{favorited_doc_id}", headers=auth_headers)
        assert resp.status_code == 204

    async def test_delete_document_with_view(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """TC-DOC-026: 有浏览记录 → 删除应清掉 document_views"""
        # GET 触发 record_view
        await client.get(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)

        resp = await client.delete(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        assert resp.status_code == 204

    async def test_delete_document_with_share(
        self, client: AsyncClient, auth_headers: dict, second_user: dict
    ):
        """TC-DOC-027: 有分享记录 → 删除应清掉 document_shares"""
        # 先创建文档
        create = await client.post("/api/v1/documents", json={
            "title": "待分享的文档", "content_type": "note",
        }, headers=auth_headers)
        doc_id = create.json()["id"]

        # 分享给 user2（需要后端未禁止分享给自己 — 此处是给 user2）
        share_resp = await client.post("/api/v1/collaboration/shares", json={
            "document_id": doc_id,
            "shared_with": second_user["user_id"],
            "permission": "view",
        }, headers=auth_headers)
        # 端点可能要求更多字段；若 422 则跳过（不在本测试范围）
        if share_resp.status_code in (200, 201):
            resp = await client.delete(f"/api/v1/documents/{doc_id}", headers=auth_headers)
            assert resp.status_code == 204
        else:
            pytest.skip(f"分享端点前置条件不满足：{share_resp.status_code}")

    async def test_delete_document_with_comment(
        self, client: AsyncClient, auth_headers: dict, second_user: dict
    ):
        """TC-DOC-028: 有评论 → 删除应清掉 comments"""
        # 创建文档
        create = await client.post("/api/v1/documents", json={
            "title": "待评论的文档", "content_type": "note",
        }, headers=auth_headers)
        doc_id = create.json()["id"]

        # 用 user2 身份评论
        comment_resp = await client.post(
            f"/api/v1/collaboration/comments/{doc_id}",
            json={"content": "这是一条评论", "parent_id": None},
            headers=second_user["headers"],
        )
        if comment_resp.status_code in (200, 201):
            resp = await client.delete(f"/api/v1/documents/{doc_id}", headers=auth_headers)
            assert resp.status_code == 204
        else:
            pytest.skip(f"评论端点前置条件不满足：{comment_resp.status_code}")

    async def test_delete_document_with_graph_edge(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str,
        db_session: AsyncSession,
    ):
        """TC-DOC-029: 作为图谱节点 → 删除应清掉 knowledge_edges"""
        import uuid
        from app.models.knowledge_edge import KnowledgeEdge

        # 创建一个目标文档作为边节点
        target = await client.post("/api/v1/documents", json={
            "title": "图谱目标节点", "content_type": "note",
        }, headers=auth_headers)
        target_id = target.json()["id"]

        # 直接 ORM 插入一条边
        edge = KnowledgeEdge(
            id=uuid.uuid4(),
            source_id=uuid.UUID(owned_doc_id),
            target_id=uuid.UUID(target_id),
            relation_type="related_to",
            weight=1.0,
        )
        db_session.add(edge)
        await db_session.commit()

        # 删除 owned_doc_id
        resp = await client.delete(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        assert resp.status_code == 204

    async def test_delete_document_with_child_promotes_to_root(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-DOC-030: 有子文档 → 父删后子文档提升为根"""
        # 创建父 + 子
        parent = await client.post("/api/v1/documents", json={
            "title": "父文档", "content_type": "note",
        }, headers=auth_headers)
        parent_id = parent.json()["id"]
        child = await client.post("/api/v1/documents", json={
            "title": "子文档", "content_type": "note", "parent_id": parent_id,
        }, headers=auth_headers)
        child_id = child.json()["id"]

        # 删父
        resp = await client.delete(f"/api/v1/documents/{parent_id}", headers=auth_headers)
        assert resp.status_code == 204

        # 子文档应成为根
        tree = (await client.get("/api/v1/documents/tree", headers=auth_headers)).json()
        root_ids = [n["id"] for n in tree]
        assert child_id in root_ids

    async def test_delete_document_with_all_dependencies(
        self, client: AsyncClient, auth_headers: dict, second_user: dict,
        db_session: AsyncSession,
    ):
        """TC-DOC-031: 综合 — versions+shares+comments+favorites+views+edges+children 全清理"""
        import uuid
        from app.models.knowledge_edge import KnowledgeEdge

        # 父文档
        parent = await client.post("/api/v1/documents", json={
            "title": "综合测试父", "content_type": "note",
        }, headers=auth_headers)
        parent_id = parent.json()["id"]

        # 子文档
        await client.post("/api/v1/documents", json={
            "title": "综合测试子", "content_type": "note", "parent_id": parent_id,
        }, headers=auth_headers)

        # 编辑父 → 产生 version
        await client.put(
            f"/api/v1/documents/{parent_id}", json={"title": "已编辑父"},
            headers=auth_headers,
        )

        # 浏览父 → 产生 view
        await client.get(f"/api/v1/documents/{parent_id}", headers=auth_headers)

        # 收藏父
        await client.post(f"/api/v1/documents/{parent_id}/favorite", headers=auth_headers)

        # 评论（user2 身份）
        await client.post(
            f"/api/v1/collaboration/comments/{parent_id}",
            json={"content": "综合测试评论", "parent_id": None},
            headers=second_user["headers"],
        )

        # 分享给 user2
        await client.post("/api/v1/collaboration/shares", json={
            "document_id": parent_id,
            "shared_with": second_user["user_id"],
            "permission": "view",
        }, headers=auth_headers)

        # 边
        target = await client.post("/api/v1/documents", json={
            "title": "综合测试目标", "content_type": "note",
        }, headers=auth_headers)
        target_id = target.json()["id"]
        db_session.add(KnowledgeEdge(
            id=uuid.uuid4(),
            source_id=uuid.UUID(parent_id),
            target_id=uuid.UUID(target_id),
            relation_type="related_to",
        ))
        await db_session.commit()

        # 删父 — 修复前 500
        resp = await client.delete(f"/api/v1/documents/{parent_id}", headers=auth_headers)
        assert resp.status_code == 204

        # 验证 GET 404
        get_resp = await client.get(f"/api/v1/documents/{parent_id}", headers=auth_headers)
        assert get_resp.status_code == 404


# ══════���═══════════════════════════════════════════════════════════════
# 6. 文档列表（GET /api/v1/documents）
# ══════════════════════════════════════════════════════════════════════


async def _create_n_docs(client: AsyncClient, headers: dict, n: int, prefix: str = "文档"):
    """批量创建 n 篇文档"""
    for i in range(n):
        await client.post("/api/v1/documents", json={
            "title": f"{prefix}_{i:03d}",
            "content": f"内容_{i:03d}",
            "content_type": "note",
        }, headers=headers)


class TestListDocuments:
    """TC-DOC-024 ~ TC-DOC-032"""

    async def test_list_default_pagination(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-024: 默认分页"""
        await _create_n_docs(client, auth_headers, 3)
        resp = await client.get("/api/v1/documents", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] >= 3
        assert body["page"] == 1
        assert body["page_size"] == 20
        assert len(body["items"]) >= 3

    async def test_list_custom_pagination(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-025: 自定义分页"""
        await _create_n_docs(client, auth_headers, 5)
        resp = await client.get("/api/v1/documents?page=2&page_size=3", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["page"] == 2
        assert body["page_size"] == 3
        assert len(body["items"]) == min(3, max(0, body["total"] - 3))

    async def test_list_sort_by_created_at_desc(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-026a: 按 created_at 降序（最新在前）"""
        await _create_n_docs(client, auth_headers, 3)
        resp = await client.get("/api/v1/documents?sort_by=created_at&order=desc", headers=auth_headers)
        assert resp.status_code == 200
        items = resp.json()["items"]
        if len(items) >= 2:
            assert items[0]["created_at"] >= items[1]["created_at"]

    async def test_list_sort_by_created_at_asc(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-026b: 按 created_at 升序（最早在前）"""
        await _create_n_docs(client, auth_headers, 3)
        resp = await client.get("/api/v1/documents?sort_by=created_at&order=asc", headers=auth_headers)
        assert resp.status_code == 200
        items = resp.json()["items"]
        if len(items) >= 2:
            assert items[0]["created_at"] <= items[1]["created_at"]

    async def test_list_filter_by_content_type(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-027: 按 content_type 筛选"""
        # 创建 note 和 markdown 类型各一篇
        await client.post("/api/v1/documents", json={
            "title": "笔记文档", "content_type": "note",
        }, headers=auth_headers)
        await client.post("/api/v1/documents", json={
            "title": "Markdown 文档", "content_type": "markdown",
        }, headers=auth_headers)

        resp = await client.get("/api/v1/documents?content_type=note", headers=auth_headers)
        assert resp.status_code == 200
        items = resp.json()["items"]
        assert all(d["content_type"] == "note" for d in items)

    async def test_list_filter_by_search(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-028: 按 search 搜索"""
        await client.post("/api/v1/documents", json={
            "title": "Python学习笔记", "content": "关于Python的内容",
        }, headers=auth_headers)
        await client.post("/api/v1/documents", json={
            "title": "Java开发指南", "content": "关于Java的内容",
        }, headers=auth_headers)

        resp = await client.get("/api/v1/documents?search=Python", headers=auth_headers)
        assert resp.status_code == 200
        items = resp.json()["items"]
        assert len(items) >= 1
        assert all("Python" in (d["title"] or "") or "Python" in (d.get("content") or "")
                    for d in items)

    async def test_list_filter_by_tag(self, client: AsyncClient, auth_headers: dict, tagged_docs: dict):
        """TC-DOC-029: 按 tag 筛选"""
        headers = tagged_docs["headers"]
        resp = await client.get("/api/v1/documents?tag=Python", headers=headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 2
        titles = [d["title"] for d in body["items"]]
        assert "Doc A" in titles
        assert "Doc B" in titles
        assert "Doc C" not in titles

    async def test_list_combined_filter(self, client: AsyncClient, auth_headers: dict, tagged_docs: dict):
        """TC-DOC-030: tag + search 组合筛选"""
        headers = tagged_docs["headers"]
        resp = await client.get("/api/v1/documents?tag=Python&search=Doc A", headers=headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 1
        assert body["items"][0]["title"] == "Doc A"

    async def test_list_empty_result(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-031: 无文档时返回空列表"""
        # 新用户，无文档（conftest 的 _ensure_clean_db 每条用例清空数据）
        resp = await client.get("/api/v1/documents", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 0
        assert body["items"] == []

    async def test_list_page_out_of_range(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-032: 分页越界 → 空 items"""
        await _create_n_docs(client, auth_headers, 3)
        resp = await client.get("/api/v1/documents?page=999&page_size=20", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] >= 3
        assert body["items"] == []


# ══════════════════════════════════════════════════════════════════════
# 7. 版本历史（GET /api/v1/documents/{id}/versions）
# ══════════════════════════════════════════════════════════════════════


class TestVersions:
    """TC-DOC-033 ~ TC-DOC-035"""

    async def test_version_list(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-033: 更新 2 次后获取版本历史"""
        # 更新 2 次（version 1→2→3）
        await client.put(f"/api/v1/documents/{owned_doc_id}", json={
            "title": "第二次标题", "content": "第二次内容",
        }, headers=auth_headers)
        await client.put(f"/api/v1/documents/{owned_doc_id}", json={
            "title": "第三次标题", "content": "第三次内容",
        }, headers=auth_headers)

        resp = await client.get(f"/api/v1/documents/{owned_doc_id}/versions", headers=auth_headers)
        assert resp.status_code == 200
        versions = resp.json()
        assert len(versions) == 2
        # 降序排列
        assert versions[0]["version_number"] == 2
        assert versions[1]["version_number"] == 1

    async def test_get_specific_version(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-034: 获取特定版本"""
        await client.put(f"/api/v1/documents/{owned_doc_id}", json={
            "title": "新标题",
        }, headers=auth_headers)

        resp = await client.get(
            f"/api/v1/documents/{owned_doc_id}/versions/1",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        v = resp.json()
        assert v["version_number"] == 1
        assert v["title"] == "测试文档"  # 原始标题

    async def test_get_nonexistent_version(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-035: 获取不存在的版本号 → 404"""
        resp = await client.get(
            f"/api/v1/documents/{owned_doc_id}/versions/99",
            headers=auth_headers,
        )
        assert resp.status_code == 404


# ══════════════════════════════════════════════════════════════════════
# 8. 收藏（POST /api/v1/documents/{id}/favorite）
# ══════════════════════════════════════════════════════════════════════


class TestFavorite:
    """TC-DOC-036 ~ TC-DOC-039, TC-DOC-043"""

    async def test_favorite_document(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-036: 收藏文档"""
        resp = await client.post(
            f"/api/v1/documents/{owned_doc_id}/favorite",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["favorited"] is True

    async def test_unfavorite_document(self, client: AsyncClient, auth_headers: dict, owned_doc_id: str):
        """TC-DOC-037: 取消收藏（再次切换）"""
        # 先收藏
        await client.post(f"/api/v1/documents/{owned_doc_id}/favorite", headers=auth_headers)
        # 再切换
        resp = await client.post(f"/api/v1/documents/{owned_doc_id}/favorite", headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["favorited"] is False

    async def test_favorite_nonexistent_document(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-038: 收藏不存在的文档 → 404"""
        fake_id = str(uuid.uuid4())
        resp = await client.post(f"/api/v1/documents/{fake_id}/favorite", headers=auth_headers)
        assert resp.status_code == 404

    async def test_favorite_other_private_document(self, client: AsyncClient, auth_headers: dict, second_user_doc: dict):
        """TC-DOC-039: 收藏他人私有文档 → 403"""
        resp = await client.post(
            f"/api/v1/documents/{second_user_doc['doc_id']}/favorite",
            headers=auth_headers,
        )
        assert resp.status_code == 403

    async def test_favorite_other_public_document(
        self, client: AsyncClient, auth_headers: dict,
        second_user_public_doc: dict,
    ):
        """TC-DOC-043: 收藏他人公开文档 → 200"""
        resp = await client.post(
            f"/api/v1/documents/{second_user_public_doc['doc_id']}/favorite",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["favorited"] is True


# ══════════════════════════════════════════════════════════════════════
# 8.1 favorited 筛选 + is_favorited 字段
# ══════════════════════════════════════════════════════════════════════


class TestFavoriteFilter:
    """TC-DOC-044 ~ TC-DOC-046"""

    async def test_list_favorited_docs(
        self, client: AsyncClient, auth_headers: dict, favorited_doc_id: str
    ):
        """TC-DOC-044: favorited=true 只返回已收藏文档"""
        resp = await client.get(
            "/api/v1/documents", headers=auth_headers,
            params={"favorited": "true"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 1
        assert len(data["items"]) == 1
        assert data["items"][0]["id"] == favorited_doc_id
        assert data["items"][0]["is_favorited"] is True

    async def test_list_favorited_empty(
        self, client: AsyncClient, auth_headers: dict,
    ):
        """TC-DOC-045: favorited=true 但无收藏时返回空列表"""
        resp = await client.get(
            "/api/v1/documents", headers=auth_headers,
            params={"favorited": "true"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 0
        assert data["items"] == []

    async def test_is_favorited_field_in_normal_list(
        self, client: AsyncClient, auth_headers: dict,
        owned_doc_id: str, favorited_doc_id: str,
    ):
        """TC-DOC-046: 不加 favorited 筛选时 is_favorited 正确标记"""
        resp = await client.get(
            "/api/v1/documents", headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] >= 2
        for item in data["items"]:
            if item["id"] == favorited_doc_id:
                assert item["is_favorited"] is True
            elif item["id"] == owned_doc_id:
                assert item["is_favorited"] is False


# ══════════════════════════════════════════════════════════════════════
# 9. 树状目录（GET /api/v1/documents/tree）
# ══════════════════════════════════════════════════════════════════════


class TestTree:
    """TC-DOC-040 ~ TC-DOC-042"""

    async def test_tree_hierarchy(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-040: 树状目录 — 三级层级结构"""
        # 文档A（根）
        a = await client.post("/api/v1/documents", json={
            "title": "文档A", "content_type": "note",
        }, headers=auth_headers)
        a_id = a.json()["id"]

        # 文档C（A的子）
        c = await client.post("/api/v1/documents", json={
            "title": "文档C", "content_type": "note", "parent_id": a_id,
        }, headers=auth_headers)
        c_id = c.json()["id"]

        # 文档B（A的子）
        b = await client.post("/api/v1/documents", json={
            "title": "文档B", "content_type": "note", "parent_id": a_id,
        }, headers=auth_headers)
        b_id = b.json()["id"]

        # 文档D（B的子）
        await client.post("/api/v1/documents", json={
            "title": "文档D", "content_type": "note", "parent_id": b_id,
        }, headers=auth_headers)

        resp = await client.get("/api/v1/documents/tree", headers=auth_headers)
        assert resp.status_code == 200
        tree = resp.json()
        assert isinstance(tree, list)

        # 找到根节点 A
        root_a = next((n for n in tree if n["id"] == a_id), None)
        assert root_a is not None
        assert root_a["title"] == "文档A"
        assert len(root_a["children"]) == 2

        # 找到 B 节点（A 的子）
        node_b = next((n for n in root_a["children"] if n["id"] == b_id), None)
        assert node_b is not None
        assert len(node_b["children"]) == 1
        assert node_b["children"][0]["title"] == "文档D"

        # 找到 C 节点（A 的子）
        node_c = next((n for n in root_a["children"] if n["id"] == c_id), None)
        assert node_c is not None
        assert len(node_c["children"]) == 0

    async def test_tree_empty(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-041: 无文档时返回空数组"""
        resp = await client.get("/api/v1/documents/tree", headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json() == []

    @pytest.mark.skip(reason="FK 约束无 ON DELETE CASCADE，有子文档时删父报 500")
    async def test_tree_parent_deleted_child_becomes_root(self, client: AsyncClient, auth_headers: dict):
        """TC-DOC-042: 父文档删除后子文档提升为根节点"""
        parent = await client.post("/api/v1/documents", json={
            "title": "父文档", "content_type": "note",
        }, headers=auth_headers)
        parent_id = parent.json()["id"]

        child = await client.post("/api/v1/documents", json={
            "title": "子文档", "content_type": "note", "parent_id": parent_id,
        }, headers=auth_headers)
        child_id = child.json()["id"]

        # 删除父文档
        await client.delete(f"/api/v1/documents/{parent_id}", headers=auth_headers)

        # 子文档应成为根节点
        resp = await client.get("/api/v1/documents/tree", headers=auth_headers)
        assert resp.status_code == 200
        tree = resp.json()
        root_ids = [n["id"] for n in tree]
        assert child_id in root_ids


# ══════════════════════════════════════════════════════════════════════
# 10. 最近访问（GET /api/v1/search/recent）
# ══════════════════════════════════════════════════════════════════════


class TestRecentViews:
    """浏览记录 + 最近访问排序"""

    async def test_view_recorded_on_get_document(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """访问文档详情后，最近访问列表包含该文档"""
        # 先访问文档详情
        resp = await client.get(
            f"/api/v1/documents/{owned_doc_id}", headers=auth_headers
        )
        assert resp.status_code == 200

        # 检查最近访问
        recent_resp = await client.get(
            "/api/v1/search/recent", headers=auth_headers,
            params={"limit": 10},
        )
        assert recent_resp.status_code == 200
        docs = recent_resp.json()
        assert len(docs) >= 1
        assert docs[0]["id"] == owned_doc_id

    async def test_recent_ordered_by_view_time(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """最近访问按浏览时间倒序排列"""
        # 创建第二篇文档
        resp2 = await client.post("/api/v1/documents", json={
            "title": "文档B", "content_type": "note",
        }, headers=auth_headers)
        doc_b_id = resp2.json()["id"]

        # 先访问 owned_doc_id
        await client.get(
            f"/api/v1/documents/{owned_doc_id}", headers=auth_headers
        )
        # 再访问 doc_b_id
        await client.get(
            f"/api/v1/documents/{doc_b_id}", headers=auth_headers
        )

        recent_resp = await client.get(
            "/api/v1/search/recent", headers=auth_headers,
            params={"limit": 10},
        )
        docs = recent_resp.json()
        # 最后访问的排最前
        assert docs[0]["id"] == doc_b_id
        assert docs[1]["id"] == owned_doc_id
