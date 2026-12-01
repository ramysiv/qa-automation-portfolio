import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export interface CheckoutInfo {
  firstName: string;
  lastName: string;
  postalCode: string;
}

export class CheckoutPage extends BasePage {
  protected readonly path = '/checkout-step-one.html';
  readonly firstName: Locator;
  readonly lastName: Locator;
  readonly postalCode: Locator;
  readonly continueButton: Locator;
  readonly finishButton: Locator;
  readonly error: Locator;
  readonly confirmationHeader: Locator;

  constructor(page: Page) {
    super(page);
    this.firstName = page.getByTestId('firstName');
    this.lastName = page.getByTestId('lastName');
    this.postalCode = page.getByTestId('postalCode');
    this.continueButton = page.getByTestId('continue');
    this.finishButton = page.getByTestId('finish');
    this.error = page.getByTestId('error');
    this.confirmationHeader = page.getByTestId('complete-header');
  }

  async fillInfo(info: CheckoutInfo): Promise<void> {
    await this.firstName.fill(info.firstName);
    await this.lastName.fill(info.lastName);
    await this.postalCode.fill(info.postalCode);
    await this.continueButton.click();
  }

  /** Parses the "Item total: $xx.xx" label from the overview step. */
  async itemTotal(): Promise<number> {
    const text = await this.page.getByTestId('subtotal-label').innerText();
    return Number(/\$([\d.]+)/.exec(text)?.[1]);
  }

  async total(): Promise<number> {
    const text = await this.page.getByTestId('total-label').innerText();
    return Number(/\$([\d.]+)/.exec(text)?.[1]);
  }

  async tax(): Promise<number> {
    const text = await this.page.getByTestId('tax-label').innerText();
    return Number(/\$([\d.]+)/.exec(text)?.[1]);
  }

  async finish(): Promise<void> {
    await this.finishButton.click();
  }

  async expectOrderComplete(): Promise<void> {
    await expect(this.confirmationHeader).toHaveText('Thank you for your order!');
  }
}
