import uuid
from datetime import datetime

from pydantic import BaseModel


class ConversationCreate(BaseModel):
    title: str | None = None
    provider_id: uuid.UUID | None = None
    model_name: str | None = None


class ConversationResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    title: str | None = None
    provider_id: uuid.UUID | None = None
    model_name: str | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class MessageCreate(BaseModel):
    content: str
    role: str = "user"
    document_id: uuid.UUID | None = None


class MessageResponse(BaseModel):
    id: uuid.UUID
    conversation_id: uuid.UUID
    role: str
    content: str | None = None
    tokens_used: int | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class AIActionRequest(BaseModel):
    document_id: uuid.UUID


class AICompareRequest(BaseModel):
    document_id_a: uuid.UUID
    document_id_b: uuid.UUID


class AIAskRequest(BaseModel):
    document_id: uuid.UUID
    question: str


class MessageBatchItem(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class MessageBatchCreate(BaseModel):
    messages: list[MessageBatchItem]
