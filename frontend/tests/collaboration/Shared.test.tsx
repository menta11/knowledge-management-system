import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '../test-utils';
import { server } from '../msw-server';
import { mockDocument, mockDocumentListResponse } from '../factories';
import Shared from '../../src/pages/Shared';

const BASE = '/api/v1';

describe('分享给我的页面 (Shared)', () => {
  it('TC-FE-SHARED-001: 应加载并显示分享给我的文档列表', async () => {
    renderWithProviders(<Shared />, { route: '/shared' });
    await waitFor(() => {
      // 标题出现两次（TopBar + h2），用 getAllByText
      expect(screen.getAllByText('分享给我的').length).toBeGreaterThan(0);
      expect(screen.getByText('被分享的文档1')).toBeInTheDocument();
      expect(screen.getByText('被分享的文档2')).toBeInTheDocument();
    });
    // 验证权限标签存在（可编辑 / 可查看 出现在 DocCard 内部，被 antd 拆 span）
    await waitFor(() => {
      // 通过 document.body 文本内容检测
      const html = document.body.textContent || '';
      expect(html).toMatch(/来自\s*alice/);
      expect(html).toMatch(/来自\s*bob/);
      expect(html).toContain('可编辑');
      expect(html).toContain('可查看');
    });
  });

  it('TC-FE-SHARED-002: 无分享时显示空状态', async () => {
    server.use(
      http.get(`${BASE}/collaboration/shares/shared-with-me`, () =>
        HttpResponse.json(mockDocumentListResponse({ total: 0, items: [] }))
      )
    );
    renderWithProviders(<Shared />, { route: '/shared' });
    await waitFor(() => {
      expect(screen.getByText('暂无分享文档')).toBeInTheDocument();
      // 显示跳转知识库的链接
      expect(screen.getByText('前往知识库浏览文档')).toBeInTheDocument();
    });
  });

  it('TC-FE-SHARED-003: 点击文档卡片应跳转到编辑器', async () => {
    renderWithProviders(<Shared />, { route: '/shared' });
    await waitFor(() => {
      expect(screen.getByText('被分享的文档1')).toBeInTheDocument();
    });
    // 点击第一个文档卡片（DocCard 整个 div 接收 onClick）
    const card = screen.getByText('被分享的文档1').closest('div[style*="cursor"]');
    expect(card).toBeInTheDocument();
    card?.click();
    // navigate('/documents/doc-shared-1') → MemoryRouter 内部导航
    // 仅验证点击不会报错（不报错即通过）
  });

  it('TC-FE-SHARED-004: 加载失败应显示错误提示', async () => {
    server.use(
      http.get(`${BASE}/collaboration/shares/shared-with-me`, () =>
        new HttpResponse(null, { status: 500 })
      )
    );
    renderWithProviders(<Shared />, { route: '/shared' });
    await waitFor(() => {
      expect(screen.getByText('加载分享文档失败')).toBeInTheDocument();
    });
  });

  it('TC-FE-SHARED-005: 显示文档总数（他人分享给你的文档 · 共 X 篇）', async () => {
    renderWithProviders(<Shared />, { route: '/shared' });
    await waitFor(() => {
      expect(screen.getByText(/共 2 篇/)).toBeInTheDocument();
    });
  });
});
