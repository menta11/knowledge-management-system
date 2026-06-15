import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.dependencies import get_current_user
from app.models.document import Document
from app.models.knowledge_edge import KnowledgeEdge
from app.models.user import User
from app.schemas.graph import EdgeCreate, EdgeResponse, EdgeUpdate, GraphData, GraphStats
from app.services import graph_service

router = APIRouter(prefix="/graph", tags=["graph"])


@router.get("", response_model=GraphData)
async def get_full_graph(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await graph_service.get_full_graph(db, current_user.id)


@router.get("/node/{doc_id}", response_model=GraphData)
async def get_node_network(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await graph_service.get_node_network(db, doc_id, current_user.id)
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e))


@router.post("/edges", response_model=EdgeResponse, status_code=status.HTTP_201_CREATED)
async def create_edge(
    data: EdgeCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Verify user owns both source and target documents
    docs_result = await db.execute(
        select(Document).where(
            Document.id.in_([data.source_id, data.target_id]),
            Document.owner_id == current_user.id,
        )
    )
    owned_ids = {d.id for d in docs_result.scalars().all()}
    if data.source_id not in owned_ids or data.target_id not in owned_ids:
        raise HTTPException(status_code=403, detail="文档不存在或无权访问")

    try:
        return await graph_service.create_edge(db, data.model_dump(exclude_unset=True))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/edges/{edge_id}", response_model=EdgeResponse)
async def update_edge(
    edge_id: uuid.UUID,
    data: EdgeUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(KnowledgeEdge).where(KnowledgeEdge.id == edge_id))
    edge = result.scalar_one_or_none()
    if not edge:
        raise HTTPException(status_code=404, detail="关联不存在")

    # Verify user owns at least one of the connected documents
    docs_result = await db.execute(
        select(Document).where(
            Document.id.in_([edge.source_id, edge.target_id]),
            Document.owner_id == current_user.id,
        )
    )
    if not docs_result.scalars().first():
        raise HTTPException(status_code=403, detail="无权修改此关联")

    return await graph_service.update_edge(db, edge, data.model_dump(exclude_unset=True))


@router.delete("/edges/{edge_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_edge(
    edge_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(KnowledgeEdge).where(KnowledgeEdge.id == edge_id))
    edge = result.scalar_one_or_none()
    if not edge:
        raise HTTPException(status_code=404, detail="关联不存在")

    # Verify user owns at least one of the connected documents
    docs_result = await db.execute(
        select(Document).where(
            Document.id.in_([edge.source_id, edge.target_id]),
            Document.owner_id == current_user.id,
        )
    )
    if not docs_result.scalars().first():
        raise HTTPException(status_code=403, detail="无权删除此关联")

    await graph_service.delete_edge(db, edge)


@router.get("/stats", response_model=GraphStats)
async def get_stats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await graph_service.get_stats(db, current_user.id)


@router.post("/auto-relate")
async def auto_relate(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """AI 自动发现文档关联——基于 Embedding 余弦相似度 + LLM 推断关系类型。"""
    return await graph_service.auto_relate_documents(db, current_user.id)
