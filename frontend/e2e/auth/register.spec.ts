import { test, expect } from '../fixtures';

test.describe('注册页面', () => {
  // TC-E2E-AUTH-007：注册页面渲染
  test('页面渲染 — 标题、输入框、按钮、链接', async ({ registerPage }) => {
    await registerPage.goto();

    await expect(registerPage.page.getByText('创建账号')).toBeVisible();
    await expect(registerPage.usernameInput).toBeVisible();
    await expect(registerPage.emailInput).toBeVisible();
    await expect(registerPage.passwordInput).toBeVisible();
    await expect(registerPage.confirmInput).toBeVisible();
    await expect(registerPage.submitButton).toBeVisible();
    await expect(registerPage.loginLink).toBeVisible();
  });

  // TC-E2E-AUTH-008：注���成功自动登录
  test('注册成功 — 自动登录并跳转知识库', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.register({
      username: 'newuser',
      email: 'newuser@example.com',
      password: 'password123',
    });

    // 验证成功提示
    const msg = await registerPage.getErrorMessage(); // 复用 message 定位器
    expect(msg).toContain('注册成功');

    // 验证跳转到 /documents（store 自动调 login + getMe）
    await expect(registerPage.page).toHaveURL(/\/documents/);

    // 验证 localStorage 有 token
    const token = await registerPage.page.evaluate(() => localStorage.getItem('access_token'));
    expect(token).toBeTruthy();
  });

  // TC-E2E-AUTH-009：重复用户名
  test('重复用户名 — 显示错误提示', async ({ registerPage }) => {
    // 前置：通过 API 注册一个用户
    await registerPage.page.request.post('/api/v1/auth/register', {
      data: { username: 'existing_user', email: 'existing@example.com', password: 'password123' },
    });

    await registerPage.goto();
    await registerPage.register({
      username: 'existing_user',
      email: 'another@example.com',
      password: 'password123',
    });

    const msg = await registerPage.getErrorMessage();
    expect(msg).toContain('用户名或邮箱已被注册');
  });

  // TC-E2E-AUTH-010：邮箱格式校验
  test('邮箱格式 — 非法邮箱显示校验提示', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.fillEmail('abc');
    // 触发校验：填写其他字段让 focus 离开 email
    await registerPage.fillUsername('testuser');

    const errors = registerPage.page.locator('.ant-form-item-explain-error');
    await expect(errors).toContainText('请输入有效的邮箱地址');
  });

  // TC-E2E-AUTH-011：密码过短校验
  test('密码过短 — 少于 6 位显示校验提示', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.fillPassword('12345');
    // 触发校验
    await registerPage.fillUsername('testuser');

    const errors = registerPage.page.locator('.ant-form-item-explain-error');
    await expect(errors).toContainText('密码至少 6 个字符');
  });

  // TC-E2E-AUTH-012：密码不一致校验
  test('密码不一致 — 两次密码不同显示校验提示', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.fillPassword('password123');
    await registerPage.fillConfirm('different456');
    // 触发校验
    await registerPage.fillUsername('testuser');

    const errors = registerPage.page.locator('.ant-form-item-explain-error');
    await expect(errors).toContainText('两次输入的密码不一致');
  });

  // TC-E2E-AUTH-013：必填字段校验
  test('必填字段 — 空提交显示校验提示', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.submit();

    // 四个必填字段
    const errors = registerPage.page.locator('.ant-form-item-explain-error');
    await expect(errors).toHaveCount(4);

    const texts = await errors.allTextContents();
    expect(texts).toContain('请输入用户名');
    expect(texts).toContain('请输入邮箱');
    expect(texts).toContain('请输入密码');
    expect(texts).toContain('请确认密码');
  });

  // TC-E2E-AUTH-014：跳转登录页
  test('跳转登录页 — 点击立即登录', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.clickLoginLink();

    await expect(registerPage.page).toHaveURL(/\/login/);
  });
});
