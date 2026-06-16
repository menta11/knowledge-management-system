# AI 集成架构

## 三层设计

1. **Provider 适配器层**（`services/ai_providers/`）：`BaseAIProvider` 抽象基类，3 个适配器实现
   - `OpenAICompatibleProvider` — 覆盖 openai / deepseek / ollama / openai_compatible
   - `AnthropicProvider` — Anthropic Claude（system prompt 独立参数处理）
   - `GoogleProvider` — 继承 OpenAICompatibleProvider，使用 Google OpenAI 兼容端点
2. **AI Service 层**（`services/ai_service.py`）：对话管理 + 五大 AI 操作（总结/标签/对比/关联/问答）
3. **前端组件层**：ChatPanel / ModelSelector / MessageBubble / QuickPrompts

## Provider 工厂与解析

- `create_provider(provider_orm)` — 根据 `provider_type` 查 `PROVIDER_MAP` 创建适配器
- `get_provider_for_conversation(db, conv)` — 优先对话关联的 provider（含所有权校验），回退到首个已启用
- `get_default_adapter(db, user_id)` — 获取当前用户默认适配器（用于 AI action 函数）
- `get_embedding_adapter(db, user_id)` — 获取当前用户 embedding 适配器

> **用户隔离：** 所有 AI Provider 配置按用户隔离，resolver 函数需传入 `user_id` 以限定查询范围。Chat / Embedding 互斥逻辑仅在同一用户范围内生效。

## 上下文窗口

- 所有主流模型（GPT-5.5 / Claude Sonnet 6 / DeepSeek V4 / Gemini 3.5 Flash）上下文均为 **1M tokens**
- 代码中 `MAX_CONTEXT_CHARS = 1,000,000`，文档内容不截断
- 对话历史加载最近 **200 条**消息
- 模型输出上限默认 **16384 tokens**

## 默认模型版本

| Provider 类型 | Chat 默认模型 | Embedding 默认模型 |
|--------------|-------------|-------------------|
| OpenAI | `gpt-5.5` | `text-embedding-3-small` |
| Anthropic | `claude-sonnet-6-20260514` | 不支持 |
| DeepSeek | `deepseek-v4` | 不支持 |
| Google | `gemini-3.5-flash` | `text-embedding-004` |
| Ollama | `llama3`（本地） | — |
| OpenAI 兼容 | `gpt-3.5-turbo` | 由用户指定 |
| 硅基流动 | `Qwen/Qwen2.5-7B-Instruct` | `BAAI/bge-m3` |

> **Chat/Embedding 分离：** 每个 Provider 有独立的 `is_chat_enabled` / `is_embedding_enabled` 开关。设置页拆为两个子区，各自唯一启用，互不干扰。

## 五大 AI 操作

1. **总结文档**（POST /ai/actions/summarize）：结构化摘要，自动回填 `document.summary`
2. **生成标签**（POST /ai/actions/tags）：LLM 分析内容生成标签，自动创建不存在的 Tag 并关联
3. **对比文档**（POST /ai/actions/compare）：两篇文档的差异分析报告
4. **发现关联**（POST /ai/actions/relate）：LLM 推荐关联文档（简单版，无需 embedding）
5. **文档问答**（POST /ai/actions/ask）：基于单篇文档内容的无状态问答（不写入对话历史）

## AI 模型扩展流程

设置页面 → AI 模型配置 → 添加新提供商 → 4步向导：选择类型 → 填写配置 → 测试连接 → 完成。每个用户独立配置自己的 AI 提供商，启用任意 Provider 时自动禁用同用户的其他 Provider（互斥），始终保持同一用户仅有一个活跃 Chat/Embedding Provider。

支持 OpenAI / Anthropic / Google / DeepSeek / Ollama / OpenAI兼容 六种类型，无需改代码

## 路由层错误处理

AI 操作端点统一异常映射：`ProviderNotConfiguredError` → 503 / `ValueError` → 404 / `ConnectionError` → 503 / `RuntimeError` → 502
