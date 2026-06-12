# 04-AI 模块后端测试 — 设计规格

> 状态：待实施 | 日期：2026-06-12 | 版本：2.0
> 
> 基于原始测试文档 `D:\projects\KMS TEST\04-AI模块.md` v1.0，对照实际代码重写。

## 一、与原始文档的关键差异

| 项目 | 原始文档 v1.0 | 实际代码（v2.0 基准） |
|------|-------------|-------------------|
| 对话列表响应 | `{total, items, page, page_size}` 分页对象 | 扁平 `list[ConversationResponse]`，无分页 |
| 发送消息 | SSE 流式 `data: [DONE]` | 普通 POST，返回单个 `MessageResponse` |
| `send_message` document_id | 无 | 可选 `document_id`（2026-06-12 新增） |
| 删除对话响应 | `200 {detail: "对话已删除"}` | `204 No Content`，无响应体 |
| 总结请求体 | `{document_id, update_summary}` | 只有 `{document_id}`（自动回填 summary） |
| 标签响应体 | `[{id, name, is_new}]` 结构化对象数组 | `{tags: ["Python", ...]}` 简单字符串数组 |
| 对比响应体 | `{comparison, common_points, differences}` | 只有 `{comparison: "..."}` |
| 发现关联 | 基于 embedding 向量 + top_k/threshold | 基于 LLM 文本分析，只传 `{document_id}` |
| 文档问答 | 原始文档未覆盖 | `POST /actions/ask` 端点存在 |
| 模型列表响应 | 按 provider 分组 | 扁平 `list[dict]` |
| 对话/消息权限检查 | 有（403 / "无权访问"） | **无**（只检查对话是否存在，不检查归属） |
| 上下文窗口 | 20 条消息 | **200** 条消息 |
| Mock 策略 | `MockAIProvider` 类 | 新建 `MockAIAdapter`（方案 A） |

## 二、测试目录结构

```
backend/tests/ai/
├── conftest.py            # AI 模块专属 fixture
├── test_conversations.py   # 对话管理 + 发送消息（14 用例）
├── test_actions.py         # AI 操作（10 用例）
└── 04-AI模块.md           # 测试文档 v2.0
```

## 三、Mock 策略

新建 `MockAIAdapter` 类实现 `BaseAIProvider` 接口：

```python
class MockAIAdapter(BaseAIProvider):
    def __init__(self, chat_response="这是 AI 的预设回复内容。", 
                 chat_side_effect=None, tokens=100):
        self._chat_response = chat_response
        self._chat_side_effect = chat_side_effect
        self._tokens = tokens
        self.chat_calls = []  # 记录每次调用的参数

    async def chat(self, messages, **kwargs):
        self.chat_calls.append({"messages": messages, "kwargs": kwargs})
        if self._chat_side_effect:
            raise self._chat_side_effect
        return self._chat_response, self._tokens
```

通过 `monkeypatch.setattr` 替换 `get_provider_for_conversation` 和 `get_default_adapter`。

## 四、用例清单

### 对话管理（8 用例）

| 编号 | 标题 | 优先级 | 类型 |
|------|------|:---:|:---:|
| TC-AI-001 | 获取对话列表 — 有数据 | P0 | 正向 |
| TC-AI-002 | 获取对话列表 — 空列表 | P2 | 边界 |
| TC-AI-003 | 创建对话 — 带 title + provider_id | P0 | 正向 |
| TC-AI-004 | 创建对话 — 仅 title（最小字段） | P1 | 正向 |
| TC-AI-005 | 删除对话 — 成功（级联删除消息） | P1 | 正向 |
| TC-AI-006 | 删除对话 — 对话不存在 | P2 | 异常 |
| TC-AI-007 | 获取消息历史 — 有消息 | P1 | 正向 |
| TC-AI-008 | 获取消息历史 — 无消息（空列表） | P2 | 边界 |

### 发送消息（6 用例）

| 编号 | 标题 | 优先级 | 类型 |
|------|------|:---:|:---:|
| TC-AI-009 | 发送消息 — 成功 | P0 | 正向 |
| TC-AI-010 | 发送消息 — 带 document_id 引用文档 | P0 | 正向 |
| TC-AI-011 | 发送消息 — 首条消息自动设标题 | P1 | 正向 |
| TC-AI-012 | 发送消息 — document_id 对应文档不存在 | P2 | 异常 |
| TC-AI-013 | 发送消息 — 对话不存在 | P2 | 异常 |
| TC-AI-014 | 发送消息 — AI Provider 不可用 | P1 | 异常 |

### AI 操作（10 用例）

| 编号 | 标题 | 优先级 | 类型 |
|------|------|:---:|:---:|
| TC-AI-015 | 总结文档 — 成功 | P0 | 正向 |
| TC-AI-016 | 总结文档 — 文档不存在 | P2 | 异常 |
| TC-AI-017 | 生成标签 — 创建新标签 | P0 | 正向 |
| TC-AI-018 | 生成标签 — 复用已有标签 | P2 | 正向 |
| TC-AI-019 | 生成标签 — 文档不存在 | P2 | 异常 |
| TC-AI-020 | 对比文档 — 成功 | P1 | 正向 |
| TC-AI-021 | 对比文档 — 文档 B 不存在 | P2 | 异常 |
| TC-AI-022 | 发现关联 — 成功 | P1 | 正向 |
| TC-AI-023 | 文档问答 — 成功 | P1 | 正向 |
| TC-AI-024 | 获取模型列表 — 成功 | P1 | 正向 |

### 跳过项（3 项）

| 编号 | 标题 | 原因 |
|------|------|------|
| TC-AI-SKIP-01 | 发送消息 — SSE 流式 | SSE 端点未实现 |
| TC-AI-SKIP-02 | 发送消息/删除 — 他人对话（权限） | 后端未做归属检查 |
| TC-AI-SKIP-03 | 同一篇文档对比自身 | 后端无此校验 |

### 汇总

| 类型 | 数量 |
|------|:----:|
| 正向（P0/P1） | 15 |
| 异常（P1/P2） | 6 |
| 边界（P2） | 3 |
| Skip | 3 |
| **合计可执行** | **24** |
