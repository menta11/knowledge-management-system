# Playwright E2E 测试指南

## 概述

Playwright E2E 测试覆盖真实浏览器 + 真实后端联调场景，与前端单元测试（Vitest + RTL + MSW，mock API）互补。

当前覆盖范围：登录注册（14 用例）。

## 目录结构

```
frontend/e2e/
├── CLAUDE.md              # 本文件
├── pages/                 # Page Object Model
│   ├── LoginPage.ts       # 登录页定位器 + 操作方法
│   └── RegisterPage.ts    # 注册页定位器 + 操作方法
├── fixtures/
│   └── index.ts           # 自定义 Playwright fixtures
├── helpers/
│   └── db.ts              # pg 直连 kms_test，TRUNCATE 清理
├── auth/                  # 登录注册 E2E 测试
│   ├── 01-登录注册E2E.md   # 测试用例文档
│   ├── login.spec.ts      # 登录测试（6 用例）
│   └── register.spec.ts   # 注册测试（8 用例）
```

## 前置条件

E2E 测试需要**三个服务运行**：

1. **PostgreSQL** — `kms_test` 测试库存在
2. **后端** — 必须设置 `APP_ENV=testing` + `DATABASE_URL` 指向 `kms_test`：
   ```bash
   # PowerShell
   $env:APP_ENV = "testing"
   $env:DATABASE_URL = "postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms_test"
   uvicorn app.main:app --reload --port 8000

   # bash
   APP_ENV=testing \
   DATABASE_URL=postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms_test \
     uvicorn app.main:app --reload --port 8000
   ```

   > ⚠️ 后端启动时会校验 `APP_ENV` 与数据库名匹配。忘记设置 `APP_ENV=testing` 会导致测试失败（E2E fixture 会检测并报错）。
3. **前端** — `cd frontend && npm run dev`

## 运行命令

```bash
cd frontend

npm run test:e2e                            # 全部 E2E 测试
npx playwright test e2e/auth/login.spec.ts  # 单个文件
npx playwright test --headed                 # 看到浏览器
npx playwright test --ui                     # Playwright UI 模式
npx playwright show-report                   # 查看上次报告
```

## 架构模式

### Page Object Model (POM)

每个页面一个 Page Object 类，封装定位器和操作方法。测试文件只调 Page Object 方法，不直接写 `page.locator()`。

**定位器策略**（Ant Design 6 适配）：

| 元素 | 定位方式 | 原因 |
|------|----------|------|
| 输入框 | `getByPlaceholder('用户名')` | Ant Design Input 渲染真实 `<input>` 带 placeholder |
| 密码字段 | `getByPlaceholder('密码', { exact: true })` | 必须精确匹配，否则命中"确认密码" |
| 提交按钮 | `getByRole('button', { name: /登.*录/ })` | CJK 文字被插入空格，正则匹配 |
| 全局提示 | `.ant-message` | Ant Design message 全局容器 |
| 表单校验 | `.ant-form-item-explain-error` | Ant Design 表单校验错误 |
| 导航链接 | `getByRole('link', { name: /立即注册/ })` | 语义化定位 |

### 自定义 Fixture

测试文件从 `../fixtures` import `test` 和 `expect`（不是 `@playwright/test`），自动获得：

- **cleanDb**（`auto: true`）— 每条用例前 TRUNCATE `kms_test` 所有表，保证隔离
- **loginPage / registerPage** — Page Object 注入，用完即弃

```typescript
import { test, expect } from '../fixtures';

test('示例', async ({ loginPage }) => {
  await loginPage.goto();
  // ...
});
```

### DB 清理

- `helpers/db.ts` 用 `pg` 包直连 `postgresql://kms_user:kms_password@localhost:5432/kms_test`
- TRUNCATE 13 张表 CASCADE（与后端 `tests/conftest.py` 同策略）
- 表顺序：comments → document_shares → ai_messages → ... → users

### 前置数据创建

需要已存在用户的测试（如登录成功、错误密码、重复注册），通过 `page.request.post()` 直接调后端 API 创建，不经过 UI：

```typescript
await page.request.post('/api/v1/auth/register', {
  data: { username: 'testuser', email: 'test@example.com', password: 'password123' },
});
```

## 已知踩坑

1. **CJK 按钮空格**：Ant Design 6 自动在 CJK 按钮文字中插入空格（"登录"→"登 录"），必须用正则 `/登.*录/` 匹配
2. **placeholder 子串匹配**：`getByPlaceholder('密码')` 会同时匹配"密码"和"确认密码"，密码字段必须 `{ exact: true }`
3. **loading 瞬态**：Ant Design loading 按钮不设 `disabled` 属性，且请求响应快时 loading 态转瞬即逝。用 `page.route()` 延迟 API 冻住 loading 状态再断言
4. **串行执行**：`workers: 1`，因为所有测试共享 `kms_test` 数据库，并行会导致 DB 清理互相干扰
5. **pg pool 生命周期**：不要在 `test.afterAll` 中 `closePool()`，因为 Playwright 单 worker 跑多个 spec 文件时 afterAll 关闭后下一个 spec 无法重连

## 扩展新模块

添加新模块 E2E 测试的流程：

1. 在 `e2e/pages/` 新建 Page Object（如 `KnowledgeBasePage.ts`）
2. 在 `e2e/fixtures/index.ts` 注入新 Page Object
3. 在 `e2e/{module}/` 新建 spec 文件 + 测试文档
4. 运行验证：`npx playwright test e2e/{module}/`

如果新模块需要登录态，可以在 fixture 中加 `authenticatedPage`：

```typescript
authenticatedPage: async ({ page }, use) => {
  // 通过 API 注册 + 登录，注入 token 到 localStorage
  await page.request.post('/api/v1/auth/register', { data: {...} });
  const res = await page.request.post('/api/v1/auth/login', { data: {...} });
  const { access_token, refresh_token } = await res.json();
  await page.goto('/login');
  await page.evaluate(({ at, rt }) => {
    localStorage.setItem('access_token', at);
    localStorage.setItem('refresh_token', rt);
  }, { at: access_token, rt: refresh_token });
  await use(page);
},
```
