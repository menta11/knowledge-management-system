import uuid

from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models.collaboration import Comment, DocumentShare
from app.models.document import Document


async def _get_share_permission(
    db: AsyncSession, doc_id: uuid.UUID, user_id: uuid.UUID
) -> str | None:
    """获取用户通过分享获得的权限级别。非分享返回 None。"""
    if doc_id is None or user_id is None:
        return None
    result = await db.execute(
        select(DocumentShare.permission).where(
            DocumentShare.document_id == doc_id,
            DocumentShare.shared_with == user_id,
            or_(
                DocumentShare.expires_at.is_(None),
                DocumentShare.expires_at > func.now(),
            ),
        )
    )
    perm = result.scalar_one_or_none()
    return perm


async def _check_document_accessible(
    db: AsyncSession, doc_id: uuid.UUID, user_id: uuid.UUID
) -> Document:
    """验证文档存在且用户可访问（所有者 / 公开 / 已分享）。
    返回 Document 对象；不满足条件时返回 None（由调用方决定抛错）。
    """
    result = await db.execute(
        select(Document).where(Document.id == doc_id)
    )
    doc = result.scalar_one_or_none()
    if doc is None:
        return None

    # 文档所有者
    if doc.owner_id == user_id:
        return doc

    # 公开文档
    if doc.is_public:
        return doc

    # 已分享给该用户且未过期
    share_result = await db.execute(
        select(DocumentShare).where(
            DocumentShare.document_id == doc_id,
            DocumentShare.shared_with == user_id,
            or_(
                DocumentShare.expires_at.is_(None),
                DocumentShare.expires_at > func.now(),
            ),
        )
    )
    if share_result.scalar_one_or_none():
        return doc

    return None


async def share_document(db: AsyncSession, shared_by: uuid.UUID, data: dict) -> DocumentShare:
    share = DocumentShare(shared_by=shared_by, **data)
    db.add(share)
    await db.commit()
    # 重新查询以加载关联关系
    result = await db.execute(
        select(DocumentShare)
        .options(
            joinedload(DocumentShare.shared_by_user),
            joinedload(DocumentShare.shared_with_user),
            joinedload(DocumentShare.document),
        )
        .where(DocumentShare.id == share.id)
    )
    return result.unique().scalar_one()


async def get_document_shares(db: AsyncSession, doc_id: uuid.UUID) -> list[DocumentShare]:
    result = await db.execute(
        select(DocumentShare)
        .options(
            joinedload(DocumentShare.shared_by_user),
            joinedload(DocumentShare.shared_with_user),
            joinedload(DocumentShare.document),
        )
        .where(DocumentShare.document_id == doc_id)
    )
    return result.unique().scalars().all()


async def update_share(db: AsyncSession, share: DocumentShare, data: dict) -> DocumentShare:
    for key, value in data.items():
        if value is not None:
            setattr(share, key, value)
    await db.commit()
    # 重新查询以加载关联关系
    result = await db.execute(
        select(DocumentShare)
        .options(
            joinedload(DocumentShare.shared_by_user),
            joinedload(DocumentShare.shared_with_user),
            joinedload(DocumentShare.document),
        )
        .where(DocumentShare.id == share.id)
    )
    return result.unique().scalar_one()


async def delete_share(db: AsyncSession, share: DocumentShare) -> None:
    await db.delete(share)
    await db.commit()


async def get_shared_with_me(
    db: AsyncSession,
    user_id: uuid.UUID,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Document], int]:
    subquery = (
        select(DocumentShare.document_id)
        .where(
            DocumentShare.shared_with == user_id,
            or_(
                DocumentShare.expires_at.is_(None),
                DocumentShare.expires_at > func.now(),
            ),
        )
    )
    query = select(Document).where(Document.id.in_(subquery))
    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0
    query = query.offset((page - 1) * page_size).limit(page_size)
    query = query.options(joinedload(Document.tags))
    result = await db.execute(query)
    return result.unique().scalars().all(), total


def _build_comment_tree(comments: list[Comment]) -> list[dict]:
    """Build nested comment tree from flat list.
    手动构造 dict 而不是使用 CommentResponse.model_validate，
    避免触发 ORM 懒加载（replies 关系等）。
    """
    comment_map: dict[uuid.UUID, dict] = {}
    for c in comments:
        d = {
            "id": str(c.id),
            "document_id": str(c.document_id),
            "user_id": str(c.user_id),
            "parent_id": str(c.parent_id) if c.parent_id else None,
            "content": c.content,
            "user": {
                "id": str(c.user.id),
                "username": c.user.username,
                "avatar_url": c.user.avatar_url,
            } if c.user else None,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "updated_at": c.updated_at.isoformat() if c.updated_at else None,
            "replies": [],
        }
        comment_map[c.id] = d

    roots = []
    for c in comments:
        entry = comment_map[c.id]
        if c.parent_id and c.parent_id in comment_map:
            comment_map[c.parent_id]["replies"].append(entry)
        else:
            roots.append(entry)
    return roots


async def get_comments(db: AsyncSession, doc_id: uuid.UUID) -> list[dict]:
    result = await db.execute(
        select(Comment)
        .options(joinedload(Comment.user))
        .where(Comment.document_id == doc_id)
        .order_by(Comment.created_at)
    )
    comments = result.unique().scalars().all()
    return _build_comment_tree(comments)


async def create_comment(db: AsyncSession, user_id: uuid.UUID, data: dict) -> dict:
    comment = Comment(user_id=user_id, **data)
    db.add(comment)
    await db.commit()
    # 重新查询以加载 user 关系，返回纯 dict 避免 from_attributes 懒加载
    result = await db.execute(
        select(Comment)
        .options(joinedload(Comment.user))
        .where(Comment.id == comment.id)
    )
    c = result.unique().scalar_one()
    return {
        "id": str(c.id),
        "document_id": str(c.document_id),
        "user_id": str(c.user_id),
        "parent_id": str(c.parent_id) if c.parent_id else None,
        "content": c.content,
        "user": {
            "id": str(c.user.id),
            "username": c.user.username,
            "avatar_url": c.user.avatar_url,
        } if c.user else None,
        "created_at": c.created_at.isoformat() if c.created_at else None,
        "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        "replies": [],
    }


async def update_comment(db: AsyncSession, comment: Comment, content: str) -> dict:
    comment.content = content
    await db.commit()
    # 重新查询以加载 user 关系，返回纯 dict 避免 from_attributes 懒加载
    result = await db.execute(
        select(Comment)
        .options(joinedload(Comment.user))
        .where(Comment.id == comment.id)
    )
    c = result.unique().scalar_one()
    return {
        "id": str(c.id),
        "document_id": str(c.document_id),
        "user_id": str(c.user_id),
        "parent_id": str(c.parent_id) if c.parent_id else None,
        "content": c.content,
        "user": {
            "id": str(c.user.id),
            "username": c.user.username,
            "avatar_url": c.user.avatar_url,
        } if c.user else None,
        "created_at": c.created_at.isoformat() if c.created_at else None,
        "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        "replies": [],
    }


async def delete_comment(db: AsyncSession, comment: Comment) -> None:
    # 将子评论的 parent_id 置空（保留为顶级评论）
    await db.execute(
        update(Comment)
        .where(Comment.parent_id == comment.id)
        .values(parent_id=None)
    )
    await db.delete(comment)
    await db.commit()
