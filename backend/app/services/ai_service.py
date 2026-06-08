import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_conversation import AIConversation, AIMessage
from app.models.ai_provider import AIProviderModel
from app.models.document import Document


async def list_conversations(db: AsyncSession, user_id: uuid.UUID) -> list[AIConversation]:
    result = await db.execute(
        select(AIConversation).where(AIConversation.user_id == user_id).order_by(AIConversation.created_at.desc())
    )
    return result.scalars().all()


async def create_conversation(db: AsyncSession, user_id: uuid.UUID, data: dict) -> AIConversation:
    conv = AIConversation(user_id=user_id, **data)
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return conv


async def delete_conversation(db: AsyncSession, conv_id: uuid.UUID) -> None:
    result = await db.execute(select(AIConversation).where(AIConversation.id == conv_id))
    conv = result.scalar_one_or_none()
    if conv:
        await db.delete(conv)
        await db.commit()


async def get_messages(db: AsyncSession, conv_id: uuid.UUID) -> list[AIMessage]:
    result = await db.execute(
        select(AIMessage).where(AIMessage.conversation_id == conv_id).order_by(AIMessage.created_at)
    )
    return result.scalars().all()


# TODO: integrate with actual AI provider
async def send_message(db: AsyncSession, conv_id: uuid.UUID, content: str) -> AIMessage:
    # Store user message
    user_msg = AIMessage(
        conversation_id=conv_id,
        role="user",
        content=content,
    )
    db.add(user_msg)

    # Store placeholder assistant response
    assistant_msg = AIMessage(
        conversation_id=conv_id,
        role="assistant",
        content="AI response placeholder - connect provider to enable",
        tokens_used=0,
    )
    db.add(assistant_msg)
    await db.commit()
    await db.refresh(assistant_msg)
    return assistant_msg


# TODO: integrate with actual AI provider
async def summarize_document(db: AsyncSession, doc_id: uuid.UUID) -> dict:
    return {"summary": "Summarization requires AI provider configuration"}


# TODO: integrate with actual AI provider
async def generate_tags(db: AsyncSession, doc_id: uuid.UUID) -> dict:
    return {"tags": ["auto-tag-1", "auto-tag-2"]}


# TODO: integrate with actual AI provider
async def compare_documents(db: AsyncSession, doc_id_a: uuid.UUID, doc_id_b: uuid.UUID) -> dict:
    return {"comparison": "Document comparison requires AI provider configuration"}


# TODO: integrate with actual AI provider
async def find_related(db: AsyncSession, doc_id: uuid.UUID) -> dict:
    return {"related": []}


async def get_available_models(db: AsyncSession) -> list[dict]:
    result = await db.execute(select(AIProviderModel))
    models = result.scalars().all()
    return [
        {
            "id": str(m.id),
            "provider_id": str(m.provider_id),
            "model_id": m.model_id,
            "display_name": m.display_name,
            "model_type": m.model_type,
            "is_available": m.is_available,
        }
        for m in models
    ]
