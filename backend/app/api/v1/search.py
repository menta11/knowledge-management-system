from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.schemas.document import DocumentResponse
from app.schemas.search import SearchQuery, SearchResult, SemanticSearchRequest
from app.services import search_service

router = APIRouter(prefix="/search", tags=["search"])


@router.get("", response_model=SearchResult)
async def fulltext_search(
    q: str = Query(..., min_length=1),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    content_type: str | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    docs, total = await search_service.fulltext_search(
        db, current_user.id, q, page, page_size, content_type
    )
    return SearchResult(items=docs, total=total, page=page, page_size=page_size)


@router.post("/semantic", response_model=list[DocumentResponse])
async def semantic_search(
    data: SemanticSearchRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await search_service.semantic_search(db, current_user.id, data.query, data.top_k)


@router.get("/suggestions", response_model=list[str])
async def get_suggestions(
    q: str = Query(..., min_length=1),
    limit: int = Query(10, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await search_service.get_suggestions(db, current_user.id, q, limit)


@router.get("/recent", response_model=list[DocumentResponse])
async def get_recent(
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await search_service.get_recent(db, current_user.id, limit)
