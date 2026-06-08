import uuid
from datetime import datetime

from pydantic import BaseModel


class TagCreate(BaseModel):
    name: str
    color: str | None = None
    description: str | None = None


class TagUpdate(BaseModel):
    name: str | None = None
    color: str | None = None
    description: str | None = None


class TagResponse(BaseModel):
    id: uuid.UUID
    name: str
    color: str | None = None
    description: str | None = None
    usage_count: int
    created_at: datetime | None = None

    model_config = {"from_attributes": True}
