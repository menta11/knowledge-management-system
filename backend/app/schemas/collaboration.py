import uuid
from datetime import datetime

from pydantic import BaseModel


class ShareCreate(BaseModel):
    document_id: uuid.UUID
    shared_with: uuid.UUID
    permission: str
    expires_at: datetime | None = None


class ShareUpdate(BaseModel):
    permission: str | None = None
    expires_at: datetime | None = None


class ShareResponse(BaseModel):
    id: uuid.UUID
    document_id: uuid.UUID
    shared_by: uuid.UUID
    shared_with: uuid.UUID
    permission: str
    expires_at: datetime | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class CommentCreate(BaseModel):
    document_id: uuid.UUID
    content: str
    parent_id: uuid.UUID | None = None


class CommentUpdate(BaseModel):
    content: str


class CommentResponse(BaseModel):
    id: uuid.UUID
    document_id: uuid.UUID
    user_id: uuid.UUID
    parent_id: uuid.UUID | None = None
    content: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    replies: list["CommentResponse"] = []

    model_config = {"from_attributes": True}
