import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models.collaboration import Comment, DocumentShare
from app.models.document import Document


async def share_document(db: AsyncSession, shared_by: uuid.UUID, data: dict) -> DocumentShare:
    share = DocumentShare(shared_by=shared_by, **data)
    db.add(share)
    await db.commit()
    await db.refresh(share)
    return share


async def get_document_shares(db: AsyncSession, doc_id: uuid.UUID) -> list[DocumentShare]:
    result = await db.execute(
        select(DocumentShare).where(DocumentShare.document_id == doc_id)
    )
    return result.scalars().all()


async def update_share(db: AsyncSession, share: DocumentShare, data: dict) -> DocumentShare:
    for key, value in data.items():
        if value is not None:
            setattr(share, key, value)
    await db.commit()
    await db.refresh(share)
    return share


async def delete_share(db: AsyncSession, share: DocumentShare) -> None:
    await db.delete(share)
    await db.commit()


async def get_shared_with_me(
    db: AsyncSession,
    user_id: uuid.UUID,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Document], int]:
    query = (
        select(Document)
        .join(DocumentShare, Document.id == DocumentShare.document_id)
        .where(DocumentShare.shared_with == user_id)
    )
    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0
    query = query.offset((page - 1) * page_size).limit(page_size)
    query = query.options(joinedload(Document.tags))
    result = await db.execute(query)
    return result.unique().scalars().all(), total


def _build_comment_tree(comments: list[Comment]) -> list[dict]:
    """Build nested comment tree from flat list."""
    from app.schemas.collaboration import CommentResponse

    comment_map: dict[uuid.UUID, dict] = {}
    for c in comments:
        comment_map[c.id] = CommentResponse.model_validate(c).model_dump()
        comment_map[c.id]["replies"] = []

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
        select(Comment).where(Comment.document_id == doc_id).order_by(Comment.created_at)
    )
    comments = result.scalars().all()
    return _build_comment_tree(comments)


async def create_comment(db: AsyncSession, user_id: uuid.UUID, data: dict) -> Comment:
    comment = Comment(user_id=user_id, **data)
    db.add(comment)
    await db.commit()
    await db.refresh(comment)
    return comment


async def update_comment(db: AsyncSession, comment: Comment, content: str) -> Comment:
    comment.content = content
    await db.commit()
    await db.refresh(comment)
    return comment


async def delete_comment(db: AsyncSession, comment: Comment) -> None:
    await db.delete(comment)
    await db.commit()
