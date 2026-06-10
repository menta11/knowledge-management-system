import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../msw-server';
import { renderWithProviders, renderWithRoutes } from '../test-utils';
import { useAuthStore } from '../../src/store/authStore';
import Register from '../../src/pages/Register';

/**
 * Ant Design 6 自动在 CJK 按钮文字中插入空格，
 * "注册" 渲染为 "注 册"，所以用正则匹配。
 */
const REGISTER_BTN = /注.*册/;

describe('注册页面', () => {
  beforeEach(() => {
    const store = useAuthStore.getState();
    store.logout();
    localStorage.clear();
  });

  // TC-FE-AUTH-007 注册页面渲染
  it('TC-FE-AUTH-007: 应正确���染注册页面', () => {
    renderWithProviders(<Register />, { route: '/register' });

    expect(screen.getByText('创建账号')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('用户名')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('邮箱')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('密码')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('确认密码')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: REGISTER_BTN })).toBeInTheDocument();
    expect(screen.getByText('立即登录')).toBeInTheDocument();
  });

  // TC-FE-AUTH-008 注册成功（自动登录）
  it('TC-FE-AUTH-008: 注册成功后应自动登录并跳转到知识库', async () => {
    const user = userEvent.setup();
    renderWithRoutes('/register');

    await user.type(screen.getByPlaceholderText('用户名'), 'newuser');
    await user.type(screen.getByPlaceholderText('邮箱'), 'new@test.com');
    await user.type(screen.getByPlaceholderText('密码'), 'Test@123456');
    await user.type(screen.getByPlaceholderText('确认密码'), 'Test@123456');
    await user.click(screen.getByRole('button', { name: REGISTER_BTN }));

    await waitFor(() => {
      expect(screen.getByTestId('documents-page')).toBeInTheDocument();
    });

    // 验证 store 状态
    const store = useAuthStore.getState();
    expect(store.isAuthenticated).toBe(true);
  });

  // TC-FE-AUTH-009 注册 — 用户名已存在
  it('TC-FE-AUTH-009: 注册重复用户名应显示错误提示', async () => {
    server.use(
      http.post('/api/v1/auth/register', () =>
        HttpResponse.json({ detail: '用户名或邮箱已被注册' }, { status: 400 })
      )
    );

    const user = userEvent.setup();
    renderWithProviders(<Register />, { route: '/register' });

    await user.type(screen.getByPlaceholderText('用户名'), 'existinguser');
    await user.type(screen.getByPlaceholderText('邮箱'), 'existing@test.com');
    await user.type(screen.getByPlaceholderText('密码'), 'Test@123456');
    await user.type(screen.getByPlaceholderText('确认密码'), 'Test@123456');
    await user.click(screen.getByRole('button', { name: REGISTER_BTN }));

    await waitFor(() => {
      expect(screen.getByText('用户名或邮箱已被注册')).toBeInTheDocument();
    });

    // store 不应变为已认证
    const store = useAuthStore.getState();
    expect(store.isAuthenticated).toBe(false);
  });

  // TC-FE-AUTH-010 注册 — 前端表单校验
  it('TC-FE-AUTH-010a: 邮箱格式错误应显示提示', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Register />, { route: '/register' });

    // 输入无效邮箱并触发校验
    const emailInput = screen.getByPlaceholderText('邮箱');
    await user.type(emailInput, 'not-email');
    await user.tab(); // 触发 blur 校验

    await waitFor(() => {
      expect(screen.getByText('请输入有效的邮箱地址')).toBeInTheDocument();
    });
  });

  it('TC-FE-AUTH-010b: 密码过短应显示提示', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Register />, { route: '/register' });

    const passwordInput = screen.getByPlaceholderText('密码');
    await user.type(passwordInput, '12345');
    await user.tab();

    await waitFor(() => {
      expect(screen.getByText('密码至少 6 个字符')).toBeInTheDocument();
    });
  });

  it('TC-FE-AUTH-010c: 确认密码不一致应显示提示', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Register />, { route: '/register' });

    await user.type(screen.getByPlaceholderText('密码'), 'Test@123456');
    await user.type(screen.getByPlaceholderText('确认密码'), 'DifferentPass');
    await user.tab();

    await waitFor(() => {
      expect(screen.getByText('两次输入的密码不一致')).toBeInTheDocument();
    });
  });

  it('TC-FE-AUTH-010d: 必填字段为空时表单应拦截提交', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Register />, { route: '/register' });

    await user.click(screen.getByRole('button', { name: REGISTER_BTN }));

    await waitFor(() => {
      expect(screen.getByText('请输入用户名')).toBeInTheDocument();
      expect(screen.getByText('请输入邮箱')).toBeInTheDocument();
      expect(screen.getByText('请输入密码')).toBeInTheDocument();
      expect(screen.getByText('请确认密码')).toBeInTheDocument();
    });
  });

  // TC-FE-AUTH-011 注册 — 用户名过短
  it('TC-FE-AUTH-011: 用户名少于 3 个字符应显示提示', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Register />, { route: '/register' });

    const usernameInput = screen.getByPlaceholderText('用户名');
    await user.type(usernameInput, 'ab');
    await user.tab();

    await waitFor(() => {
      expect(screen.getByText('用户名至少 3 个字符')).toBeInTheDocument();
    });
  });

  // TC-FE-AUTH-012b 注册页 → 登录页导航
  it('TC-FE-AUTH-012b: 点击登录链接应导航到登录页', async () => {
    const user = userEvent.setup();
    renderWithRoutes('/register');

    await user.click(screen.getByText('立即登录'));

    await waitFor(() => {
      expect(screen.getByText('登录知识管理系统')).toBeInTheDocument();
    });
  });
});
