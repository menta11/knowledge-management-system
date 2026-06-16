"""add user_id to ai_providers and ai_provider_models

Revision ID: 1899e489fbff
Revises: c6c61f039286
Create Date: 2026-06-16 14:49:56.942937

此迁移将 ai_providers 和 ai_provider_models 从全局共享改为用户隔离：
1. 添加 user_id 列（先 nullable）
2. 回填：取第一个用户的 id 赋值给现有 provider
3. 改为 NOT NULL
4. ai_provider_models 从关联的 provider 继承 user_id
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '1899e489fbff'
down_revision: Union[str, None] = 'c6c61f039286'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # === ai_providers 表 ===
    # 1. 添加 user_id 列（先允许 NULL）
    op.add_column("ai_providers", sa.Column("user_id", sa.UUID(), nullable=True))
    op.create_index("ix_ai_providers_user_id", "ai_providers", ["user_id"])

    # 2. 回填：取第一个用户的 id
    op.execute(sa.text("""
        UPDATE ai_providers
        SET user_id = (SELECT id FROM users ORDER BY created_at LIMIT 1)
        WHERE user_id IS NULL
    """))

    # 3. 如果 users 表为空，删除所有无主 provider
    op.execute(sa.text("""
        DELETE FROM ai_providers WHERE user_id IS NULL
    """))

    # 4. 改为 NOT NULL
    op.alter_column("ai_providers", "user_id", nullable=False)

    # 5. 添加 FK 约束
    op.create_foreign_key("fk_ai_providers_user_id", "ai_providers", "users", ["user_id"], ["id"])

    # === ai_provider_models 表 ===
    # 6. 添加 user_id 列（先允许 NULL）
    op.add_column("ai_provider_models", sa.Column("user_id", sa.UUID(), nullable=True))
    op.create_index("ix_ai_provider_models_user_id", "ai_provider_models", ["user_id"])

    # 7. 回填：从关联的 provider 继承 user_id
    op.execute(sa.text("""
        UPDATE ai_provider_models
        SET user_id = (SELECT p.user_id FROM ai_providers p WHERE p.id = ai_provider_models.provider_id)
        WHERE user_id IS NULL
    """))

    # 8. 改为 NOT NULL
    op.alter_column("ai_provider_models", "user_id", nullable=False)

    # 9. 添加 FK 约束
    op.create_foreign_key("fk_ai_provider_models_user_id", "ai_provider_models", "users", ["user_id"], ["id"])


def downgrade() -> None:
    # ai_provider_models
    op.drop_constraint("fk_ai_provider_models_user_id", "ai_provider_models", type_="foreignkey")
    op.drop_index("ix_ai_provider_models_user_id", table_name="ai_provider_models")
    op.drop_column("ai_provider_models", "user_id")

    # ai_providers
    op.drop_constraint("fk_ai_providers_user_id", "ai_providers", type_="foreignkey")
    op.drop_index("ix_ai_providers_user_id", table_name="ai_providers")
    op.drop_column("ai_providers", "user_id")
