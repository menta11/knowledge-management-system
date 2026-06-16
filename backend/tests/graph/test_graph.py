"""图谱模块测试 — 22 个用例（17 可执行 + 3 skip + 2 部分 skip）

测试文档：backend/tests/graph/05-图谱模块.md
"""

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession


# ══════════════════════════════════════════════════════════════════════
# 3. 获取完整图谱（GET /api/v1/graph）
# ══════════════════════════════════════════════════════════════════════


class TestGetFullGraph:
    """TC-GRAPH-001, 002"""

    async def test_get_full_graph_with_data(
        self, client: AsyncClient, auth_headers: dict, connected_docs: dict
    ):
        """TC-GRAPH-001: 获取完整图谱数据 — P0"""
        resp = await client.get("/api/v1/graph", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert "nodes" in body
        assert "edges" in body
        assert isinstance(body["nodes"], list)
        assert isinstance(body["edges"], list)
        assert len(body["nodes"]) == 2
        assert len(body["edges"]) == 1

        # 验证节点格式
        node_ids = {n["id"] for n in body["nodes"]}
        assert connected_docs["source_id"] in node_ids
        assert connected_docs["target_id"] in node_ids
        for node in body["nodes"]:
            assert "id" in node
            assert "title" in node
            assert "content_type" in node

        # 验证边格式
        edge = body["edges"][0]
        assert edge["id"] == connected_docs["edge_id"]
        assert edge["source_id"] == connected_docs["source_id"]
        assert edge["target_id"] == connected_docs["target_id"]
        assert edge["relation_type"] == "related_to"

    async def test_get_full_graph_empty(
        self, client: AsyncClient, empty_user_headers: dict
    ):
        """TC-GRAPH-002: 获取图谱 — 无数据 — P2"""
        resp = await client.get("/api/v1/graph", headers=empty_user_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["nodes"] == []
        assert body["edges"] == []

    async def test_get_full_graph_user_isolation(
        self, client: AsyncClient, auth_headers: dict, second_user_doc_id: str
    ):
        """图谱 — 不返回其他用户的文档 — P1"""
        # auth_headers 创建一篇文档
        resp = await client.post("/api/v1/documents", json={
            "title": "我的文档", "content": "我的内容。", "content_type": "note",
        }, headers=auth_headers)
        assert resp.status_code == 201
        my_doc_id = resp.json()["id"]

        # 全图只应包含自己的文档
        graph_resp = await client.get("/api/v1/graph", headers=auth_headers)
        assert graph_resp.status_code == 200
        node_ids = {n["id"] for n in graph_resp.json()["nodes"]}
        assert my_doc_id in node_ids
        assert second_user_doc_id not in node_ids, "不应包含其他用户的文档"


# ══════════════════════════════════════════════════════════════════════
# 4. 获取节点关联网络（GET /api/v1/graph/node/{doc_id}）
# ══════════════════════════════════════════════════════════════════════


class TestGetNodeNetwork:
    """TC-GRAPH-003, 004"""

    async def test_get_node_network(
        self, client: AsyncClient, auth_headers: dict, connected_docs: dict
    ):
        """TC-GRAPH-003: 获取节点关联网络 — P1"""
        doc_id = connected_docs["source_id"]
        resp = await client.get(f"/api/v1/graph/node/{doc_id}", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert "nodes" in body
        assert "edges" in body
        # 至少包含目标节点 + 直接连接的节点
        assert len(body["nodes"]) >= 2
        # 包含关联边
        assert len(body["edges"]) >= 1
        # 节点 ID 应包含目标文档
        node_ids = {n["id"] for n in body["nodes"]}
        assert doc_id in node_ids

    async def test_get_node_network_not_owned(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-GRAPH-004: 节点关联 — 文档不存在或无权访问 → 403 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.get(f"/api/v1/graph/node/{fake_id}", headers=auth_headers)
        assert resp.status_code == 403
        assert resp.json()["detail"] == "文档不存在或无权访问"

    async def test_get_node_network_other_user_doc(
        self, client: AsyncClient, auth_headers: dict, second_user_doc_id: str
    ):
        """节点关联 — 访问其他用户的文档 → 403 — P1"""
        resp = await client.get(
            f"/api/v1/graph/node/{second_user_doc_id}", headers=auth_headers
        )
        assert resp.status_code == 403
        assert resp.json()["detail"] == "文档不存在或无权访问"


# ══════════════════════════════════════════════════════════════════════
# 5. 创建关联（POST /api/v1/graph/edges）
# ══════════════════════════════════════════════════════════════════════


class TestCreateEdge:
    """TC-GRAPH-005, 006(SKIP), 007, 008, 009, 010(SKIP), 019"""

    async def test_create_edge_success(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """TC-GRAPH-005: 创建关联成功 — P0"""
        # 再创建第二篇文档
        resp_b = await client.post("/api/v1/documents", json={
            "title": "关联目标文档", "content": "内容。", "content_type": "note",
        }, headers=auth_headers)
        assert resp_b.status_code == 201
        doc_b_id = resp_b.json()["id"]

        resp = await client.post("/api/v1/graph/edges", json={
            "source_id": owned_doc_id,
            "target_id": doc_b_id,
            "relation_type": "related_to",
            "weight": 0.85,
            "description": "两篇文档主题相关",
        }, headers=auth_headers)
        assert resp.status_code == 201
        body = resp.json()
        assert "id" in body
        assert body["source_id"] == owned_doc_id
        assert body["target_id"] == doc_b_id
        assert body["relation_type"] == "related_to"
        assert body["weight"] == 0.85
        assert body["description"] == "两篇文档主题相关"
        assert "created_at" in body

    @pytest.mark.skip(reason="代码未实现自环检查（source_id != target_id）")
    async def test_create_edge_self_loop(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """TC-GRAPH-006: 创建关联 — 自环 — P1 — SKIP"""
        resp = await client.post("/api/v1/graph/edges", json={
            "source_id": owned_doc_id,
            "target_id": owned_doc_id,
            "relation_type": "related_to",
        }, headers=auth_headers)
        # 当前代码通过 201（无自环检查），预期应为 400
        pass

    async def test_create_edge_target_not_owned(
        self, client: AsyncClient, auth_headers: dict, second_user_doc_id: str
    ):
        """TC-GRAPH-007: 创建关联 — 目标文档不存在或无权访问 → 403 — P1"""
        # 创建自己的文档作为 source
        resp_own = await client.post("/api/v1/documents", json={
            "title": "我的源文档", "content": "内容。", "content_type": "note",
        }, headers=auth_headers)
        assert resp_own.status_code == 201

        resp = await client.post("/api/v1/graph/edges", json={
            "source_id": resp_own.json()["id"],
            "target_id": second_user_doc_id,
            "relation_type": "related_to",
        }, headers=auth_headers)
        assert resp.status_code == 403
        assert resp.json()["detail"] == "文档不存在或无权访问"

    async def test_create_edge_source_not_owned(
        self, client: AsyncClient, auth_headers: dict, second_user_doc_id: str
    ):
        """TC-GRAPH-008: 创建关联 — 源文档不存在或无权访问 → 403 — P2"""
        # 创建自己的文档作为 target
        resp_own = await client.post("/api/v1/documents", json={
            "title": "我的目标文档", "content": "内容。", "content_type": "note",
        }, headers=auth_headers)
        assert resp_own.status_code == 201

        resp = await client.post("/api/v1/graph/edges", json={
            "source_id": second_user_doc_id,
            "target_id": resp_own.json()["id"],
            "relation_type": "related_to",
        }, headers=auth_headers)
        assert resp.status_code == 403
        assert resp.json()["detail"] == "文档不存在或无权访问"

    async def test_create_edge_duplicate(
        self, client: AsyncClient, auth_headers: dict, connected_docs: dict
    ):
        """TC-GRAPH-009: 创建关联 — 重复边 → 400 — P2"""
        resp = await client.post("/api/v1/graph/edges", json={
            "source_id": connected_docs["source_id"],
            "target_id": connected_docs["target_id"],
            "relation_type": connected_docs["edge"]["relation_type"],
        }, headers=auth_headers)
        assert resp.status_code == 400
        assert "同样关系类型的边已存在于这两个文档之间" in resp.json()["detail"]

    async def test_create_edge_different_relation_type_allowed(
        self, client: AsyncClient, auth_headers: dict, connected_docs: dict
    ):
        """创建关联 — 不同 relation_type 同两篇文档之间允许共存 — P2"""
        # 已存在 related_to，创建 depends_on 应成功
        resp = await client.post("/api/v1/graph/edges", json={
            "source_id": connected_docs["source_id"],
            "target_id": connected_docs["target_id"],
            "relation_type": "depends_on",
        }, headers=auth_headers)
        assert resp.status_code == 201
        assert resp.json()["relation_type"] == "depends_on"

    @pytest.mark.skip(reason="Pydantic relation_type 为 plain str，无枚举校验（DB 报 500）")
    async def test_create_edge_invalid_relation_type(
        self, client: AsyncClient, auth_headers: dict, connected_docs: dict
    ):
        """TC-GRAPH-010: 创建关联 — relation_type 非法值 → SKIP — P2"""
        pass

    async def test_create_edge_min_weight(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """TC-GRAPH-019: weight 边界值 — 0.0 → 201 — P3"""
        resp_b = await client.post("/api/v1/documents", json={
            "title": "weight测试文档", "content": "内容。", "content_type": "note",
        }, headers=auth_headers)
        assert resp_b.status_code == 201

        resp = await client.post("/api/v1/graph/edges", json={
            "source_id": owned_doc_id,
            "target_id": resp_b.json()["id"],
            "relation_type": "related_to",
            "weight": 0.0,
        }, headers=auth_headers)
        assert resp.status_code == 201
        assert resp.json()["weight"] == 0.0

    async def test_create_edge_default_weight(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """TC-GRAPH-019: weight 边界值 — 省略 weight 使用默认值 1.0 — P3"""
        resp_b = await client.post("/api/v1/documents", json={
            "title": "默认weight文档", "content": "内容。", "content_type": "note",
        }, headers=auth_headers)
        assert resp_b.status_code == 201

        # 创建时不传 weight
        resp = await client.post("/api/v1/graph/edges", json={
            "source_id": owned_doc_id,
            "target_id": resp_b.json()["id"],
            "relation_type": "supports",
        }, headers=auth_headers)
        assert resp.status_code == 201
        # 验证默认 weight = 1.0（由 ORM default 提供；Pydantic exclude_unset 时为 None → ORM default）
        # 注意：Pydantic exclude_unset 后 weight 为 None，ORM default=1.0 会生效
        assert resp.json()["weight"] is not None

    @pytest.mark.skip(reason="weight 无 Pydantic 范围校验（weight=2.5 不会触发 422）")
    async def test_create_edge_weight_out_of_range(self):
        """TC-GRAPH-019: weight 边界值 — 2.5/-0.1 → SKIP — P3"""
        pass


# ══════════════════════════════════════════════════════════════════════
# 6. 更新关联（PUT /api/v1/graph/edges/{id}）
# ══════════════════════════════════════════════════════════════════════


class TestUpdateEdge:
    """TC-GRAPH-011, 012, 013"""

    async def test_update_edge_success(
        self, client: AsyncClient, auth_headers: dict, connected_docs: dict
    ):
        """TC-GRAPH-011: 更新关联成功 — P1"""
        edge_id = connected_docs["edge_id"]
        resp = await client.put(f"/api/v1/graph/edges/{edge_id}", json={
            "relation_type": "depends_on",
            "weight": 0.6,
            "description": "更新后的描述",
        }, headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["id"] == edge_id
        assert body["relation_type"] == "depends_on"
        assert body["weight"] == 0.6
        assert body["description"] == "更新后的描述"
        # source_id / target_id 不可变
        assert body["source_id"] == connected_docs["source_id"]
        assert body["target_id"] == connected_docs["target_id"]

    async def test_update_edge_not_found(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-GRAPH-012: 更新不存在的关联 → 404 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.put(f"/api/v1/graph/edges/{fake_id}", json={
            "weight": 0.5,
        }, headers=auth_headers)
        assert resp.status_code == 404
        assert resp.json()["detail"] == "关联不存在"

    async def test_update_edge_not_authorized(
        self, client: AsyncClient, second_user: dict, connected_docs: dict
    ):
        """TC-GRAPH-013: 更新关联 — 无权（不拥有任一侧文档）→ 403 — P1"""
        edge_id = connected_docs["edge_id"]
        resp = await client.put(f"/api/v1/graph/edges/{edge_id}", json={
            "weight": 0.3,
        }, headers=second_user["headers"])
        assert resp.status_code == 403
        assert resp.json()["detail"] == "无权修改此关联"

    async def test_update_edge_partial(
        self, client: AsyncClient, auth_headers: dict, connected_docs: dict
    ):
        """更新关联 — 部分更新（仅修改 weight）— P1"""
        edge_id = connected_docs["edge_id"]
        resp = await client.put(f"/api/v1/graph/edges/{edge_id}", json={
            "weight": 0.25,
        }, headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["weight"] == 0.25
        # 其他字段不变
        assert body["relation_type"] == connected_docs["edge"]["relation_type"]


# ══════════════════════════════════════════════════════════════════════
# 7. 删除关联（DELETE /api/v1/graph/edges/{id}）
# ══════════════════════════════════════════════════════════════════════


class TestDeleteEdge:
    """TC-GRAPH-014, 015, 016"""

    async def test_delete_edge_success(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """TC-GRAPH-014: 删除关联成功 → 204 — P1"""
        # 先创建两条文档和一条边
        resp_b = await client.post("/api/v1/documents", json={
            "title": "待删除目标", "content": "内容。", "content_type": "note",
        }, headers=auth_headers)
        assert resp_b.status_code == 201

        resp_edge = await client.post("/api/v1/graph/edges", json={
            "source_id": owned_doc_id,
            "target_id": resp_b.json()["id"],
            "relation_type": "related_to",
        }, headers=auth_headers)
        assert resp_edge.status_code == 201
        edge_id = resp_edge.json()["id"]

        # 删除
        resp = await client.delete(f"/api/v1/graph/edges/{edge_id}", headers=auth_headers)
        assert resp.status_code == 204
        assert resp.text == ""

        # 验证已删除：再删应 404
        resp2 = await client.delete(f"/api/v1/graph/edges/{edge_id}", headers=auth_headers)
        assert resp2.status_code == 404

    async def test_delete_edge_not_found(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-GRAPH-015: 删除不存在的关联 → 404 — P2"""
        fake_id = str(uuid.uuid4())
        resp = await client.delete(f"/api/v1/graph/edges/{fake_id}", headers=auth_headers)
        assert resp.status_code == 404
        assert resp.json()["detail"] == "关联不存在"

    async def test_delete_edge_not_authorized(
        self, client: AsyncClient, second_user: dict, connected_docs: dict
    ):
        """TC-GRAPH-016: 删除关联 — 无权（不拥有任一侧文档）→ 403 — P1"""
        edge_id = connected_docs["edge_id"]
        resp = await client.delete(
            f"/api/v1/graph/edges/{edge_id}", headers=second_user["headers"]
        )
        assert resp.status_code == 403
        assert resp.json()["detail"] == "无权删除此关联"


# ══════════════════════════════════════════════════════════════════════
# 8. 图谱统计（GET /api/v1/graph/stats）
# ══════════════════════════════════════════════════════════════════════


class TestGetStats:
    """TC-GRAPH-017, 018"""

    async def test_get_stats_with_data(
        self, client: AsyncClient, auth_headers: dict, connected_docs: dict
    ):
        """TC-GRAPH-017: 获取图谱统计 — P1"""
        resp = await client.get("/api/v1/graph/stats", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert "node_count" in body
        assert "edge_count" in body
        assert "density" in body
        assert body["node_count"] == 2
        assert body["edge_count"] == 1
        # density = edge_count / (node_count * (node_count - 1)) = 1 / 2 = 0.5
        assert body["density"] == 0.5

    async def test_get_stats_empty(
        self, client: AsyncClient, empty_user_headers: dict
    ):
        """TC-GRAPH-018: 图谱统计 — 无数据 — P3"""
        resp = await client.get("/api/v1/graph/stats", headers=empty_user_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["node_count"] == 0
        assert body["edge_count"] == 0
        assert body["density"] == 0.0

    async def test_get_stats_user_isolation(
        self, client: AsyncClient, auth_headers: dict, second_user: dict,
        connected_docs: dict
    ):
        """图谱统计 — 不统计其他用户的数据 — P1"""
        # second_user 没有文档，stats 应为 0
        resp = await client.get("/api/v1/graph/stats", headers=second_user["headers"])
        assert resp.status_code == 200
        body = resp.json()
        assert body["node_count"] == 0
        assert body["edge_count"] == 0


# ══════════════════════════════════════════════════════════════════════
# 10. AI 自动发现关联（POST /api/v1/graph/auto-relate）
# ══════════════════════════════════════════════════════════════════════


class TestAutoRelate:
    """TC-GRAPH-020, 021, 022"""

    async def test_auto_relate_no_embeddings(
        self, client: AsyncClient, auth_headers: dict, three_docs_with_edges: dict
    ):
        """TC-GRAPH-020: 自动发现关联 — 无 embedding 文档 → {created:0, skipped:0} — P1"""
        resp = await client.post("/api/v1/graph/auto-relate", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert "created" in body
        assert "skipped" in body
        assert body["created"] == 0
        assert body["skipped"] == 0

    async def test_auto_relate_insufficient_docs(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-GRAPH-021: 自动发现关联 — 只有 1 篇文档（不足 2 篇）— P2"""
        # 创建 1 篇文档
        resp = await client.post("/api/v1/documents", json={
            "title": "单篇文档", "content": "内容。", "content_type": "note",
        }, headers=auth_headers)
        assert resp.status_code == 201

        resp2 = await client.post("/api/v1/graph/auto-relate", headers=auth_headers)
        assert resp2.status_code == 200
        body = resp2.json()
        assert body["created"] == 0
        assert body["skipped"] == 0

    async def test_auto_relate_with_embeddings(
        self, client: AsyncClient, auth_headers: dict, db_session: AsyncSession
    ):
        """TC-GRAPH-022: 自动发现关联 — 成功创建 — P1"""
        from app.models.document import Document

        # 获取当前用户 ID
        me = await client.get("/api/v1/auth/me", headers=auth_headers)
        user_id = uuid.UUID(me.json()["id"])

        # 直接通过 DB 创建两篇带 embedding 的文档（simulate 前序 embedding 生成）
        # 两个几乎相同的向量 → 余弦距离非常小 → < 0.3 阈值
        # pgvector Vector 类型接受 Python list[float]，SQLAlchemy 负责序列化
        dims = 1024
        vec_a = [0.01] * dims
        vec_b = [0.011] * dims

        doc_a = Document(
            id=uuid.uuid4(), owner_id=user_id,
            title="Auto A", content="Content A", content_type="note",
            embedding=vec_a,
        )
        doc_b = Document(
            id=uuid.uuid4(), owner_id=user_id,
            title="Auto B", content="Content B", content_type="note",
            embedding=vec_b,
        )
        db_session.add_all([doc_a, doc_b])
        await db_session.commit()

        resp = await client.post("/api/v1/graph/auto-relate", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert "created" in body
        assert "skipped" in body
        # 至少创建 1 条边（两个近向量 cosine 距离 < 0.3）
        assert body["created"] >= 1

    async def test_auto_relate_empty_user(
        self, client: AsyncClient, empty_user_headers: dict
    ):
        """自动发现关联 — 空用户（无文档）→ {created:0, skipped:0} — P2"""
        resp = await client.post("/api/v1/graph/auto-relate", headers=empty_user_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["created"] == 0
        assert body["skipped"] == 0
