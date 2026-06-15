"""一次性脚本：为已有文档批量生成 embedding。"""
import asyncio
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy import select
from app.core.database import async_session
from app.models.document import Document
from app.services.embedding_service import generate_document_embedding

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)


async def backfill():
    async with async_session() as db:
        result = await db.execute(
            select(Document).where(Document.embedding == None)  # noqa: E711
        )
        docs = result.scalars().all()
        logger.info("发现 %d 篇文档缺少 embedding", len(docs))

        ok = 0
        fail = 0
        for doc in docs:
            emb = await generate_document_embedding(db, doc)
            if emb:
                await db.commit()
                logger.info("  %s [%s] → %d 维", doc.id, doc.title, len(emb))
                ok += 1
            else:
                logger.warning("  %s [%s] → 失败（Provider 未配置或不支持）", doc.id, doc.title)
                fail += 1

        logger.info("完成: %d 成功, %d 失败", ok, fail)


if __name__ == "__main__":
    asyncio.run(backfill())
