"""split_chat_embedding_enabled

Revision ID: cd858264fe3d
Revises: e8f9a0b1c2d3
Create Date: 2026-06-15 14:51:22.996865

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'cd858264fe3d'
down_revision: Union[str, None] = 'e8f9a0b1c2d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('ai_providers', sa.Column('is_chat_enabled', sa.Boolean(), nullable=False, server_default='true'))
    op.add_column('ai_providers', sa.Column('is_embedding_enabled', sa.Boolean(), nullable=False, server_default='false'))
    # 数据迁移：旧 is_enabled=true → 两个新字段都设 true
    op.execute("UPDATE ai_providers SET is_chat_enabled = is_enabled, is_embedding_enabled = false")


def downgrade() -> None:
    op.drop_column('ai_providers', 'is_embedding_enabled')
    op.drop_column('ai_providers', 'is_chat_enabled')
