"""文档导入编排：解析 → 建文档 → 自动打标签"""

import uuid
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document import Document
from app.services import document_service, ai_service
from app.services.parsers import (
    parse, _content_type_for_ext, ParsedDocument,
)
from app.services.ai_providers import ProviderNotConfiguredError


MAX_FILE_SIZE = 20 * 1024 * 1024  # 20MB


class FileTooLargeError(ValueError):
    def __init__(self):
        super().__init__("文件过大（上限 20MB）")


@dataclass
class ImportResult:
    document: Document
    tags: list[str]
    tag_status: str  # "generated" | "skipped"
    message: str | None = None


async def import_document(
    db: AsyncSession,
    owner_id: uuid.UUID,
    filename: str,
    raw: bytes,
    title_override: str | None = None,
    parent_id: uuid.UUID | None = None,
) -> ImportResult:
    # 1. 大小校验
    if len(raw) > MAX_FILE_SIZE:
        raise FileTooLargeError()

    # 2. 解析
    parsed: ParsedDocument = parse(filename, raw)

    # 3. 派生 content_type
    content_type = _content_type_for_ext(filename) or "note"

    # 4. 建文档
    data = {
        "title": title_override or parsed.title or "未命名文档",
        "content": parsed.content_html,
        "content_type": content_type,
    }
    if parent_id:
        data["parent_id"] = parent_id
    doc = await document_service.create_document(db, owner_id, data)

    # 5. 自动打标签
    tags: list[str] = []
    tag_status = "skipped"
    message: str | None = None
    try:
        result = await ai_service.generate_tags(db, doc.id, owner_id)
        tags = result.get("tags", [])
        tag_status = "generated"
    except ProviderNotConfiguredError:
        message = "未配置 AI Provider，跳过自动打标签"
    except ConnectionError:
        message = "AI 服务连接失败，文档已导入"
    except RuntimeError:
        message = "AI 打标签失败，文档已导入"

    return ImportResult(
        document=doc,
        tags=tags,
        tag_status=tag_status,
        message=message,
    )
