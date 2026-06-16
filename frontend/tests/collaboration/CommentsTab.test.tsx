import { screen, waitFor, fireEvent } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '../test-utils';
import { server } from '../msw-server';
import { mockComment, mockUser } from '../factories';
import CommentsTab from '../../src/components/editor/CommentsTab';
import { useAuthStore } from '../../src/store/authStore';

const BASE = '/api/v1';

/** 初始化 auth store（模拟已登录用户），测试结束后清理 */
function setAuthenticatedUser() {
  useAuthStore.setState({ user: mockUser({ id: 'u-1', username: 'testuser' }), isAuthenticated: true });
  return () => useAuthStore.setState({ user: null, isAuthenticated: false });
}

describe('评论 Tab (CommentsTab)', () => {
  it('TC-FE-CMT-001: 应加载并显示评论列表（含嵌套回复）', async () => {
    renderWithProviders(
      <CommentsTab documentId="doc-1" documentOwnerId="u-1" />,
      { route: '/documents/doc-1' }
    );
    await waitFor(() => {
      expect(screen.getByText('这是一条评论')).toBeInTheDocument();
      expect(screen.getByText('这是回复')).toBeInTheDocument();
      // 用户名
      expect(screen.getByText('testuser')).toBeInTheDocument();
      expect(screen.getByText('other_user')).toBeInTheDocument();
    });
  });

  it('TC-FE-CMT-002: 发送新评论应调用 POST API 并刷新列表', async () => {
    let postedBody: any = null;
    server.use(
      http.post(`${BASE}/collaboration/comments`, async ({ request }) => {
        postedBody = await request.json();
        return HttpResponse.json(
          mockComment({
            id: 'comment-new',
            document_id: 'doc-1',
            content: postedBody.content,
            created_at: new Date().toISOString(),
          }),
          { status: 201 }
        );
      })
    );

    renderWithProviders(
      <CommentsTab documentId="doc-1" documentOwnerId="u-1" />,
      { route: '/documents/doc-1' }
    );

    // 等待初始加载
    await waitFor(() => {
      expect(screen.getByText('这是一条评论')).toBeInTheDocument();
    });

    // 输入并发送
    const input = screen.getByPlaceholderText('添加评论...');
    fireEvent.change(input, { target: { value: '新评论内容' } });
    fireEvent.click(screen.getByRole('button', { name: /发\s?送/ }));

    await waitFor(() => {
      expect(postedBody).toEqual({
        document_id: 'doc-1',
        content: '新评论内容',
      });
    });
  });

  it('TC-FE-CMT-003: 点击「回复」展开回复输入框并发送', async () => {
    let postedBody: any = null;
    server.use(
      http.post(`${BASE}/collaboration/comments`, async ({ request }) => {
        postedBody = await request.json();
        return HttpResponse.json(
          mockComment({
            id: 'comment-reply-new',
            document_id: 'doc-1',
            content: postedBody.content,
            parent_id: postedBody.parent_id,
            created_at: new Date().toISOString(),
          }),
          { status: 201 }
        );
      })
    );

    renderWithProviders(
      <CommentsTab documentId="doc-1" documentOwnerId="u-1" />,
      { route: '/documents/doc-1' }
    );

    await waitFor(() => {
      expect(screen.getByText('这是一条评论')).toBeInTheDocument();
    });

    // 点击顶层评论的「回复」按钮（reply 按钮是 text="回复" 的 button）
    const replyLinks = screen.getAllByRole('button', { name: /回\s?复/ }).filter(
      (b) => b.tagName === 'BUTTON' && b.textContent?.trim().replace(/\s/g, '') === '回复'
    );
    expect(replyLinks.length).toBeGreaterThan(0);
    fireEvent.click(replyLinks[0]);

    // 输入框出现（placeholder 包含用户名）
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/回复 testuser/)).toBeInTheDocument();
    });

    // 输入回复内容
    const replyInput = screen.getByPlaceholderText(/回复 testuser/);
    fireEvent.change(replyInput, { target: { value: '我的回复' } });

    // 提交按钮（type=primary 的 "回 复" 按钮）
    const submitBtn = screen.getAllByRole('button', { name: /回\s?复/ }).find(
      (b) => b.className.includes('ant-btn-primary')
    );
    expect(submitBtn).toBeInTheDocument();
    fireEvent.click(submitBtn!);

    await waitFor(() => {
      expect(postedBody).toEqual({
        document_id: 'doc-1',
        content: '我的回复',
        parent_id: 'comment-1',
      });
    });
  });

  it('TC-FE-CMT-004: 作者编辑自己的评论应调用 PUT API', async () => {
    const cleanup = setAuthenticatedUser();
    let putUrl: string | null = null;
    let putBody: any = null;
    server.use(
      http.put(`${BASE}/collaboration/comments/:id`, async ({ params, request }) => {
        putUrl = params.id as string;
        putBody = await request.json();
        return HttpResponse.json(
          mockComment({
            id: putUrl,
            content: putBody.content,
            updated_at: new Date().toISOString(),
          })
        );
      })
    );

    renderWithProviders(
      <CommentsTab documentId="doc-1" documentOwnerId="u-1" />,
      { route: '/documents/doc-1' }
    );

    await waitFor(() => {
      expect(screen.getByText('这是一条评论')).toBeInTheDocument();
    });

    // 找到自己评论的「编辑」按钮（遍历 button，找包含"编辑"文字的）
    const editBtn = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent?.includes('编辑')
    );
    expect(editBtn).toBeDefined();
    fireEvent.click(editBtn!);

    // 输入框切换为编辑框（应出现「保存」「取消」按钮）
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /保\s?存/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /取\s?消/ })).toBeInTheDocument();
    });

    // 找到编辑用的 textarea（值是原内容）
    const editInput = screen.getByDisplayValue('这是一条评论');
    fireEvent.change(editInput, { target: { value: '修改后的内容' } });
    fireEvent.click(screen.getByRole('button', { name: /保\s?存/ }));

    await waitFor(() => {
      expect(putUrl).toBe('comment-1');
      expect(putBody).toEqual({ content: '修改后的内容' });
    });
    cleanup();
  });

  it('TC-FE-CMT-005: 作者删除自己的评论应调用 DELETE API', async () => {
    const cleanup = setAuthenticatedUser();
    let deletedId: string | null = null;
    server.use(
      http.delete(`${BASE}/collaboration/comments/:id`, ({ params }) => {
        deletedId = params.id as string;
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderWithProviders(
      <CommentsTab documentId="doc-1" documentOwnerId="u-1" />,
      { route: '/documents/doc-1' }
    );

    await waitFor(() => {
      expect(screen.getByText('这是一条评论')).toBeInTheDocument();
    });

    // 找到删除按钮（遍历 button，找包含"删除"文字的）
    const deleteBtn = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent?.includes('删除')
    );
    expect(deleteBtn).toBeDefined();
    fireEvent.click(deleteBtn!);

    // Popconfirm 确认（overlay 中有 "删除" 按钮，组件本身也有 "删除" 按钮，取最后一个）
    await waitFor(() => {
      expect(screen.getByText('确定删除这条评论？')).toBeInTheDocument();
    });
    const deleteButtons = screen.getAllByRole('button', { name: /删\s?除/ });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    await waitFor(() => {
      expect(deletedId).toBe('comment-1');
    });
    cleanup();
  });

  it('TC-FE-CMT-006: 空评论列表应显示空状态', async () => {
    server.use(
      http.get(`${BASE}/collaboration/comments/:docId`, () =>
        HttpResponse.json([])
      )
    );
    renderWithProviders(
      <CommentsTab documentId="doc-empty" documentOwnerId="u-1" />,
      { route: '/documents/doc-empty' }
    );
    await waitFor(() => {
      expect(screen.getByText('暂无评论')).toBeInTheDocument();
    });
  });

  it('TC-FE-CMT-007: 加载失败应显示错误提示', async () => {
    server.use(
      http.get(`${BASE}/collaboration/comments/:docId`, () =>
        new HttpResponse(null, { status: 500 })
      )
    );
    renderWithProviders(
      <CommentsTab documentId="doc-1" documentOwnerId="u-1" />,
      { route: '/documents/doc-1' }
    );
    await waitFor(() => {
      expect(screen.getByText('加载评论失败')).toBeInTheDocument();
    });
  });

  it('TC-FE-CMT-008: 发送失败应显示错误提示', async () => {
    server.use(
      http.post(`${BASE}/collaboration/comments`, () =>
        new HttpResponse(null, { status: 500 })
      )
    );

    renderWithProviders(
      <CommentsTab documentId="doc-1" documentOwnerId="u-1" />,
      { route: '/documents/doc-1' }
    );

    await waitFor(() => {
      expect(screen.getByText('这是一条评论')).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText('添加评论...');
    fireEvent.change(input, { target: { value: '会失败的评论' } });
    fireEvent.click(screen.getByRole('button', { name: /发\s?送/ }));

    await waitFor(() => {
      expect(screen.getByText('发送评论失败')).toBeInTheDocument();
    });
  });
});
