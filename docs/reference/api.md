# API 设计

## 认证机制

- **双 Token**：access_token（30分钟） + refresh_token（7天）
- 前端自动拦截 401 并静默刷新，用户无感知
- 密码哈希：直接使用 bcrypt（非 passlib，因 passlib 1.7.4 不兼容 bcrypt 5.x）

## 分享权限（4 级递增）

| 权限 | 查看 | 评论 | 编辑 | 分享/删除 |
|------|:---:|:---:|:---:|:---:|
| view | ✅ | ❌ | ❌ | ❌ |
| comment | ✅ | ✅ | ❌ | ❌ |
| edit | ✅ | ✅ | ✅ | ❌ |
| admin | ✅ | ✅ | ✅ | ✅ |

## 端点总览（8 模块，~50 端点）

**认证 `/api/v1/auth`（7个）：** register, login, refresh, me(GET/PUT), change-password, **user-search**

**文档 `/api/v1/documents`（9个）：** 列表(含分享文档), 创建, 详情(含分享/公开), 更新(含分享 edit/admin 权限), 删除, 版本列表(含修改人), 特定版本, 收藏/取消, 树状目录

**标签 `/api/v1/tags`（5个）：** 列表, 创建, 更新, 删除, 标签下文档

**AI `/api/v1/ai`（11个）：** 对话列表, 创建对话, 删除对话, 消息历史, 发送消息(支持可选 `document_id`), 总结文档, 生成标签, 对比文档, 发现关联, **文档问答**, 可用模型列表

**图谱 `/api/v1/graph`（6个）：** 全图数据, 节点详情, 创建边, 更新边, 删除边, 统计

**协作 `/api/v1/collaboration`（9个）：** 分享(需所有者/admin), 文档分享列表, 修改权限, 取消分享, 分享给我的(过滤过期), 评论列表, 添加评论(需≥comment), 编辑评论(仅作者), 删除评论(作者/所有者)

**搜索 `/api/v1/search`（4个）：** 全文搜索, 语义搜索, 自动补全, 最近访问

**设置 `/api/v1/settings`（6个）：** AI提供商CRUD, 测试连接, 获取模型列表, 用户偏好设置

## 通用约定

- 分页：`?page=1&page_size=20`，返回 `{total, items, page, page_size}`
- 排序：`?sort_by=created_at&order=desc`
- 筛选：`?content_type=note&tag=AI`
- 认证头：`Authorization: Bearer {access_token}`

## 响应增强（2026-06-16）

| 端点 | 增强字段 | 说明 |
|------|---------|------|
| `GET /documents` + `GET /documents/{id}` | `shared_by_username`, `shared_permission` | 分享文档标识来源用户和权限级别 |
| `GET /collaboration/shares/document/{doc_id}` | `document_title`, `shared_by_username`, `shared_with_username` | 分享记录含文档标题和用户名 |
| `GET /collaboration/comments/{doc_id}` + POST/PUT | `user: {id, username, avatar_url}` | 评论嵌套用户信息 |
| `GET /documents/{doc_id}/versions` | `created_by_username` | 版本记录显示实际修改人 |
| `GET /auth/users/search?q=xxx` | `[{id, username, avatar_url}]` | 新增用户搜索端点 |
