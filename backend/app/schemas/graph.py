import uuid
from datetime import datetime

from pydantic import BaseModel


class EdgeCreate(BaseModel):
    source_id: uuid.UUID
    target_id: uuid.UUID
    relation_type: str
    weight: float | None = None
    description: str | None = None


class EdgeUpdate(BaseModel):
    relation_type: str | None = None
    weight: float | None = None
    description: str | None = None


class EdgeResponse(BaseModel):
    id: uuid.UUID
    source_id: uuid.UUID
    target_id: uuid.UUID
    relation_type: str
    weight: float | None = None
    description: str | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class GraphData(BaseModel):
    nodes: list[dict]
    edges: list[EdgeResponse]


class GraphStats(BaseModel):
    node_count: int
    edge_count: int
    density: float
