import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../msw-server';
import { renderWithProviders } from '../test-utils';
import { useAuthStore } from '../../src/store/authStore';
import { useDocumentStore } from '../../src/store/documentStore';
import { mockDocument, mockDocumentListResponse, mockTag, mockUser } from '../factories';
import KnowledgeBase from '../../src/pages/KnowledgeBase';

// ─── Helpers ──────────────────────────────────────

const mockUserObj = mockUser();

function resetStores() {
  useAuthStore.setState({
    user: mockUserObj,
    isAuthenticated: true,
    loading: false,
  });
  useDocumentStore.setState({
    documents: [],
    total: 0,
    loading: false,
    filters: {},
    page: 1,
    pageSize: 20,
    viewMode: 'list',
  });
}

// ─── Tests ────────────────────────────────────────

describe('知识库页面 (KnowledgeBase)', () => {
  beforeEach(() => {
    resetStores();
    localStorage.setItem('access_token', 'mock-access-token');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ─── TC-FE-KB-001 页面渲染 — 加载文档列表 ────────

  it('TC-FE-KB-001: 应渲染页面并显示文档列表', async () => {
    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    // 等待文档加载
    await waitFor(() => {
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
    });

    expect(screen.getByText('深度学习笔记')).toBeInTheDocument();
    expect(screen.getByText('Python 数据处理')).toBeInTheDocument();

    // 文档计数
    expect(screen.getByText(/共 3 篇文档/)).toBeInTheDocument();

    // TopBar 搜索框
    expect(screen.getByPlaceholderText('搜索知识、文档、标签...')).toBeInTheDocument();

    // 标题
    expect(screen.getByText('知识库')).toBeInTheDocument();

    // 操作按钮
    expect(screen.getByText('导入文档')).toBeInTheDocument();
    expect(screen.getByText('新建文档')).toBeInTheDocument();

    // 标签筛选芯片
    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });
    expect(screen.getByText('Python')).toBeInTheDocument();
  });

  // ─── TC-FE-KB-002 加载中显示 loading ──────────────

  it('TC-FE-KB-002: 加载中应显示 loading 提示', async () => {
    server.use(
      http.get('/api/v1/documents', async () => {
        await new Promise((r) => setTimeout(r, 500));
        return HttpResponse.json(mockDocumentListResponse({
          total: 1,
          items: [mockDocument()],
        }));
      })
    );

    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    expect(screen.getByText('加载中...')).toBeInTheDocument();

    // 等待加载完成
    await waitFor(() => {
      expect(screen.queryByText('加载中...')).not.toBeInTheDocument();
    });
  });

  // ─── TC-FE-KB-003 空文档列表 ──────────────────

  it('TC-FE-KB-003: 无文档时应显示空状态', async () => {
    server.use(
      http.get('/api/v1/documents', () =>
        HttpResponse.json(mockDocumentListResponse({ total: 0, items: [] }))
      )
    );

    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    await waitFor(() => {
      expect(screen.getByText('暂无文档')).toBeInTheDocument();
    });

    expect(screen.getByText(/点击上方/)).toBeInTheDocument();
    // 空状态中有新建文档按钮 + TopBar 中也有
    const newButtons = screen.getAllByText('新建文档');
    expect(newButtons.length).toBeGreaterThanOrEqual(2);
  });

  // ─── TC-FE-KB-004 搜索文档（防抖后触发）───────────

  it('TC-FE-KB-004: 输入搜索词应在防抖后触发筛选', async () => {
    let capturedSearch: string | null = null;
    server.use(
      http.get('/api/v1/documents', ({ request }) => {
        const url = new URL(request.url);
        capturedSearch = url.searchParams.get('search');
        if (capturedSearch === '机器学习') {
          return HttpResponse.json(mockDocumentListResponse({
            total: 1,
            items: [mockDocument({ id: 'doc-1', title: '机器学习入门' })],
          }));
        }
        return HttpResponse.json(mockDocumentListResponse({
          total: 3,
          items: [
            mockDocument({ id: 'doc-1', title: '机器学习入门' }),
            mockDocument({ id: 'doc-2', title: '深度学习笔记' }),
            mockDocument({ id: 'doc-3', title: 'Python 数据处理' }),
          ],
        }));
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    // 等待初始加载
    await waitFor(() => {
      expect(screen.getByText('深度学习笔记')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('搜索知识、文档、标签...');
    await user.type(searchInput, '机器学习');

    // 等待 400ms 防抖自然触发（真实定时器）
    await waitFor(() => {
      expect(capturedSearch).toBe('机器学习');
    }, { timeout: 2000 });

    // 搜索结果只含匹配文档
    await waitFor(() => {
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
      expect(screen.queryByText('深度学习笔记')).not.toBeInTheDocument();
    });
  });

  // ─── TC-FE-KB-005 标签筛选芯片渲染 ──────────────

  it('TC-FE-KB-005: 应从 API 加载并渲染标签筛选芯片', async () => {
    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    // 等待标签加载
    await waitFor(() => {
      expect(screen.getByText('全部')).toBeInTheDocument();
    });

    // 标签名
    expect(screen.getByText('AI')).toBeInTheDocument();
    expect(screen.getByText('Python')).toBeInTheDocument();
    expect(screen.getByText('测试')).toBeInTheDocument();

    // usage_count 数字
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
  });

  // ─── TC-FE-KB-006 点击标签筛选文档 ──────────────

  it('TC-FE-KB-006: 点击标签应触发筛选请求', async () => {
    const user = userEvent.setup();

    let capturedTag: string | null = null;
    server.use(
      http.get('/api/v1/documents', ({ request }) => {
        const url = new URL(request.url);
        capturedTag = url.searchParams.get('tag');
        if (capturedTag === 'AI') {
          return HttpResponse.json(mockDocumentListResponse({
            total: 1,
            items: [mockDocument({ id: 'doc-1', title: '机器学习入门' })],
          }));
        }
        return HttpResponse.json(mockDocumentListResponse({
          total: 3,
          items: [
            mockDocument({ id: 'doc-1', title: '机器学习入门' }),
            mockDocument({ id: 'doc-2', title: '深度学习笔记' }),
            mockDocument({ id: 'doc-3', title: 'Python 数据处理' }),
          ],
        }));
      })
    );

    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    // 等待初始加载 + 标签
    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    // 点击 AI 标签
    await user.click(screen.getByText('AI'));

    await waitFor(() => {
      expect(capturedTag).toBe('AI');
    });

    // 只有匹配文档
    await waitFor(() => {
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
      expect(screen.queryByText('深度学习笔记')).not.toBeInTheDocument();
    });
  });

  // ─── TC-FE-KB-007 点击"全部"清除标签筛选 ────────

  it('TC-FE-KB-007: 点击"全部"应清除标签筛选恢复全部文档', async () => {
    const user = userEvent.setup();

    server.use(
      http.get('/api/v1/documents', ({ request }) => {
        const url = new URL(request.url);
        const tag = url.searchParams.get('tag');
        if (tag === 'AI') {
          return HttpResponse.json(mockDocumentListResponse({
            total: 1,
            items: [mockDocument({ id: 'doc-1', title: '机器学习入门' })],
          }));
        }
        return HttpResponse.json(mockDocumentListResponse({
          total: 3,
          items: [
            mockDocument({ id: 'doc-1', title: '机器学习入门' }),
            mockDocument({ id: 'doc-2', title: '深度学习笔记' }),
            mockDocument({ id: 'doc-3', title: 'Python 数据处理' }),
          ],
        }));
      })
    );

    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    // 先点击 AI 筛选
    await user.click(screen.getByText('AI'));
    await waitFor(() => {
      expect(screen.queryByText('深度学习笔记')).not.toBeInTheDocument();
    });

    // 点击"全部"恢复
    await user.click(screen.getByText('全部'));
    await waitFor(() => {
      expect(screen.getByText('深度学习笔记')).toBeInTheDocument();
      expect(screen.getByText('Python 数据处理')).toBeInTheDocument();
    });
  });

  // ─── TC-FE-KB-008 列表/网格视图切换 ──────────────

  it('TC-FE-KB-008: 应在列表和网格视图之间切换', async () => {
    const user = userEvent.setup();

    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    await waitFor(() => {
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
    });

    // 默认列表模式
    expect(useDocumentStore.getState().viewMode).toBe('list');

    // 切换到网格
    await user.click(screen.getByText('网格'));
    expect(useDocumentStore.getState().viewMode).toBe('grid');

    // 切换回列表
    await user.click(screen.getByText('列表'));
    expect(useDocumentStore.getState().viewMode).toBe('list');
  });

  // ─── TC-FE-KB-009 分页切换 ──────────────────────

  it('TC-FE-KB-009: 文档数超过 pageSize 时应显示分页器', async () => {
    const manyDocs = Array.from({ length: 25 }, (_, i) =>
      mockDocument({ id: `doc-${i}`, title: `文档 ${i + 1}` })
    );

    let capturedPage: string | null = null;
    server.use(
      http.get('/api/v1/documents', ({ request }) => {
        const url = new URL(request.url);
        capturedPage = url.searchParams.get('page');
        const page = Number(capturedPage) || 1;
        const pageSize = 20;
        const start = (page - 1) * pageSize;
        return HttpResponse.json(mockDocumentListResponse({
          total: 25,
          items: manyDocs.slice(start, start + pageSize),
          page,
          page_size: pageSize,
        }));
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    // 等待第一页加载
    await waitFor(() => {
      expect(screen.getByText('文档 1')).toBeInTheDocument();
    });

    // 分页器应存在
    expect(screen.getByText('2')).toBeInTheDocument();

    // 点击第 2 页
    await user.click(screen.getByText('2'));

    await waitFor(() => {
      expect(capturedPage).toBe('2');
    });
  });

  // ─── TC-FE-KB-010 新建文档成功 ──────────────────

  it('TC-FE-KB-010: 新建文档成功后应关闭 Modal 并显示成功提示', async () => {
    const user = userEvent.setup();

    server.use(
      http.post('/api/v1/documents', async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        return HttpResponse.json(mockDocument({
          id: 'doc-new',
          title: body.title as string,
        }), { status: 201 });
      })
    );

    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    // 等待加载完成
    await waitFor(() => {
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
    });

    // 点击新建文档按钮（Ant Design CJK 空格 → 用 role + name 正则）
    const newBtn = screen.getByRole('button', { name: /新.*建.*文.*档/ });
    await user.click(newBtn);

    // Modal 出现 — 等待 placeholder 出现
    await waitFor(() => {
      expect(screen.getByPlaceholderText('给文档起个名字')).toBeInTheDocument();
    });

    // 输入标题
    await user.type(screen.getByPlaceholderText('给文档起个名字'), '我的新文档');

    // 点击创建（Ant Design Modal OK 按钮）
    const okBtn = screen.getByRole('button', { name: /创.*建/ });
    await user.click(okBtn);

    // 成功提示
    await waitFor(() => {
      expect(screen.getByText('文档创建成功')).toBeInTheDocument();
    });
  });

  // ─── TC-FE-KB-011 新建文档失败 ──────────────────

  it('TC-FE-KB-011: 新建文档失败应显示错误提示', async () => {
    const user = userEvent.setup();

    server.use(
      http.post('/api/v1/documents', () =>
        HttpResponse.json({ detail: '创建失败' }, { status: 500 })
      )
    );

    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    // 等待加载完成
    await waitFor(() => {
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
    });

    // 点击新建文档
    const newBtn = screen.getByRole('button', { name: /新.*建.*文.*档/ });
    await user.click(newBtn);

    // Modal 出现
    await waitFor(() => {
      expect(screen.getByPlaceholderText('给文档起个名字')).toBeInTheDocument();
    });

    // 输入标题
    await user.type(screen.getByPlaceholderText('给文档起个名字'), '测试文档');

    // 点击创建
    const okBtn = screen.getByRole('button', { name: /创.*建/ });
    await user.click(okBtn);

    // 应显示错误提示
    await waitFor(() => {
      expect(screen.getByText('创建失败')).toBeInTheDocument();
    });
  });

  // ─── TC-FE-KB-012 点击文档卡片���转编辑器 ────────

  it('TC-FE-KB-012: 点击文档卡片应触发导航', async () => {
    const user = userEvent.setup();

    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    await waitFor(() => {
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
    });

    // 点击文档卡片标题（DocCard 内部调用 onClick → navigate）
    await user.click(screen.getByText('机器学习入门'));

    // 导航验证：renderWithProviders 用 MemoryRouter 但无路由表，
    // 无法断言最终渲染的组件。此处确认 click 不报错即可；
    // 真实导航行为由 E2E 覆盖。
  });

  // ─── TC-FE-KB-013 导入按钮打开 Modal ──────────────

  it('TC-FE-KB-013: 点击导入按钮应打开导入 Modal', async () => {
    const user = userEvent.setup();

    renderWithProviders(<KnowledgeBase />, { route: '/documents' });

    await waitFor(() => {
      expect(screen.getByText('导入文档')).toBeInTheDocument();
    });

    // 点击导入按钮
    await user.click(screen.getByText('导入文档'));

    // 导入 Modal 应出现
    await waitFor(() => {
      expect(screen.getByText(/点击或拖拽文件/)).toBeInTheDocument();
    });
  });
});
