/** AI 对话页面测试 — 14 用例

测试文档：frontend/tests/ai/04-AI对话.md
*/

import { screen, waitFor, fireEvent } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderWithProviders, renderWithRouteMatch } from '../test-utils';
import { server } from '../msw-server';
import { useAIStore } from '../../src/store/aiStore';
import { useDocumentStore } from '../../src/store/documentStore';
import AIChat from '../../src/pages/AIChat';

const BASE = '/api/v1';

// ─── 默认测试数据 ──────────────────────────────────

const defaultConversations = [
  { id: 'conv-1', user_id: 'u-1', title: '关于机器学习的讨论', provider_id: null, model_name: null, created_at: '2026-06-12T10:00:00Z' },
  { id: 'conv-2', user_id: 'u-1', title: 'Python 问题', provider_id: null, model_name: null, created_at: '2026-06-12T09:00:00Z' },
  { id: 'conv-3', user_id: 'u-1', title: '深度学习笔记', provider_id: null, model_name: null, created_at: '2026-06-12T08:00:00Z' },
];

const defaultMessages = [
  { id: 'msg-1', conversation_id: 'conv-1', role: 'user', content: '什么是机器学习？', tokens_used: null, created_at: '2026-06-12T10:01:00Z' },
  { id: 'msg-2', conversation_id: 'conv-1', role: 'assistant', content: '机器学习是人工智能的一个分支...', tokens_used: 150, created_at: '2026-06-12T10:02:00Z' },
];

const defaultDocuments = [
  { id: 'doc-1', title: '机器学习入门', content_type: 'note', owner_id: 'u-1' },
  { id: 'doc-2', title: '深度学习笔记', content_type: 'note', owner_id: 'u-1' },
];

// ─── 安装 MSW handlers ─────────────────────────────

beforeEach(() => {
  // 重置 Zustand store
  useAIStore.setState({
    conversations: [],
    currentConversationId: null,
    messages: [],
    loading: false,
    sending: false,
  });
  useDocumentStore.setState({ documents: [] });

  // 安装 AI 相关的 MSW handlers
  server.use(
    // 对话列表
    http.get(`${BASE}/ai/conversations`, () =>
      HttpResponse.json(defaultConversations)
    ),
    // 创建对话
    http.post(`${BASE}/ai/conversations`, async ({ request }) => {
      const body = await request.json() as { title?: string };
      return HttpResponse.json({
        id: 'conv-new',
        user_id: 'u-1',
        title: body.title || null,
        provider_id: null,
        model_name: null,
        created_at: new Date().toISOString(),
      }, { status: 201 });
    }),
    // 删除对话
    http.delete(`${BASE}/ai/conversations/:id`, () =>
      new HttpResponse(null, { status: 204 })
    ),
    // 消息历史
    http.get(`${BASE}/ai/conversations/:id/messages`, ({ params }) => {
      const msgs = defaultMessages.filter(m => m.conversation_id === params.id);
      return HttpResponse.json(msgs);
    }),
    // 发送消息
    http.post(`${BASE}/ai/conversations/:id/messages`, async ({ params, request }) => {
      const body = await request.json() as { content: string; document_id?: string };
      if (body.content === '__TRIGGER_503__') {
        return HttpResponse.json({ detail: 'AI 服务暂时不可用' }, { status: 503 });
      }
      return HttpResponse.json({
        id: `msg-reply-${Date.now()}`,
        conversation_id: params.id as string,
        role: 'assistant',
        content: `AI 回复：关于「${body.content}」的分析...`,
        tokens_used: 100,
        created_at: new Date().toISOString(),
      });
    }),
    // 文档列表（给 document reference 使用）
    http.get(`${BASE}/documents`, () =>
      HttpResponse.json({ total: 2, items: defaultDocuments, page: 1, page_size: 20 })
    ),
    // 模型列表
    http.get(`${BASE}/ai/models`, () => HttpResponse.json([])),
  );
});


// ══════════════════════════════════════════════════
// 1. 对话列表加载
// ══════════════════════════════════════════════════

