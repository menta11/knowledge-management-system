import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../msw-server';
import { renderWithProviders, renderWithRoutes } from '../test-utils';
import { useAuthStore } from '../../src/store/authStore';
import Login from '../../src/pages/Login';

/**
 * Ant Design 6 自动在 CJK 按钮文字中插入空格，
 * "登录" 渲染为 "登 录"，所以用正则匹配。
 */
const LOGIN_BTN = /登.*录/;

describe('登录页面', () => {
  beforeEach(() => {
    // 重置 authStore 状态
    const store = useAuthStore.getState();
    store.logout();
    localStorage.clear();
  });

  // TC-FE-AUTH-001 登录页面渲染
  it('TC-FE-AUTH-001: 应正确渲染登录页面', () => {
    renderWithProviders(<Login />, { route: '/login' });

    expect(screen.getByText('登录知识管理系统')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('用户名')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('密码')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: LOGIN_BTN })).toBeInTheDocument();
    expect(screen.getByText('立即注册')).toBeInTheDocument();
  });

  // TC-FE-AUTH-002 登录成功
  it('TC-FE-AUTH-002: 登录成功后应跳转到知识库页面', async () => {
    const user = userEvent.setup();
    renderWithRoutes('/login');

    await user.type(screen.getByPlaceholderText('用户名'), 'testuser');
    await user.type(screen.getByPlaceholderText('密码'), 'Test@123456');
    await user.click(screen.getByRole('button', { name: LOGIN_BTN }));

    await waitFor(() => {
      expect(screen.getByTestId('documents-page')).toBeInTheDocument();
    });

    // 验证 store 状态
    const store = useAuthStore.getState();
    expect(store.isAuthenticated).toBe(true);
    expect(store.user?.username).toBe('testuser');

    // 验证 localStorage
    expect(localStorage.getItem('access_token')).toBe('mock-access-token');
  });

  // TC-FE-AUTH-003 登录失败 — 错误提示
  it('TC-FE-AUTH-003: 登录失败应显示错误提示', async () => {
    server.use(
      http.post('/api/v1/auth/login', () =>
        HttpResponse.json({ detail: '用户名或密码错误' }, { status: 401 })
      )
    );

    const user = userEvent.setup();
    renderWithProviders(<Login />, { route: '/login' });

    await user.type(screen.getByPlaceholderText('用户名'), 'wronguser');
    await user.type(screen.getByPlaceholderText('密码'), 'wrong');
    await user.click(screen.getByRole('button', { name: LOGIN_BTN }));

    await waitFor(() => {
      expect(screen.getByText('用户名或密码错误')).toBeInTheDocument();
    });

    // 路由不应改变（仍在登录页）
    const store = useAuthStore.getState();
    expect(store.isAuthenticated).toBe(false);
  });

  // TC-FE-AUTH-004 必填字段为空
  it('TC-FE-AUTH-004: 未填写必填字段时表单应拦截提交', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Login />, { route: '/login' });

    await user.click(screen.getByRole('button', { name: LOGIN_BTN }));

    await waitFor(() => {
      expect(screen.getByText('请输入用户名')).toBeInTheDocument();
      expect(screen.getByText('请输入密码')).toBeInTheDocument();
    });

    // 不应触发 API 请求 — store 状态不变
    const store = useAuthStore.getState();
    expect(store.isAuthenticated).toBe(false);
  });

  // TC-FE-AUTH-005 登录按钮 loading 状态
  it('TC-FE-AUTH-005: 请求中按钮应显示 loading', async () => {
    server.use(
      http.post('/api/v1/auth/login', async () => {
        await new Promise((resolve) => setTimeout(resolve, 500));
        return HttpResponse.json({
          access_token: 'mock-access-token',
          refresh_token: 'mock-refresh-token',
          token_type: 'bearer',
        });
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<Login />, { route: '/login' });

    await user.type(screen.getByPlaceholderText('用户名'), 'testuser');
    await user.type(screen.getByPlaceholderText('密码'), 'Test@123456');
    await user.click(screen.getByRole('button', { name: LOGIN_BTN }));

    // 按钮应进入 loading 状态（Ant Design loading 时 button 会含 .ant-btn-loading）
    const submitButton = screen.getByRole('button', { name: LOGIN_BTN });
    expect(submitButton.className).toContain('ant-btn-loading');
  });

  // TC-FE-AUTH-012 登录页 → 注册页导航
  it('TC-FE-AUTH-012: 点击注册链接应导航到注册页', async () => {
    const user = userEvent.setup();
    renderWithRoutes('/login');

    await user.click(screen.getByText('立即注册'));

    await waitFor(() => {
      expect(screen.getByText('创建账号')).toBeInTheDocument();
    });
  });
});
