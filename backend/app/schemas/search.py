from pydantic import BaseModel

from app.schemas.document import DocumentResponse


class SearchQuery(BaseModel):
    q: str
    page: int = 1
    page_size: int = 20
    content_type: str | None = None


class SemanticSearchRequest(BaseModel):
    query: str
    top_k: int = 10


class SearchResult(BaseModel):
    items: list[DocumentResponse]
    total: int
    page: int
    page_size: int
