# 接手文档：Playwright E2E 登录注册测试（2026-06-10）

> 上一轮接手文档：前端登录注册测试 + 401 拦截器 bug 修复（`docs/superpowers/handoffs/2026-06-10-frontend-auth-test.md`）。本轮聚焦 Playwright E2E ���动化测试基础设施搭建和登录注册页面 E2E 测试。

---

## 一、本次完成了什么

### 背景

前端单元测试（Vitest + RTL + MSW）和后端单元测试已覆盖登录注册的组件级和 API 级逻辑，但缺少真实浏览器 + 真实后端联调的端到端验证。用户已手动跑通登录注册，需要自动化 E2E 测试。

### 核心成果

1. **Playwright E2E 测试基础设施从零搭建**（POM + 自定义 fixture + pg DB 清理）
2. **登录注册 E2E 测试完成**（14 用例全部 passed）
3. **详细指南文档**（`frontend/e2e/CLAUDE.md`）

---

## 二、变更文件清单

### 新建文件

| 文件 | 说明 |
|------|------|
| `frontend/playwright.config.ts` | Playwright 配置（Chromium, 串行, zh-CN） |
| `frontend/e2e/CLAUDE.md` | E2E 测试详细指南 |
| `frontend/e2e/helpers/db.ts` | pg 直连 kms_test，TRUNCATE 清理 |
| `frontend/e2e/pages/LoginPage.ts` | 登录页 POM |
| `frontend/e2e/pages/RegisterPage.ts` | 注册页 POM |
| `frontend/e2e/fixtures/index.ts` | 自定义 fixture（自动 DB 清理 + POM 注入） |
| `frontend/e2e/auth/login.spec.ts` | 登录 E2E 测试（6 用例） |
| `frontend/e2e/auth/register.spec.ts` | 注册 E2E 测试（8 用例） |
| `frontend/e2e/auth/01-登录注册E2E.md` | E2E 测试用例文档 |
| `docs/superpowers/specs/2026-06-10-playwright-e2e-auth-design.md` | 设计文档 |

### 修���文件

| 文件 | 改动 |
|------|------|
| `frontend/package.json` | 新增 `@playwright/test` + `pg` 依赖 + `test:e2e` script |
| `frontend/.gitignore` | 新增 `test-results/` / `playwright-report/` / `.cache/` |
| `CLAUDE.md` | 目录结构加 e2e/、测试章节加 E2E、运行命令加 test:e2e、时间戳更新 |

---

## 三、测试结果

```
14 passed (25.0s)
```

### login.spec.ts（6 个）

| 用例 | 说明 |
|------|------|
| TC-E2E-AUTH-001 | 页面渲染 — 标题、输入框、按钮、链接 |
| TC-E2E-AUTH-002 | 登录成功 — API 创建用户 → 登录 → 成功提示 → 跳转 /documents → localStorage 有 token |
| TC-E2E-AUTH-003 | 错误密码 — "用户名或密码错误"提示，仍在 /login |
| TC-E2E-AUTH-004 | 必填校验 — 空提交显示"请输入用户名"/"请输入密码" |
| TC-E2E-AUTH-005 | 按钮 loading — route 延迟 API 冻住 loading 态，断言 ant-btn-loading class |
| TC-E2E-AUTH-006 | 跳转注册 — 点击"立即注册" → /register |

### register.spec.ts（8 个）

| 用例 | 说明 |
|------|------|
| TC-E2E-AUTH-007 | 页面渲染 — 标题、四个输入框、按钮、链接 |
| TC-E2E-AUTH-008 | 注册成功 — 自动登录 → 跳转 /documents → localStorage 有 token |
| TC-E2E-AUTH-009 | 重复用户名 — API 预创建用户 → "用户名或邮箱已被注册" |
| TC-E2E-AUTH-010 | 邮箱格式 — "请输入有效的邮箱地址" |
| TC-E2E-AUTH-011 | 密码过短 — "密码至少 6 个字符" |
| TC-E2E-AUTH-012 | 密码不一致 — "两次输入的密码不一致" |
| TC-E2E-AUTH-013 | 必填校验 — 空提交显示 4 个必填提示 |
| TC-E2E-AUTH-014 | 跳转登录 — 点击"立即登录" → /login |

