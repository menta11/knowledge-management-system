import uuid
from datetime import datetime

from pydantic import BaseModel


class ProviderCreate(BaseModel):
    name: str
    provider_type: str
    api_key: str | None = None
    base_url: str | None = None
    default_model: str | None = None
    default_embedding_model: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None


class ProviderUpdate(BaseModel):
    name: str | None = None
    api_key: str | None = None
    base_url: str | None = None
    is_enabled: bool | None = None
    is_chat_enabled: bool | None = None
    is_embedding_enabled: bool | None = None
    default_model: str | None = None
    default_embedding_model: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None


class ProviderResponse(BaseModel):
    id: uuid.UUID
    name: str
    provider_type: str
    api_key_masked: str | None = None
    base_url: str | None = None
    is_chat_enabled: bool
    is_embedding_enabled: bool
    default_model: str | None = None
    default_embedding_model: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class TestConnectionResult(BaseModel):
    success: bool
    message: str
    latency_ms: float | None = None
    models_count: int | None = None
