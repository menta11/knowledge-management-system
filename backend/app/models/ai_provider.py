import uuid

from sqlalchemy import Boolean, Column, DateTime, Enum, Float, ForeignKey, Integer, String, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class AIProvider(Base):
    __tablename__ = "ai_providers"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    provider_type: Mapped[str] = mapped_column(String(50), nullable=False)
    api_key = mapped_column(String(500))
    base_url = mapped_column(String(500))
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    is_chat_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    is_embedding_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    default_model = mapped_column(String(100))
    default_embedding_model = mapped_column(String(100))
    temperature = mapped_column(Float, default=0.7)
    max_tokens = mapped_column(Integer, default=4096)
    extra_config = mapped_column(JSONB, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    models = relationship("AIProviderModel", backref="provider")
    owner = relationship("User", backref="ai_providers")


class AIProviderModel(Base):
    __tablename__ = "ai_provider_models"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    provider_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("ai_providers.id"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    model_id: Mapped[str] = mapped_column(String(100), nullable=False)
    display_name = mapped_column(String(100))
    model_type = mapped_column(Enum("chat", "embedding", "multimodal", name="model_type"), nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True)
    last_checked_at = Column(DateTime(timezone=True))
