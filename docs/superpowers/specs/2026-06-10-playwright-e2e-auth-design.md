# Playwright E2E 测试设计：登录注册

> 日期：2026-06-10
> 状态：已批准
> 范围：仅登录注册两个页面的 E2E 自动化测试

---

## 一、背景

前端单元测试（Vitest + RTL + MSW）已完成登录注册的 15 个用例，覆盖了组件渲染、表单交互、API mock 响应等场景。但单元测试无法验证：

- 真实浏览器中的页面行为（导航、URL 跳转）
- 前后端联调的完整链路（Vite 代理 → FastAPI → PostgreSQL）
- Ant Design 在真实 DOM 中的渲染细节

需要 Playwright E2E 测试补齐这一层验证。

---

## 二、技术方案

### 方案选择

**方案 B：Page Object Model + 每测试清理**

- POM 模式封装 LoginPage / RegisterPage（定位器 + 操作方法）
- 每个 `beforeEach` 通过 `pg` 直连 `kms_test` 数据库 TRUNCATE 所有表
- 自定义 Playwright fixture 自动注入 Page Object 和 DB 清理

选择理由：
- 后续扩展其他模块 E2E 测试时 POM 可直接复用
- `authenticatedPage` fixture 是后续所有需登录态测试的刚需
- 每测试清理保证隔离，不会出现"单跑通过、全套失败"的问题

### 与现有测试体系的关系

| 层级 | 工具 | 范围 | 后端 |
|------|------|------|------|
| 单元测试 | Vitest + RTL + MSW | 组件级 | 不需要（MSW mock） |
| E2E 测试 | Playwright + Chromium | 页面级 | 需要真实后端 + 测试库 |

---

## 三、目录结构

```
frontend/
├── e2e/
│   ├── pages/
│   │   ├── LoginPage.ts          # 登录页 Page Object
│   │   └── RegisterPage.ts       # 注册页 Page Object
│   ├── fixtures/
│   │   └── index.ts              # 自定义 Playwright fixtures
│   ├── helpers/
│   │   └── db.ts                 # 测试库清理（pg 直连 kms_test）
│   ├── auth/
│   │   ├── login.spec.ts         # 登录 E2E 测试
│   │   └── register.spec.ts      # 注册 E2E 测试
│   └── global-setup.ts           # Playwright globalSetup
├── playwright.config.ts          # Playwright 配置
```

---

## 四、依赖与配置

### 新增依赖

```bash
cd frontend
npm install -D @playwright/test pg
npx playwright install chromium
```

### package.json 新增 script

```json
"test:e2e": "playwright test"
```

### playwright.config.ts

```typescript
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,           // 登录注册测试间有 DB 状态依赖，串行更安全
  retries: 0,
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'zh-CN',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
  ],
  outputDir: 'test-results',
});
```

不配置 `webServer` — 用户手动启动前后端，更灵活。

---

## 五、数据库清理策略

### 清理方式

用 `pg` 包直连 `kms_test` 数据库，TRUNCATE 所有表 CASCADE。

与后端 `tests/conftest.py` 的 `_ensure_clean_db` 策略一致。

### 连接信息

```
postgresql://kms_user:kms_password@localhost:5432/kms_test
```

（同步 `pg` 包，非 `asyncpg` — Node.js 环境）

### helpers/db.ts

```typescript
import { Pool } from 'pg';

const pool = new Pool({
  connectionString: 'postgresql://kms_user:kms_password@localhost:5432/kms_test',
});

// 需要清理的表（按依赖顺序，CASCADE 会自动处理外键）
const TABLES = [
  'comments', 'document_shares', 'ai_messages', 'ai_conversations',
  'ai_provider_models', 'ai_providers', 'document_tags', 'document_versions',
  'favorites', 'knowledge_edges', 'documents', 'tags', 'users',
];

export async function cleanDatabase(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const table of TABLES) {
      await client.query(`TRUNCATE TABLE "${table}" CASCADE`);
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
```

### global-setup.ts

```typescript
import { cleanDatabase, closePool } from './helpers/db';

export default async function globalSetup() {
  await cleanDatabase();
  await closePool();
}
```

---

## 六、Page Object Model

### LoginPage (`e2e/pages/LoginPage.ts`)

**定位器策略**：使用 `getByPlaceholder()` 匹配 Ant Design Input 的 placeholder 属性，这是最稳定的 Ant Design 表单定位方式。

```typescript
export class LoginPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/login');
    await this.page.getByPlaceholder('用户名').waitFor();
  }

  async fillUsername(text: string) {
    await this.page.getByPlaceholder('用户名').fill(text);
  }

  async fillPassword(text: string) {
    await this.page.getByPlaceholder('密码').fill(text);
  }

  async submit() {
    await this.page.getByRole('button', { name: /登.*录/ }).click();
  }

  async login(username: string, password: string) {
    await this.fillUsername(username);
    await this.fillPassword(password);
    await this.submit();
  }

  async getErrorMessage() {
    const msg = this.page.locator('.ant-message');
    await msg.waitFor({ state: 'visible' });
    return msg.textContent();
  }

  async clickRegisterLink() {
    await this.page.getByRole('link', { name: /立即注册/ }).click();
  }
}
```

### RegisterPage (`e2e/pages/RegisterPage.ts`)

