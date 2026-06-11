import { http, HttpResponse } from 'msw';
import { mockUser } from './factories';

const BASE = '/api/v1';

export const handlers = [
  // 登录 — 只返回 token（与实际 API 一致）
  http.post(`${BASE}/auth/login`, () =>
    HttpResponse.json({
      access_token: 'mock-access-token',
      refresh_token: 'mock-refresh-token',
      token_type: 'bearer',
    })
  ),

  // 注册 — 返回 User 对象
  http.post(`${BASE}/auth/register`, () =>
    HttpResponse.json(mockUser({ username: 'newuser', email: 'new@test.com' }), { status: 201 })
  ),

  // 获取当前用户信息
  http.get(`${BASE}/auth/me`, () =>
    HttpResponse.json(mockUser())
  ),

  // 文档列表（防止未拦截请求报错）
  http.get(`${BASE}/documents`, () =>
    HttpResponse.json({ total: 0, items: [], page: 1, page_size: 20 })
  ),

  // 文档导入
  http.post(`${BASE}/documents/import`, () =>
    HttpResponse.json({
      document: {
        id: 'imported-1', owner_id: 'u-1', title: 'test',
        content: '<p>Imported content</p>', content_type: 'markdown',
        summary: null, parent_id: null, is_public: false, version: 1,
        created_at: '2026-06-10T00:00:00Z', updated_at: '2026-06-10T00:00:00Z',
      },
      tags: ['Python', '测试'],
      tag_status: 'generated',
      message: null,
    }, { status: 201 })
  ),
];