---

## 四、调试中发现并修复的问题

### 1. getByPlaceholder 子串匹配

- **现象**：`getByPlaceholder('密码')` 同时匹配"密码"和"确认密码"两个输入框，strict mode 报错
- **修复**：密码字段改用 `getByPlaceholder('密码', { exact: true })`
- **教训**：Ant Design 注册页有多个 password input，placeholder 子串会冲突

### 2. 多 worker DB 清理冲突

- **现象**：默认 2 worker 并行，login 和 register 测试的 `cleanDb` fixture 互相删数据
- **修复**：`workers: 1`，所有 E2E 测试串行执行
- **教训**：共享数据库的 E2E 测试必须串行

### 3. Ant Design loading 按钮不设 disabled

- **现象**：`toBeDisabled()` 失败，Ant Design 6 的 loading 按钮只加 CSS class `ant-btn-loading`，不设 HTML `disabled` 属性
- **修复**：用 `page.route()` 延迟 API 响应 2 秒冻住 loading 态，断言 `toHaveClass(/ant-btn-loading/)`
- **教训**：UI 组件库的 loading 实现可能不符合原生 HTML 语义，需要看实际 DOM

### 4. pg pool afterAll 关闭后重连失败

- **现象**：`login.spec.ts` 的 `afterAll` 关闭 pg pool 后，`register.spec.ts` 尝试连接时报 `Cannot use a pool after calling end on the pool`
- **修复**：移除 `afterAll` 中的 `closePool()`，让进程退出自然清理
- **教训**：Playwright 单 worker 跑多文件时，`afterAll` 不是真正的"全局"

---

## 五、技术要点

### POM 模式

每个页面一个 Page Object 类（`LoginPage.ts` / `RegisterPage.ts`），封装：
- **定位器**：在构造函数中声明为 readonly 属性
- **操作方法**：`goto()` / `fill*()` / `submit()` / `login()` 等组合方法
- **断言辅助**：`getErrorMessage()` 等

### Fixture 注入

```typescript
// 测试文件从 fixtures 导入，不直接用 @playwright/test
import { test, expect } from '../fixtures';

test('示例', async ({ loginPage }) => { ... });
// 自动获得：cleanDb（auto）、loginPage、registerPage
```

### DB 清理

`helpers/db.ts` 用 `pg` 包同步直连 `kms_test`，TRUNCATE 13 张表 CASCADE。与后端 `tests/conftest.py` 策略完全一致。

---

## 六、环境注意事项

- **后端必须指向 kms_test**：`$env:DATABASE_URL="postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms_test"`
- **前后端都需运行**：前端 5173（Vite 代理 → 后端 8000）
- **E2E 依赖已装**：`@playwright/test` + `pg` + chromium browser
- **不需要额外数据库迁移**：`kms_test` 表结构与 `kms` 相同，alembic 已执行过

---

## 七、后续工作建议

| 优先级 | 任务 | 说明 |
|--------|------|------|
| P1 | 扩展其他模块 E2E | 知识库 → 编辑器 → AI 对话等，参照 `e2e/auth/` 模式 |
| P1 | 补 authenticatedPage fixture | 需登录态的测试（文档 CRUD、AI 对话等）可直接注入 token |
| P1 | 编写其余后端/前端单元测试 | documents/tags/ai 等模块 |
| P2 | E2E 加入 CI | 前后端启动 → 跑 E2E → 报告 |

### 扩展新模块 E2E 的流程

1. 新建 `e2e/pages/XxxPage.ts`（POM）
2. 在 `e2e/fixtures/index.ts` 注入新 POM
3. 新建 `e2e/{module}/xxx.spec.ts` + 测试文档
4. 运行：`npx playwright test e2e/{module}/`

---

## 八、文档同步状态

- `CLAUDE.md`：✅ 已同步（目录结构、测试章节、运行命令、时间戳）
- `frontend/e2e/CLAUDE.md`：✅ E2E 详细指南
- `frontend/e2e/auth/01-登录注册E2E.md`：✅ 测试用例文档
- `docs/superpowers/specs/2026-06-10-playwright-e2e-auth-design.md`：✅ 设计文档