```typescript
export class RegisterPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/register');
    await this.page.getByPlaceholder('用户名').waitFor();
  }

  async fillUsername(text: string) {
    await this.page.getByPlaceholder('用户名').fill(text);
  }

  async fillEmail(text: string) {
    await this.page.getByPlaceholder('邮箱').fill(text);
  }

  async fillPassword(text: string) {
    await this.page.getByPlaceholder('密码').fill(text);
  }

  async fillConfirm(text: string) {
    await this.page.getByPlaceholder('确认密码').fill(text);
  }

  async submit() {
    await this.page.getByRole('button', { name: /注.*册/ }).click();
  }

  async register(data: { username: string; email: string; password: string }) {
    await this.fillUsername(data.username);
    await this.fillEmail(data.email);
    await this.fillPassword(data.password);
    await this.fillConfirm(data.password);
    await this.submit();
  }

  async getErrorMessage() {
    const msg = this.page.locator('.ant-message');
    await msg.waitFor({ state: 'visible' });
    return msg.textContent();
  }

  async clickLoginLink() {
    await this.page.getByRole('link', { name: /立即登录/ }).click();
  }
}
```

---

## 七、自定义 Fixture

```typescript
// e2e/fixtures/index.ts
import { test as base, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { cleanDatabase, closePool } from '../helpers/db';

type MyFixtures = {
  loginPage: LoginPage;
  registerPage: RegisterPage;
};

export const test = base.extend<MyFixtures>({
  cleanDb: [async ({}, use) => {
    await cleanDatabase();
    await use();
  }, { auto: true }],

  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  registerPage: async ({ page }, use) => {
    await use(new RegisterPage(page));
  },
});

export { expect };

test.afterAll(async () => {
  await closePool();
});
```

测试文件从 `../fixtures` import `test` 和 `expect`，自动获得 DB 清理 + Page Object 注入。

---

## 八、测试用例

### login.spec.ts（6 个用例）

| 编号 | 标题 | 步骤 | 预期结果 |
|------|------|------|----------|
| TC-E2E-AUTH-001 | 登录页面渲染 | 访问 `/login` | 标题"登录知识管理系统"可见；用户名、密码输入框可见；登录按钮可见 |
| TC-E2E-AUTH-002 | 登录成功跳转 | 前置：通过 API 注册用户；填写正确用户名密码；点击登录 | 出现"登录成功"提示；URL 变为 `/documents`；localStorage 中有 `access_token` |
| TC-E2E-AUTH-003 | 错误密码提示 | 前置：通过 API 注册用户；填写正确用户名 + 错误密码；点击登录 | 出现"用户名或密码错误"错误提示；仍在 `/login` 页面 |
| TC-E2E-AUTH-004 | 必填字段校验 | 不填任何字段；点击登录 | 出现"请输入用户名"和"请输入密码"校验提示 |
| TC-E2E-AUTH-005 | 按钮 loading 状态 | 填写用户名密码；点击登录 | 按钮出现 loading 状态 |
| TC-E2E-AUTH-006 | 跳转注册页 | 点击"立即注册"链接 | URL 变为 `/register` |

### register.spec.ts（8 个用例）

| 编号 | 标题 | 步骤 | 预期结果 |
|------|------|------|----------|
| TC-E2E-AUTH-007 | 注册页面渲染 | 访问 `/register` | 标题"创建账号"可见；四个输入框可见；注册按钮可见 |
| TC-E2E-AUTH-008 | 注册成功自动登录 | 填写合法数据；点击注册 | 出现"注册成功"提示；URL 变为 `/documents`；localStorage 有 `access_token` |
| TC-E2E-AUTH-009 | 重复用户名 | 前置：通过 API 注册用户；填写相同用户名；点击注册 | 出现"用户名或邮箱已被注册"错误提示 |
| TC-E2E-AUTH-010 | 邮箱格式校验 | 填写非法邮箱格式；触发校验 | 出现"请输入有效的邮箱地址"校验提示 |
| TC-E2E-AUTH-011 | 密码过短校验 | 填写 5 位密码；触发校验 | 出现"密码至少 6 个字符"校验提示 |
| TC-E2E-AUTH-012 | 密码不一致校验 | 密码和确认密码不同；触发校验 | 出现"两次输入的密码不一致"校验提示 |
| TC-E2E-AUTH-013 | 必填字段校验 | 不填任何字段；点击注册 | 出现多个必填校验提示 |
| TC-E2E-AUTH-014 | 跳转登录页 | 点击"立即登录"链接 | URL 变为 `/login` |

---

## 九、前置条件与运行方式

### 前置条件

1. **PostgreSQL** 运行中，`kms_test` 数据库存在
2. **后端** 启动时 `DATABASE_URL` 指向 `kms_test`
3. **前端** 启动中（`npm run dev`）
4. **E2E 依赖已安装**

### 运行命令

```bash
cd frontend

# 运行全部 E2E 测试
npm run test:e2e

# 运行单个模块
npx playwright test e2e/auth/login.spec.ts

# headed 模式（看到浏览器）
npx playwright test --headed

# Playwright UI 模式
npx playwright test --ui
```

---

## 十、注意事项

1. **Ant Design 6 CJK 空格**：按钮文字"登录"渲染为"登 录"，定位器用正则 `/登.*录/` 匹配
2. **Ant Design message 组件**：全局 toast 渲染在 `.ant-message` 容器中
3. **串行执行**：`fullyParallel: false`，测试共享 `kms_test` 数据库
4. **注册后自动登录**：前端 store 的 `register()` 会自动调用 `login()` + `getMe()`
5. **后端 CORS**：Vite 代理绕过 CORS，E2E 走代理不受影响
