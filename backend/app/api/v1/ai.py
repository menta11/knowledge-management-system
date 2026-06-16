import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.dependencies import get_current_user
from app.models.ai_conversation import AIConversation
from app.models.user import User
from app.schemas.ai import (
    AIActionRequest,
    AIAskRequest,
    AICompareRequest,
    ConversationCreate,
    ConversationResponse,
    MessageBatchCreate,
    MessageCreate,
    MessageResponse,
)
from app.services import ai_service
from app.services.ai_providers import ProviderNotConfiguredError

router = APIRouter(prefix="/ai", tags=["ai"])


def _handle_ai_error(e: Exception):
    """统一的 AI 服务异常 → HTTP 错误映射。"""
    if isinstance(e, ProviderNotConfiguredError):
        raise HTTPException(status_code=503, detail=str(e))
    if isinstance(e, ValueError):
        raise HTTPException(status_code=404, detail=str(e))
    if isinstance(e, ConnectionError):
        raise HTTPException(status_code=503, detail=f"AI 服务不可达: {e}")
    raise HTTPException(status_code=502, detail=str(e))


@router.get("/conversations", response_model=list[ConversationResponse])
async def list_conversations(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await ai_service.list_conversations(db, current_user.id)


@router.post("/conversations", response_model=ConversationResponse, status_code=status.HTTP_201_CREATED)
async def create_conversation(
    data: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await ai_service.create_conversation(db, current_user.id, data.model_dump(exclude_unset=True))


@router.delete("/conversations/{conv_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conv_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIConversation).where(
            AIConversation.id == conv_id,
            AIConversation.user_id == current_user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    await ai_service.delete_conversation(db, conv_id)


@router.get("/conversations/{conv_id}/messages", response_model=list[MessageResponse])
async def get_messages(
    conv_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIConversation).where(
            AIConversation.id == conv_id,
            AIConversation.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Conversation not found")
    return await ai_service.get_messages(db, conv_id)


@router.post("/conversations/{conv_id}/messages", response_model=MessageResponse)
async def send_message(
    conv_id: uuid.UUID,
    data: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIConversation).where(
            AIConversation.id == conv_id,
            AIConversation.user_id == current_user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    try:
        return await ai_service.send_message(
            db, conv_id, data.content,
            user_id=current_user.id,
            document_id=data.document_id,
        )
    except Exception as e:
        _handle_ai_error(e)


@router.post("/conversations/{conv_id}/messages/batch", response_model=list[MessageResponse], status_code=status.HTTP_201_CREATED)
async def save_messages(
    conv_id: uuid.UUID,
    data: MessageBatchCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """批量保存消息到对话（不调用 AI），用于快捷操作结果的持久化。"""
    result = await db.execute(
        select(AIConversation).where(
            AIConversation.id == conv_id,
            AIConversation.user_id == current_user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    try:
        return await ai_service.save_messages(
            db, conv_id,
            [{"role": m.role, "content": m.content} for m in data.messages],
        )
    except Exception as e:
        _handle_ai_error(e)


@router.post("/actions/summarize")
async def summarize_document(
    data: AIActionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await ai_service.summarize_document(db, data.document_id, current_user.id)
    except Exception as e:
        _handle_ai_error(e)


@router.post("/actions/tags")
async def generate_tags(
    data: AIActionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await ai_service.generate_tags(db, data.document_id, current_user.id)
    except Exception as e:
        _handle_ai_error(e)


@router.post("/actions/compare")
async def compare_documents(
    data: AICompareRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await ai_service.compare_documents(db, data.document_id_a, data.document_id_b, current_user.id)
    except Exception as e:
        _handle_ai_error(e)


@router.post("/actions/relate")
async def find_related(
    data: AIActionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await ai_service.find_related(db, data.document_id, current_user.id)
    except Exception as e:
        _handle_ai_error(e)


@router.post("/actions/ask")
async def ask_document(
    data: AIAskRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await ai_service.ask_about_document(db, data.document_id, data.question, current_user.id)
    except Exception as e:
        _handle_ai_error(e)


@router.get("/models")
async def get_available_models(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await ai_service.get_available_models(db)
