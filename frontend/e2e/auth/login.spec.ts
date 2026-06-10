import { test, expect } from '../fixtures';

test.describe('登录页面', () => {
  // TC-E2E-AUTH-001：登录页面渲染
  test('页面渲染 — 标题、输入框、按钮、链接', async ({ loginPage }) => {
    await loginPage.goto();

    await expect(loginPage.page.getByText('登录知识管理系统')).toBeVisible();
    await expect(loginPage.usernameInput).toBeVisible();
    await expect(loginPage.passwordInput).toBeVisible();
    await expect(loginPage.submitButton).toBeVisible();
    await expect(loginPage.registerLink).toBeVisible();
  });

  // TC-E2E-AUTH-002：登录成功跳转
  test('登录成功 — 跳转到知识库页面', async ({ loginPage }) => {
    // 前置：通过 API 直接注册用户（绕过 UI）
    await loginPage.page.request.post('/api/v1/auth/register', {
      data: { username: 'testuser', email: 'test@example.com', password: 'password123' },
    });

    await loginPage.goto();
    await loginPage.login('testuser', 'password123');

    // 验证成功提示
    const msg = await loginPage.getErrorMessage(); // 复用 message 定位器
    expect(msg).toContain('登录成功');

    // 验证跳转到 /documents
    await expect(loginPage.page).toHaveURL(/\/documents/);

    // 验证 localStorage 有 token
    const token = await loginPage.page.evaluate(() => localStorage.getItem('access_token'));
    expect(token).toBeTruthy();
  });

  // TC-E2E-AUTH-003：错误密码提示
  test('错误密码 — 显示错误提示', async ({ loginPage }) => {
    // 前置：通过 API 注册用户
    await loginPage.page.request.post('/api/v1/auth/register', {
      data: { username: 'testuser', email: 'test@example.com', password: 'password123' },
    });

    await loginPage.goto();
    await loginPage.login('testuser', 'wrongpass');

    // 验证错误提示
    const msg = await loginPage.getErrorMessage();
    expect(msg).toContain('用户名或密码错误');

    // 验证仍在 /login
    await expect(loginPage.page).toHaveURL(/\/login/);
  });

  // TC-E2E-AUTH-004：必填字段校验
  test('必填字段 — 空提交显示校验提示', async ({ loginPage }) => {
    await loginPage.goto();
    await loginPage.submit();

    // 等待校验提示出现
    const errors = loginPage.page.locator('.ant-form-item-explain-error');
    await expect(errors).toHaveCount(2);

    const texts = await errors.allTextContents();
    expect(texts).toContain('请输入用户名');
    expect(texts).toContain('请输入密码');
  });

  // TC-E2E-AUTH-005：按钮 loading 状态
  test('按钮 loading — 提交时显示 loading 样式', async ({ loginPage }) => {
    // 拦截登录 API，延迟响应以冻住 loading 状态
    await loginPage.page.route('**/api/v1/auth/login', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    });

    await loginPage.goto();
    await loginPage.fillUsername('someone');
    await loginPage.fillPassword('something');
    await loginPage.submit();

    // 按钮出现 ant-btn-loading class
    await expect(loginPage.submitButton).toHaveClass(/ant-btn-loading/);
  });

  // TC-E2E-AUTH-006：跳转注册页
  test('跳转注册页 — 点击立即注册', async ({ loginPage }) => {
    await loginPage.goto();
    await loginPage.clickRegisterLink();

    await expect(loginPage.page).toHaveURL(/\/register/);
  });
});
