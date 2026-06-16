import uuid

from sqlalchemy import Boolean, Column, DateTime, Enum, Float, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# pgvector 已安装，embedding 列启用
from pgvector.sqlalchemy import Vector


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    content = Column(Text)
    content_type = mapped_column(Enum("note", "ai_chat", "markdown", "rich_text", "pdf", "docx", "xlsx", "pptx", "html", "plain_text", name="content_type"), nullable=False)
    summary = Column(Text)
    parent_id = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=True)
    is_public: Mapped[bool] = mapped_column(Boolean, default=False)
    version: Mapped[int] = mapped_column(Integer, default=1)
    embedding = mapped_column(Vector, nullable=True)  # pgvector 向量列（不限维度，支持多 provider）
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    owner = relationship("User", backref="documents")
    versions = relationship("DocumentVersion", backref="document", order_by="DocumentVersion.version_number")
    tags = relationship("Tag", secondary="document_tags", backref="documents")
    # favorites relationship 已移除，统一使用显式 Favorite 模型操作


class DocumentVersion(Base):
    __tablename__ = "document_versions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=False, index=True)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title = mapped_column(String(500))
    content = Column(Text)
    change_summary = mapped_column(String(500))
    created_by = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    creator = relationship("User", foreign_keys=[created_by])


class DocumentTag(Base):
    __tablename__ = "document_tags"

    document_id = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), primary_key=True)
    tag_id = mapped_column(UUID(as_uuid=True), ForeignKey("tags.id"), primary_key=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Favorite(Base):
    __tablename__ = "favorites"

    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    document_id = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), primary_key=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class DocumentView(Base):
    __tablename__ = "document_views"

    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    document_id = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), primary_key=True)
    viewed_at = Column(DateTime(timezone=True), server_default=func.now())
