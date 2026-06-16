import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr


class UserResponse(BaseModel):
    id: uuid.UUID
    username: str
    email: EmailStr
    avatar_url: str | None = None
    is_active: bool
    preferences: dict = {}
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class UserUpdateRequest(BaseModel):
    username: str | None = None
    email: EmailStr | None = None
    avatar_url: str | None = None
    preferences: dict | None = None


class UserSearchResult(BaseModel):
    id: uuid.UUID
    username: str
    avatar_url: str | None = None

    model_config = {"from_attributes": True}
