import { test as base, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { cleanDatabase } from '../helpers/db';

type MyFixtures = {
  loginPage: LoginPage;
  registerPage: RegisterPage;
};

async function verifyBackendEnv(page: any): Promise<void> {
  try {
    const res = await page.request.get('/health');
    const body = await res.json();
    if (body.environment !== 'testing' || body.database !== 'kms_test') {
      throw new Error(
        `E2E tests require backend running with APP_ENV=testing and DATABASE_URL pointing to kms_test.\n` +
        `Current: environment=${body.environment}, database=${body.database}\n` +
        `Please restart the backend:\n` +
        `  $env:APP_ENV = "testing"\n` +
        `  $env:DATABASE_URL = "postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms_test"\n` +
        `  uvicorn app.main:app --reload --port 8000`
      );
    }
  } catch (e: any) {
    if (e.message?.includes('E2E tests require')) throw e;
    throw new Error(
      `Cannot reach backend health check. Make sure the backend is running at http://localhost:8000.\n` +
      `Original error: ${e.message}`
    );
  }
}

export const test = base.extend<MyFixtures>({
  // 每条用例前验证后端环境 + 清理测试库
  cleanDb: [async ({ page }, use) => {
    await verifyBackendEnv(page);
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
