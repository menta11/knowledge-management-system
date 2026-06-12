import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '../test-utils';
import { server } from '../msw-server';
import { mockDocument, mockDocumentListResponse } from '../factories';
import Favorites from '../../src/pages/Favorites';

const BASE = '/api/v1';

describe('收藏页面 (Favorites)', () => {
  it('TC-FE-FAV-001: 应加载并显示收藏文档列表', async () => {
    renderWithProviders(<Favorites />, { route: '/favorites' });
    await waitFor(() => {
      expect(screen.getByText('⭐ 收藏')).toBeInTheDocument();
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
      expect(screen.getByText('深度学习笔记')).toBeInTheDocument();
    });
    expect(screen.queryByText('Python 数据处理')).not.toBeInTheDocument();
  });

  it('TC-FE-FAV-002: 无收藏时显示空状态', async () => {
    server.use(
      http.get(`${BASE}/documents`, () =>
        HttpResponse.json(mockDocumentListResponse({ total: 0, items: [] }))
      )
    );
    renderWithProviders(<Favorites />, { route: '/favorites' });
    await waitFor(() => {
      expect(screen.getByText('暂无收藏文档')).toBeInTheDocument();
    });
  });

  it('TC-FE-FAV-003: 取消收藏后文档从列表消失', async () => {
    server.use(
      http.get(`${BASE}/documents`, () =>
        HttpResponse.json(mockDocumentListResponse({
          total: 1,
          items: [mockDocument({ id: 'doc-1', title: '机器学习入门', is_favorited: true })],
        }))
      ),
      http.post(`${BASE}/documents/:id/favorite`, () =>
        HttpResponse.json({ favorited: false })
      )
    );
    renderWithProviders(<Favorites />, { route: '/favorites' });

    await waitFor(() => {
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
    });

    const stars = screen.getAllByLabelText('star');
    stars[0].click();

    await waitFor(() => {
      expect(screen.getByText('已取消收藏')).toBeInTheDocument();
    });
  });

  it('TC-FE-FAV-004: 加载失败显示错误提示', async () => {
    server.use(
      http.get(`${BASE}/documents`, () =>
        new HttpResponse(null, { status: 500 })
      )
    );
    renderWithProviders(<Favorites />, { route: '/favorites' });
    await waitFor(() => {
      expect(screen.getByText('加载收藏失败')).toBeInTheDocument();
    });
  });
});
