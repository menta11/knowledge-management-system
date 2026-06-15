import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document import Document
from app.models.knowledge_edge import KnowledgeEdge
from app.schemas.graph import EdgeResponse, GraphData, GraphStats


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