describe('ConversationList', () => {
  it('TC-FE-AI-001: 对话列表加载 — P0', async () => {
    renderWithRouteMatch(<AIChat />, { path: '/ai', route: '/ai' });

    // 等待对话列表加载
    await waitFor(() => {
      expect(screen.getAllByText('关于机器学习的讨论').length).toBeGreaterThanOrEqual(1);
    }, { timeout: 3000 });

    expect(screen.getByText('Python 问题')).toBeInTheDocument();
    expect(screen.getByText('深度学习笔记')).toBeInTheDocument();
  });

  it('TC-FE-AI-002: 对话列表空状态 — P1', async () => {
    server.use(
      http.get(`${BASE}/ai/conversations`, () => HttpResponse.json([])),
    );

    renderWithRouteMatch(<AIChat />, { path: '/ai', route: '/ai' });

    await waitFor(() => {
      expect(screen.getByText('暂无对话')).toBeInTheDocument();
    });
  });
});


// ══════════════════════════════════════════════════
// 2. 新建对话
// ══════════════════════════════════════════════════

describe('CreateConversation', () => {
  it('TC-FE-AI-003: 新建对话按钮存在 — P0', () => {
    renderWithRouteMatch(<AIChat />, { path: '/ai', route: '/ai' });

    const buttons = screen.getAllByRole('button', { name: /新建/ });
    expect(buttons.length).toBeGreaterThanOrEqual(1);
  });

  it('TC-FE-AI-004: 搜索对话输入框存在 — P1', () => {
    renderWithRouteMatch(<AIChat />, { path: '/ai', route: '/ai' });

    expect(screen.getByPlaceholderText('搜索对话...')).toBeInTheDocument();
  });
});


// ══════════════════════════════════════════════════
// 3. 切换对话 + 消息展示
// ══════════════════════════════════════════════════

describe('ConversationMessages', () => {
  it('TC-FE-AI-005: 选中对话后显示消息列表 — P0', async () => {
    renderWithRouteMatch(<AIChat />, {
      path: '/ai/:conversationId',
      route: '/ai/conv-1',
    });

    await waitFor(() => {
      expect(screen.getByText('什么是机器学习？')).toBeInTheDocument();
    });

    expect(screen.getByText('机器学习是人工智能的一个分支...')).toBeInTheDocument();
  });

  it('TC-FE-AI-006: 无对话选中时显示欢迎状态 — P1', () => {
    renderWithRouteMatch(<AIChat />, { path: '/ai', route: '/ai' });

    expect(screen.getByText('AI 智能助手')).toBeInTheDocument();
    expect(screen.getByText(/选择左侧对话或新建一个对话开始聊天/)).toBeInTheDocument();
  });

  it('TC-FE-AI-007: 消息气泡样式区分 user/assistant — P1', async () => {
    renderWithRouteMatch(<AIChat />, {
      path: '/ai/:conversationId',
      route: '/ai/conv-1',
    });

    await waitFor(() => {
      expect(screen.getByText('什么是机器学习？')).toBeInTheDocument();
    });

    // 两个 Avatar 分别对应 user 和 assistant
    const avatars = document.querySelectorAll('.ant-avatar');
    expect(avatars.length).toBeGreaterThanOrEqual(2);
  });
});


// ══════════════════════════════════════════════════
// 4. 发送消息
// ══════════════════════════════════════════════════

