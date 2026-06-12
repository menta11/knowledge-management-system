import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '../test-utils';
import { server } from '../msw-server';
import Recent from '../../src/pages/Recent';

const BASE = '/api/v1';

describe('最近页面 (Recent)', () => {
  it('TC-FE-FAV-005: 应加载并显示最近访问文档', async () => {
    renderWithProviders(<Recent />, { route: '/recent' });
    await waitFor(() => {
      expect(screen.getByText('🕐 最近访问')).toBeInTheDocument();
      expect(screen.getByText('Python 数据处理')).toBeInTheDocument();
      expect(screen.getByText('深度学习笔记')).toBeInTheDocument();
    });
  });

  it('TC-FE-FAV-006: 无记录时显示空状态', async () => {
    server.use(
      http.get(`${BASE}/search/recent`, () =>
        HttpResponse.json([])
      )
    );
    renderWithProviders(<Recent />, { route: '/recent' });
    await waitFor(() => {
      expect(screen.getByText('暂无最近访问的文档')).toBeInTheDocument();
    });
  });
});
