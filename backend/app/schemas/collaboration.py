import uuid
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, field_validator


class ShareCreate(BaseModel):
    document_id: uuid.UUID
    shared_with: uuid.UUID
    permission: Literal["view", "comment", "edit", "admin"]
    expires_at: datetime | None = None

    @field_validator("expires_at")
    @classmethod
    def expires_at_must_be_future(cls, v: datetime | None) -> datetime | None:
        if v is not None and v <= datetime.now(timezone.utc):
            raise ValueError("过期时间必须在将来")
        return v


class ShareUpdate(BaseModel):
    permission: Literal["view", "comment", "edit", "admin"] | None = None
    expires_at: datetime | None = None

    @field_validator("expires_at")
    @classmethod
    def expires_at_must_be_future(cls, v: datetime | None) -> datetime | None:
        if v is not None and v <= datetime.now(timezone.utc):
            raise ValueError("过期时间必须在将来")
        return v


class ShareResponse(BaseModel):
    id: uuid.UUID
    document_id: uuid.UUID
    shared_by: uuid.UUID
    shared_with: uuid.UUID
    permission: str
    document_title: str = ""
    shared_by_username: str = ""
    shared_with_username: str = ""
    expires_at: datetime | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class CommentUserResponse(BaseModel):
    id: uuid.UUID
    username: str
    avatar_url: str | None = None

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
    user: CommentUserResponse | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    replies: list["CommentResponse"] = []

    model_config = {"from_attributes": True}
