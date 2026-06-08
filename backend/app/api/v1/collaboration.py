import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.dependencies import get_current_user
from app.models.collaboration import Comment, DocumentShare
from app.models.user import User
from app.schemas.collaboration import (
    CommentCreate,
    CommentResponse,
    CommentUpdate,
    ShareCreate,
    ShareResponse,
    ShareUpdate,
)
from app.schemas.document import DocumentListResponse
from app.services import collaboration_service

router = APIRouter(prefix="/collaboration", tags=["collaboration"])


@router.post("/shares", response_model=ShareResponse, status_code=status.HTTP_201_CREATED)
async def share_document(
    data: ShareCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await collaboration_service.share_document(db, current_user.id, data.model_dump())


@router.get("/shares/document/{doc_id}", response_model=list[ShareResponse])
async def get_document_shares(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await collaboration_service.get_document_shares(db, doc_id)


@router.put("/shares/{share_id}", response_model=ShareResponse)
async def update_share(
    share_id: uuid.UUID,
    data: ShareUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(DocumentShare).where(DocumentShare.id == share_id))
    share = result.scalar_one_or_none()
    if not share:
        raise HTTPException(status_code=404, detail="Share not found")
    return await collaboration_service.update_share(db, share, data.model_dump(exclude_unset=True))


@router.delete("/shares/{share_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_share(
    share_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(DocumentShare).where(DocumentShare.id == share_id))
    share = result.scalar_one_or_none()
    if not share:
        raise HTTPException(status_code=404, detail="Share not found")
    await collaboration_service.delete_share(db, share)


@router.get("/shares/shared-with-me", response_model=DocumentListResponse)
async def get_shared_with_me(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    docs, total = await collaboration_service.get_shared_with_me(db, current_user.id, page, page_size)
    return DocumentListResponse(total=total, items=docs, page=page, page_size=page_size)


@router.get("/comments/{doc_id}")
async def get_comments(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await collaboration_service.get_comments(db, doc_id)


@router.post("/comments", response_model=CommentResponse, status_code=status.HTTP_201_CREATED)
async def create_comment(
    data: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await collaboration_service.create_comment(db, current_user.id, data.model_dump())


@router.put("/comments/{comment_id}", response_model=CommentResponse)
async def update_comment(
    comment_id: uuid.UUID,
    data: CommentUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Comment).where(Comment.id == comment_id))
    comment = result.scalar_one_or_none()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    return await collaboration_service.update_comment(db, comment, data.content)


@router.delete("/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_comment(
    comment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Comment).where(Comment.id == comment_id))
    comment = result.scalar_one_or_none()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    await collaboration_service.delete_comment(db, comment)
