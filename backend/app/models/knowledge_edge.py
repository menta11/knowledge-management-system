import uuid

from sqlalchemy import Column, DateTime, Enum, Float, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class KnowledgeEdge(Base):
    __tablename__ = "knowledge_edges"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    source_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=False, index=True)
    target_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=False, index=True)
    relation_type = mapped_column(
        Enum("related_to", "depends_on", "derived_from", "contradicts", "supports", name="relation_type"),
        nullable=False,
    )
    weight = mapped_column(Float, default=1.0)
    description = mapped_column(String(500))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    source = relationship("Document", foreign_keys=[source_id], backref="outgoing_edges")
    target = relationship("Document", foreign_keys=[target_id], backref="incoming_edges")