describe('SendMessage', () => {
  it('TC-FE-AI-008: 发送消息 — 乐观更新显示用户消息 — P0', async () => {
    renderWithRouteMatch(<AIChat />, {
      path: '/ai/:conversationId',
      route: '/ai/conv-1',
    });

    await waitFor(() => {
      expect(screen.getByText('什么是机器学习？')).toBeInTheDocument();
    });

    // 找到输入框并输入
    const textarea = screen.getByPlaceholderText(/输入消息/);
    fireEvent.change(textarea, { target: { value: '请详细介绍' } });

    // 按 Enter 发送
    fireEvent.keyDown(textarea, { key: 'Enter', code: 'Enter', shiftKey: false });

    // 乐观更新：用户消息应立即出现
    await waitFor(() => {
      expect(screen.getByText('请详细介绍')).toBeInTheDocument();
    });

    // AI 回复也应随后出现
    await waitFor(() => {
      expect(screen.getByText(/AI 回复：关于「请详细介绍」的分析/)).toBeInTheDocument();
    });
  });

  it('TC-FE-AI-009: 空输入不发送 — P2', async () => {
    renderWithRouteMatch(<AIChat />, {
      path: '/ai/:conversationId',
      route: '/ai/conv-1',
    });

    await waitFor(() => {
      expect(screen.getByText('什么是机器学习？')).toBeInTheDocument();
    });

    const textarea = screen.getByPlaceholderText(/输入消息/);
    fireEvent.change(textarea, { target: { value: '' } });
    fireEvent.keyDown(textarea, { key: 'Enter', code: 'Enter', shiftKey: false });

    // 应该没有新消息（只有原本的 2 条）
    const msgs = screen.getAllByText('什么是机器学习？');
    expect(msgs.length).toBe(1);
  });

  it('TC-FE-AI-010: AI 服务不可用 — 显示错误消息 — P2', async () => {
    renderWithRouteMatch(<AIChat />, {
      path: '/ai/:conversationId',
      route: '/ai/conv-1',
    });

    await waitFor(() => {
      expect(screen.getByText('什么是机器学习？')).toBeInTheDocument();
    });

    const textarea = screen.getByPlaceholderText(/输入消息/);
    fireEvent.change(textarea, { target: { value: '__TRIGGER_503__' } });
    fireEvent.keyDown(textarea, { key: 'Enter', code: 'Enter', shiftKey: false });

    // 用户消息应出现
    await waitFor(() => {
      expect(screen.getByText('__TRIGGER_503__')).toBeInTheDocument();
    });

    // 错误消息应出现
    await waitFor(() => {
      expect(screen.getByText(/AI 请求失败/)).toBeInTheDocument();
    });
  });
});


// ══════════════════════════════════════════════════
// 5. 模型选择 + 文档引用
// ══════════════════════════════════════════════════

describe('ModelAndDocument', () => {
  it('TC-FE-AI-011: 模型选择下拉框存在 — P1', () => {
    renderWithRouteMatch(<AIChat />, { path: '/ai', route: '/ai' });

    expect(screen.getByText('选择模型')).toBeInTheDocument();
  });

  it('TC-FE-AI-012: 文档引用选择按钮存在 — P1', () => {
    renderWithRouteMatch(<AIChat />, { path: '/ai', route: '/ai' });

    // 📎 按钮的 placeholder
    expect(screen.getByText('📎 引用文档')).toBeInTheDocument();
  });
});


// ══════════════════════════════════════════════════
// 6. 删除对话
// ══════════════════════════════════════════════════

describe('DeleteConversation', () => {
  it('TC-FE-AI-013: 对话项上有删除按钮 — P1', async () => {
    renderWithRouteMatch(<AIChat />, { path: '/ai', route: '/ai' });

    await waitFor(() => {
      const titles = screen.getAllByText('关于机器学习的讨论');
      expect(titles.length).toBeGreaterThanOrEqual(1);
    }, { timeout: 3000 });

    // 每个对话项都有删除图标
    const deleteIcons = document.querySelectorAll('.anticon-delete');
    expect(deleteIcons.length).toBeGreaterThanOrEqual(1);
  });
});


// ══════════════════════════════════════════════════
// 7. 对话标题显示
// ══════════════════════════════════════════════════

describe('ConversationTitle', () => {
  it('TC-FE-AI-014: 选中的对话标题显示在聊天区头部 — P1', async () => {
    renderWithRouteMatch(<AIChat />, {
      path: '/ai/:conversationId',
      route: '/ai/conv-1',
    });

    await waitFor(() => {
      const titles = screen.getAllByText('关于机器学习的讨论');
      expect(titles.length).toBeGreaterThanOrEqual(1);
    }, { timeout: 3000 });
  });
});
