/** 搜索模块前端测试 — 4 个 API 集成用例

测试文档：frontend/tests/search/08-搜索.md

由于前端无专用搜索页面，本测试验证 MSW handler 级别的搜索 API 行为。
语义搜索 + 自动补全端点的 handler 行为验证。
*/

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { searchApi } from '../../src/api/search';
import { server } from '../msw-server';
import { http, HttpResponse } from 'msw';
import { mockDocument } from '../factories';


function setupAuth() {
  localStorage.setItem('access_token', 'mock-access-token');
}


describe('搜索 API 集成', () => {
  beforeEach(() => {
    setupAuth();
  });

  afterEach(() => {
    localStorage.removeItem('access_token');
  });

  // ────────────────────────────────────────────────
  // TC-FE-SEARCH-001
  // ────────────────────────────────────────────────

  it('TC-FE-SEARCH-001: 语义搜索 — 返回结果 — P1', async () => {
    const mockDocs = [
      mockDocument({ id: 'doc-a', title: '机器学习入门' }),
      mockDocument({ id: 'doc-b', title: '深度学习笔记' }),
    ];
    server.use(
      http.post('/api/v1/search/semantic', () =>
        HttpResponse.json(mockDocs)
      )
    );

    const result = await searchApi.semantic({ query: '机器学习' });

    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(2);
    expect(result[0].id).toBeDefined();
    expect(result[0].title).toBeDefined();
  });

  // ────────────────────────────────────────────────
  // TC-FE-SEARCH-002
  // ────────────────────────────────────────────────

  it('TC-FE-SEARCH-002: 语义搜索 — 空结果 — P2', async () => {
    server.use(
      http.post('/api/v1/search/semantic', () =>
        HttpResponse.json([])
      )
    );

    const result = await searchApi.semantic({ query: '不存在的关键词' });

    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(0);
  });

  // ────────────────────────────────────────────────
  // TC-FE-SEARCH-003
  // ────────────────────────────────────────────────

  it('TC-FE-SEARCH-003: 自动补全 — 返回标题列表 — P1', async () => {
    server.use(
      http.get('/api/v1/search/suggestions', ({ request }) => {
        const url = new URL(request.url);
        const q = (url.searchParams.get('q') || '').toLowerCase();
        const titles = ['machine learning intro', 'machine learning advanced']
          .filter(t => t.toLowerCase().includes(q));
        return HttpResponse.json(titles);
      })
    );

    const result = await searchApi.suggestions('mac');

    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(2);
    // 返回纯字符串数组（list[str]）
    result.forEach(item => {
      expect(typeof item).toBe('string');
    });
  });

  // ────────────────────────────────────────────────
  // TC-FE-SEARCH-004
  // ────────────────────────────────────────────────

  it('TC-FE-SEARCH-004: 自动补全 — 空结果 — P2', async () => {
    server.use(
      http.get('/api/v1/search/suggestions', () =>
        HttpResponse.json([])
      )
    );

    const result = await searchApi.suggestions('zzz');

    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(0);
  });
});
