import { type Page, type Locator } from '@playwright/test';

export class RegisterPage {
  readonly page: Page;
  readonly usernameInput: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly confirmInput: Locator;
  readonly submitButton: Locator;
  readonly loginLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.usernameInput = page.getByPlaceholder('用户名');
    this.emailInput = page.getByPlaceholder('邮箱');
    this.passwordInput = page.getByPlaceholder('密码', { exact: true });
    this.confirmInput = page.getByPlaceholder('确认密码');
    this.submitButton = page.getByRole('button', { name: /注.*册/ });
    this.loginLink = page.getByRole('link', { name: /立即登录/ });
  }

  async goto() {
    await this.page.goto('/register');
    await this.usernameInput.waitFor();
  }

  async fillUsername(text: string) {
    await this.usernameInput.fill(text);
  }

  async fillEmail(text: string) {
    await this.emailInput.fill(text);
  }

  async fillPassword(text: string) {
    await this.passwordInput.fill(text);
  }

  async fillConfirm(text: string) {
    await this.confirmInput.fill(text);
  }

  async submit() {
    await this.submitButton.click();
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

  async getAllFieldErrors(): Promise<string[]> {
    const errors = this.page.locator('.ant-form-item-explain-error');
    return errors.allTextContents();
  }

  async clickLoginLink() {
    await this.loginLink.click();
  }
}
