import { type Page, type Locator } from '@playwright/test';

export class LoginPage {
  readonly page: Page;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly registerLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.usernameInput = page.getByPlaceholder('用户名');
    this.passwordInput = page.getByPlaceholder('密码');
    // Ant Design 6 在 CJK 按钮文字中插入空格，用正则匹配
    this.submitButton = page.getByRole('button', { name: /登.*录/ });
    this.registerLink = page.getByRole('link', { name: /立即注册/ });
  }

  async goto() {
    await this.page.goto('/login');
    await this.usernameInput.waitFor();
  }

  async fillUsername(text: string) {
    await this.usernameInput.fill(text);
  }

  async fillPassword(text: string) {
    await this.passwordInput.fill(text);
  }

  async submit() {
    await this.submitButton.click();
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
    await this.registerLink.click();
  }
}
