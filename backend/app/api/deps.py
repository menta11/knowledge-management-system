from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session


async def get_db():
    async with async_session() as session:
        yield session
