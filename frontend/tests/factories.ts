import type { User } from '../src/types';

/**
 * 创建模拟用户数据
 */
export function mockUser(overrides?: Partial<User>): User {
  return {
    id: 'u-1',
    username: 'testuser',
    email: 'test@test.com',
    avatar_url: null,
    is_active: true,
    preferences: {},
    created_at: '2026-06-10T00:00:00Z',
    ...overrides,
  };
}

/**
 * 创建模拟 Token 响应
 */
export function mockTokenResponse(overrides?: {
  access_token?: string;
  refresh_token?: string;
  token_type?: string;
}) {
  return {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    token_type: 'bearer' as const,
    ...overrides,
  };
}

/**
 * 创建模拟登录请求
 */
export function mockLoginRequest(overrides?: { username?: string; password?: string }) {
  return {
    username: 'testuser',
    password: 'Test@123456',
    ...overrides,
  };
}

/**
 * 创建模拟注册请求
 */
export function mockRegisterRequest(overrides?: {
  username?: string;
  email?: string;
  password?: string;
}) {
  return {
    username: 'newuser',
    email: 'new@test.com',
    password: 'Test@123456',
    ...overrides,
  };
}
