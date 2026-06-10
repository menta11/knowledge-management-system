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
];
