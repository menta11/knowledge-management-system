import { screen, waitFor, fireEvent } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '../test-utils';
import { server } from '../msw-server';
import { mockDocumentShare } from '../factories';
import ShareTab from '../../src/components/editor/ShareTab';

const BASE = '/api/v1';

describe('分享 Tab (ShareTab)', () => {
  it('TC-FE-SHARE-001: 应加载并显示当前文档的分享列表', async () => {
    renderWithProviders(
      <ShareTab documentId="doc-1" canManage={true} />,
      { route: '/documents/doc-1' }
    );
    await waitFor(() => {
      expect(screen.getByText('已分享 (2)')).toBeInTheDocument();
      expect(screen.getByText('target_user')).toBeInTheDocument();
      // 权限标签
      expect(screen.getByText('可查看')).toBeInTheDocument();
    });
  });

  it('TC-FE-SHARE-002: 打开分享 Modal 后搜索用户并选择', async () => {
    let searchedQ: string | null = null;
    server.use(
      http.get(`${BASE}/auth/users/search`, ({ request }) => {
        const url = new URL(request.url);
        searchedQ = url.searchParams.get('q');
        return HttpResponse.json([
          { id: 'u-target', username: 'target_searched', avatar_url: null },
        ]);
      })
    );

    renderWithProviders(
      <ShareTab documentId="doc-1" canManage={true} />,
      { route: '/documents/doc-1' }
    );

    await waitFor(() => {
      expect(screen.getByText('分享给用户')).toBeInTheDocument();
    });

    // 打开分享 Modal
    fireEvent.click(screen.getByText('分享给用户'));

    // Modal 出现
    await waitFor(() => {
      expect(screen.getByText('分享文档')).toBeInTheDocument();
    });

    // 在用户搜索 Select 中输入（用 combobox role 查找 antd Select 内的 search input）
    await waitFor(() => {
      expect(screen.getByRole('combobox')).toBeInTheDocument();
    });
    const searchInput = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'target' } });

    await waitFor(() => {
      expect(searchedQ).toBe('target');
    });

    // 选中用户（出现在下拉中）
    await waitFor(() => {
      expect(screen.getByText('target_searched')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('target_searched'));

    // 确认分享按钮变为可用
    await waitFor(() => {
      const confirmBtn = screen.getByRole('button', { name: /确认分享/ });
      expect(confirmBtn).not.toBeDisabled();
    });
  });

  it('TC-FE-SHARE-003: 提交分享应调用 POST /collaboration/shares', async () => {
    let postedBody: any = null;
    server.use(
      http.post(`${BASE}/collaboration/shares`, async ({ request }) => {
        postedBody = await request.json();
        return HttpResponse.json(
          mockDocumentShare({
            id: 'share-new',
            document_id: postedBody.document_id,
            shared_with: postedBody.shared_with,
            permission: postedBody.permission,
          }),
          { status: 201 }
        );
      })
    );

    renderWithProviders(
      <ShareTab documentId="doc-1" canManage={true} />,
      { route: '/documents/doc-1' }
    );

    await waitFor(() => {
      expect(screen.getByText('分享给用户')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('分享给用户'));

    // 选择用户
    await waitFor(() => {
      expect(screen.getByRole('combobox')).toBeInTheDocument();
    });
    const searchInput = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'alice' } });
    await waitFor(() => {
      expect(screen.getByText('alice')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('alice'));

    // 提交
    fireEvent.click(screen.getByRole('button', { name: /确认分享/ }));

    await waitFor(() => {
      expect(postedBody).toMatchObject({
        document_id: 'doc-1',
        shared_with: 'u-search-1',
        permission: 'view', // 默认权限
      });
    });
  });

  it('TC-FE-SHARE-004: 撤销分享应调用 DELETE API', async () => {
    let deletedId: string | null = null;
    server.use(
      http.delete(`${BASE}/collaboration/shares/:id`, ({ params }) => {
        deletedId = params.id as string;
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderWithProviders(
      <ShareTab documentId="doc-1" canManage={true} />,
      { route: '/documents/doc-1' }
    );

    await waitFor(() => {
      expect(screen.getByText('已分享 (2)')).toBeInTheDocument();
    });

    // 找到第一个撤销按钮（danger type + icon）
    const revokeButtons = screen.getAllByRole('button').filter(
      (b) => b.className.includes('ant-btn-dangerous') || b.querySelector('.anticon-delete') !== null
    );
    expect(revokeButtons.length).toBeGreaterThan(0);
    fireEvent.click(revokeButtons[0]);

    // Popconfirm
    await waitFor(() => {
      expect(screen.getByText('确定撤销此分享？')).toBeInTheDocument();
    });
    // antd 按钮字符间可能有空格，用正则匹配
    fireEvent.click(screen.getByRole('button', { name: /撤\s?销/ }));

    await waitFor(() => {
      expect(deletedId).toBe('share-1');
    });
  });

  it('TC-FE-SHARE-005: 无管理权限时不调 API，显示提示', async () => {
    let apiCalled = false;
    server.use(
      http.get(`${BASE}/collaboration/shares/document/:docId`, () => {
        apiCalled = true;
        return HttpResponse.json([]);
      })
    );

    renderWithProviders(
      <ShareTab documentId="doc-1" canManage={false} />,
      { route: '/documents/doc-1' }
    );

    await waitFor(() => {
      expect(screen.getByText('你无权管理此文档的分享权限')).toBeInTheDocument();
    });
    // 不应发 API 请求
    expect(apiCalled).toBe(false);
  });

  it('TC-FE-SHARE-006: 加载分享列表失败应显示错误提示', async () => {
    server.use(
      http.get(`${BASE}/collaboration/shares/document/:docId`, () =>
        new HttpResponse(null, { status: 500 })
      )
    );

    renderWithProviders(
      <ShareTab documentId="doc-1" canManage={true} />,
      { route: '/documents/doc-1' }
    );

    await waitFor(() => {
      expect(screen.getByText('加载分享列表失败')).toBeInTheDocument();
    });
  });

  it('TC-FE-SHARE-007: 无分享时显示「尚未分享给任何人」', async () => {
    server.use(
      http.get(`${BASE}/collaboration/shares/document/:docId`, () =>
        HttpResponse.json([])
      )
    );

    renderWithProviders(
      <ShareTab documentId="doc-empty" canManage={true} />,
      { route: '/documents/doc-empty' }
    );

    await waitFor(() => {
      expect(screen.getByText('尚未分享给任何人')).toBeInTheDocument();
    });
  });
});
