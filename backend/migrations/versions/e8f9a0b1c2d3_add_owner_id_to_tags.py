"""add owner_id to tags (user-level tag isolation)

Revision ID: e8f9a0b1c2d3
Revises: 2949d923ac6d
Create Date: 2026-06-15 10:23:07

此迁移将 tags 表从全局共享改为用户隔离：
1. 添加 owner_id 列（先 nullable，回填后改 NOT NULL）
2. 删除无关联文档的孤立标签
3. 对有关联文档的标签，取第一个关联文档的 owner_id 回填
4. 删除旧的 tags.name 全局 UNIQUE 索引
5. 创建 (name, owner_id) 复合唯一约束
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID


# revision identifiers, used by Alembic.
revision = "e8f9a0b1c2d3"
down_revision = "2949d923ac6d"
branch_labels = None
depends_on = None


def upgrade():
    # 1. 添加 owner_id 列（先允许 NULL）
    op.add_column("tags", sa.Column("owner_id", UUID(as_uuid=True), nullable=True))
    op.create_index("ix_tags_owner_id", "tags", ["owner_id"])

    # 2. 删除无 document_tags 关联的孤立标签
    op.execute(sa.text("""
        DELETE FROM tags
        WHERE id NOT IN (
            SELECT DISTINCT tag_id FROM document_tags
        )
    """))

    # 3. 回填：取每个标签关联的第一个文档的 owner_id
    op.execute(sa.text("""
        UPDATE tags t
        SET owner_id = (
            SELECT d.owner_id
            FROM document_tags dt
            JOIN documents d ON d.id = dt.document_id
            WHERE dt.tag_id = t.id
            LIMIT 1
        )
        WHERE t.owner_id IS NULL
    """))

    # 4. 如果仍有 NULL（理论上不应该），设置一个默认值让迁移能通过
    #    实际不会发生，因为步骤 2 已删除无关联文档的标签

    # 5. 改为 NOT NULL
    op.alter_column("tags", "owner_id", nullable=False)

    # 6. 删除旧的全局 UNIQUE 索引
    op.drop_index("ix_tags_name", table_name="tags")

    # 7. 创建 (name, owner_id) 复合唯一约束
    op.create_unique_constraint("uq_tags_name_owner", "tags", ["name", "owner_id"])

    # 8. name 列仍需单列索引（用于 owner-scoped 查询）
    op.create_index("ix_tags_name", "tags", ["name"])


def downgrade():
    # 回退：恢复全局唯一 name，删除 owner_id

    # 1. 删除复合唯一约束
    op.drop_constraint("uq_tags_name_owner", "tags", type_="unique")

    # 2. 删除 name 普通索引
    op.drop_index("ix_tags_name", table_name="tags")

    # 3. 恢复全局 UNIQUE
    op.create_index("ix_tags_name", "tags", ["name"], unique=True)

    # 4. 删除 owner_id 列
    op.drop_index("ix_tags_owner_id", table_name="tags")
    op.drop_column("tags", "owner_id")
