import uuid

import logging

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document import Document
from app.models.knowledge_edge import KnowledgeEdge
from app.schemas.graph import EdgeResponse, GraphData, GraphStats

logger = logging.getLogger(__name__)

RELATION_TYPES = ["related_to", "depends_on", "derived_from", "contradicts", "supports"]


async def get_full_graph(db: AsyncSession, user_id: uuid.UUID) -> GraphData:
    docs_result = await db.execute(select(Document).where(Document.owner_id == user_id))
    docs = docs_result.scalars().all()
    doc_ids = [d.id for d in docs]

    edges_result = await db.execute(
        select(KnowledgeEdge).where(
            (KnowledgeEdge.source_id.in_(doc_ids)) | (KnowledgeEdge.target_id.in_(doc_ids))
        )
    )
    edges = edges_result.scalars().all()

    nodes = [
        {"id": str(d.id), "title": d.title, "content_type": d.content_type}
        for d in docs
    ]
    return GraphData(
        nodes=nodes,
        edges=[EdgeResponse.model_validate(e) for e in edges],
    )


async def get_node_network(db: AsyncSession, doc_id: uuid.UUID, user_id: uuid.UUID) -> GraphData:
    # Verify ownership of the target document
    doc_result = await db.execute(select(Document).where(Document.id == doc_id))
    doc = doc_result.scalar_one_or_none()
    if not doc or doc.owner_id != user_id:
        raise ValueError("文档不存在或无权访问")

    edges_result = await db.execute(
        select(KnowledgeEdge).where(
            (KnowledgeEdge.source_id == doc_id) | (KnowledgeEdge.target_id == doc_id)
        )
    )
    edges = edges_result.scalars().all()

    connected_ids = {doc_id}
    for e in edges:
        connected_ids.add(e.source_id)
        connected_ids.add(e.target_id)

    docs_result = await db.execute(select(Document).where(Document.id.in_(connected_ids)))
    docs = docs_result.scalars().all()

    nodes = [
        {"id": str(d.id), "title": d.title, "content_type": d.content_type}
        for d in docs
    ]
    return GraphData(
        nodes=nodes,
        edges=[EdgeResponse.model_validate(e) for e in edges],
    )


async def create_edge(db: AsyncSession, data: dict) -> KnowledgeEdge:
    existing = await db.execute(
        select(KnowledgeEdge).where(
            KnowledgeEdge.source_id == data["source_id"],
            KnowledgeEdge.target_id == data["target_id"],
            KnowledgeEdge.relation_type == data["relation_type"],
        )
    )
    if existing.scalar_one_or_none():
        raise ValueError("同样关系类型的边已存在于这两个文档之间")
    edge = KnowledgeEdge(**data)
    db.add(edge)
    await db.commit()
    await db.refresh(edge)
    return edge


async def update_edge(db: AsyncSession, edge: KnowledgeEdge, data: dict) -> KnowledgeEdge:
    for key, value in data.items():
        if value is not None:
            setattr(edge, key, value)
    await db.commit()
    await db.refresh(edge)
    return edge


async def delete_edge(db: AsyncSession, edge: KnowledgeEdge) -> None:
    await db.delete(edge)
    await db.commit()


async def get_stats(db: AsyncSession, user_id: uuid.UUID) -> GraphStats:
    docs_result = await db.execute(
        select(func.count()).select_from(Document).where(Document.owner_id == user_id)
    )
    node_count = docs_result.scalar() or 0

    doc_ids_result = await db.execute(select(Document.id).where(Document.owner_id == user_id))
    doc_ids = [row[0] for row in doc_ids_result.all()]

    if not doc_ids:
        return GraphStats(node_count=0, edge_count=0, density=0.0)

    edges_result = await db.execute(
        select(func.count()).select_from(KnowledgeEdge).where(
            (KnowledgeEdge.source_id.in_(doc_ids)) | (KnowledgeEdge.target_id.in_(doc_ids))
        )
    )
    edge_count = edges_result.scalar() or 0

    max_edges = node_count * (node_count - 1)
    density = (edge_count / max_edges) if max_edges > 0 else 0.0

    return GraphStats(node_count=node_count, edge_count=edge_count, density=density)


async def _edge_exists(db: AsyncSession, source_id: uuid.UUID, target_id: uuid.UUID) -> bool:
    r = await db.execute(
        select(KnowledgeEdge).where(
            (KnowledgeEdge.source_id == source_id) & (KnowledgeEdge.target_id == target_id)
            | (KnowledgeEdge.source_id == target_id) & (KnowledgeEdge.target_id == source_id)
        )
    )
    return r.scalar_one_or_none() is not None


async def auto_relate_documents(db: AsyncSession, user_id: uuid.UUID) -> dict:
    """基于 Embedding 自动发现文档关联。

    使用余弦相似度找 top-3 候选（距离 < 0.3），LLM 推断关系类型后自动创建边。
    返回 {"created": int, "skipped": int}。
    """
    from app.services.ai_providers import ProviderNotConfiguredError, get_default_adapter

    # 1. 获取用户有 embedding 的文档
    docs_result = await db.execute(
        select(Document).where(
            Document.owner_id == user_id,
            Document.embedding.isnot(None),
        )
    )
    docs = docs_result.scalars().all()
    if len(docs) < 2:
        return {"created": 0, "skipped": 0}

    # 2. 尝试获取 Chat adapter（用于 LLM 推断关系类型）
    adapter = None
    try:
        adapter = await get_default_adapter(db, user_id)
    except ProviderNotConfiguredError:
        pass

    created, skipped = 0, 0

    # 3. 对每篇文档找相似文档
    for doc in docs:
        similar = await db.execute(
            select(Document.id, Document.title, Document.embedding.cosine_distance(doc.embedding).label("dist"))
            .where(
                Document.owner_id == user_id,
                Document.embedding.isnot(None),
                Document.id != doc.id,
            )
            .order_by("dist")
            .limit(3)
        )
        candidates = [(row[0], row[1], row[2]) for row in similar.all()]

        for cand_id, cand_title, distance in candidates:
            if distance > 0.3:  # 相似度不够，跳��
                continue
            if await _edge_exists(db, doc.id, cand_id):
                skipped += 1
                continue

            # 推断关系类型
            relation_type = "related_to"
            if adapter:
                try:
                    relation_type = await _infer_relation(adapter, doc.title, cand_title, distance)
                except Exception:
                    pass  # LLM 失败不阻塞，用默认值

            edge = KnowledgeEdge(
                source_id=doc.id,
                target_id=cand_id,
                relation_type=relation_type,
                weight=round(1.0 - distance, 2),
            )
            db.add(edge)
            created += 1

    await db.commit()
    logger.info("auto_relate: created=%d, skipped=%d for user=%s", created, skipped, user_id)
    return {"created": created, "skipped": skipped}


async def _infer_relation(adapter, title_a: str, title_b: str, distance: float) -> str:
    """用 LLM 推断两篇文档之间的关系类型。"""
    prompt = (
        f"分析以下两篇文档的关系，只返回一个关系类型词：\n"
        f"文档A：「{title_a}」\n"
        f"文档B：「{title_b}」\n"
        f"余弦距离：{distance:.3f}\n\n"
        f"可选类型：related_to(相关) / depends_on(依赖) / derived_from(衍生自) "
        f"/ contradicts(矛盾) / supports(支持)\n"
        f"只回复类型名，不要解释。"
    )
    text, _ = await adapter.chat([{"role": "user", "content": prompt}], temperature=0.3)
    text = text.strip().lower()
    for t in RELATION_TYPES:
        if t in text:
            return t
    return "related_to"
