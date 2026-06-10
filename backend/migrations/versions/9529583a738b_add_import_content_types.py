"""add_import_content_types

Revision ID: 9529583a738b
Revises: 7097984c4d4b
Create Date: 2026-06-10 16:52:56.819007

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9529583a738b'
down_revision: Union[str, None] = '7097984c4d4b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE content_type ADD VALUE 'pdf'")
    op.execute("ALTER TYPE content_type ADD VALUE 'docx'")
    op.execute("ALTER TYPE content_type ADD VALUE 'xlsx'")
    op.execute("ALTER TYPE content_type ADD VALUE 'pptx'")
    op.execute("ALTER TYPE content_type ADD VALUE 'html'")
    op.execute("ALTER TYPE content_type ADD VALUE 'plain_text'")


def downgrade() -> None:
    # PostgreSQL 不支持直接删除 ENUM 值。降级时保留这些值不会导致错误，
    # 仅是枚举中多了几项未使用的值；如需彻底回滚，需重建 ENUM 类型。
    pass
