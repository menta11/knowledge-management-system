from fastapi import APIRouter

from app.api.v1.auth import router as auth_router
from app.api.v1.collaboration import router as collaboration_router
from app.api.v1.documents import router as documents_router
from app.api.v1.graph import router as graph_router
from app.api.v1.ai import router as ai_router
from app.api.v1.search import router as search_router
from app.api.v1.settings import router as settings_router
from app.api.v1.tags import router as tags_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(documents_router)
api_router.include_router(tags_router)
api_router.include_router(search_router)
api_router.include_router(ai_router)
api_router.include_router(graph_router)
api_router.include_router(collaboration_router)
api_router.include_router(settings_router)
