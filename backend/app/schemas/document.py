import uuid
from datetime import datetime

from pydantic import BaseModel

from app.schemas.tag import TagResponse


class DocumentCreate(BaseModel):
    title: str
    content: str | None = None
    content_type: str = "note"
    parent_id: uuid.UUID | None = None
    is_public: bool = False


class DocumentUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    summary: str | None = None
    is_public: bool | None = None


class TagAssignRequest(BaseModel):
    tag_id: uuid.UUID


class DocumentResponse(BaseModel):
    id: uuid.UUID
    owner_id: uuid.UUID
    title: str
    content: str | None = None
    content_type: str
    summary: str | None = None
    parent_id: uuid.UUID | None = None
    is_public: bool
    version: int
    is_favorited: bool = False
    viewed_at: datetime | None = None
    shared_by_username: str | None = None
    shared_permission: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    tags: list[TagResponse] = []

    model_config = {"from_attributes": True}


class DocumentListResponse(BaseModel):
    total: int
    items: list[DocumentResponse]
    page: int
    page_size: int


class VersionResponse(BaseModel):
    id: uuid.UUID
    document_id: uuid.UUID
    version_number: int
    title: str | None = None
    content: str | None = None
    change_summary: str | None = None
    created_by: uuid.UUID | None = None
    created_by_username: str | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class DocumentImportResponse(BaseModel):
    document: DocumentResponse
    tags: list[str] = []
    tag_status: str = "skipped"
    message: str | None = None
