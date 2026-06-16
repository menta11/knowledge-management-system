import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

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


def _share_to_response(share: DocumentShare) -> dict:
    """将 DocumentShare ORM 对象转为带 username/title 的响应 dict。"""
    return {
        "id": share.id,
        "document_id": share.document_id,
        "shared_by": share.shared_by,
        "shared_with": share.shared_with,
        "permission": share.permission,
        "document_title": share.document.title if share.document else "",
        "shared_by_username": share.shared_by_user.username if share.shared_by_user else "",
        "shared_with_username": share.shared_with_user.username if share.shared_with_user else "",
        "expires_at": share.expires_at,
        "created_at": share.created_at,
    }


@router.post("/shares", response_model=ShareResponse, status_code=status.HTTP_201_CREATED)
async def share_document(
    data: ShareCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # 校验文档存在且可访问
    doc = await collaboration_service._check_document_accessible(db, data.document_id, current_user.id)
    if doc is None:
        raise HTTPException(status_code=404, detail="文档不存在")

    # 仅文档所有者 或 拥有 admin 分享权限的用户 可以继续分享
    if doc.owner_id != current_user.id:
        perm = await collaboration_service._get_share_permission(db, data.document_id, current_user.id)
        if perm != "admin":
            raise HTTPException(status_code=403, detail="无权分享此文档")

    # 不可分享给自己
    if data.shared_with == current_user.id:
        raise HTTPException(status_code=400, detail="不能分享给自己")

    share = await collaboration_service.share_document(db, current_user.id, data.model_dump())
    return _share_to_response(share)


@router.get("/shares/document/{doc_id}", response_model=list[ShareResponse])
async def get_document_shares(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # 校验文档存在且可访问；仅所有者或 admin 分享者可查看分享列表
    doc = await collaboration_service._check_document_accessible(db, doc_id, current_user.id)
    if doc is None:
        raise HTTPException(status_code=404, detail="文档不存在")
    if doc.owner_id != current_user.id:
        perm = await collaboration_service._get_share_permission(db, doc_id, current_user.id)
        if perm != "admin":
            raise HTTPException(status_code=403, detail="无权查看分享列表")

    shares = await collaboration_service.get_document_shares(db, doc_id)
    return [_share_to_response(s) for s in shares]


@router.put("/shares/{share_id}", response_model=ShareResponse)
async def update_share(
    share_id: uuid.UUID,
    data: ShareUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(DocumentShare)
        .options(
            joinedload(DocumentShare.shared_by_user),
            joinedload(DocumentShare.shared_with_user),
            joinedload(DocumentShare.document),
        )
        .where(DocumentShare.id == share_id)
    )
    share = result.unique().scalar_one_or_none()
    if not share:
        raise HTTPException(status_code=404, detail="Share not found")
    if share.shared_by != current_user.id:
        raise HTTPException(status_code=403, detail="只能修改自己的分享")

    share = await collaboration_service.update_share(db, share, data.model_dump(exclude_unset=True))
    return _share_to_response(share)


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
    if share.shared_by != current_user.id:
        raise HTTPException(status_code=403, detail="只能撤销自己的分享")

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


@router.get("/comments/{doc_id}", response_model=list[CommentResponse])
async def get_comments(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await collaboration_service._check_document_accessible(db, doc_id, current_user.id)
    if doc is None:
        raise HTTPException(status_code=404, detail="文档不存在")
    return await collaboration_service.get_comments(db, doc_id)


@router.post("/comments", response_model=CommentResponse, status_code=status.HTTP_201_CREATED)
async def create_comment(
    data: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # 校验用户可访问该文档
    doc = await collaboration_service._check_document_accessible(db, data.document_id, current_user.id)
    if doc is None:
        raise HTTPException(status_code=404, detail="文档不存在")

    # 非文档所有者需至少有 comment 权限才能评论
    if doc.owner_id != current_user.id:
        perm = await collaboration_service._get_share_permission(db, data.document_id, current_user.id)
        if perm == "view":
            raise HTTPException(status_code=403, detail="只有查看权限，无法评论此文档")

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
    if comment.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="只能编辑自己的评论")

    return await collaboration_service.update_comment(db, comment, data.content)


@router.delete("/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_comment(
    comment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Comment)
        .options(joinedload(Comment.document))
        .where(Comment.id == comment_id)
    )
    comment = result.unique().scalar_one_or_none()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    # 评论作者 或 文档所有者 可删除
    if comment.user_id != current_user.id and comment.document.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="无权删除此评论")

    await collaboration_service.delete_comment(db, comment)
