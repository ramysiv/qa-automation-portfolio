import { products, type Product } from '@data/testData';
import { Given, When, Then } from './fixtures';
import { expect } from '@fixtures';
import { users } from '@data/testData';

export function productByName(name: string): Product {
  const product = Object.values(products).find((p) => p.name === name);
  if (!product) {
    throw new Error(
      `Unknown product "${name}". Known: ${Object.values(products)
        .map((p) => p.name)
        .join(', ')}`,
    );
  }
  return product;
}

Given('I am on the SauceDemo login page', async ({ loginPage }) => {
  await loginPage.goto();
});

Given('I am signed in as a standard user', async ({ loginPage, inventoryPage }) => {
  await loginPage.goto();
  await loginPage.login(users.standard.username, users.standard.password);
  await inventoryPage.expectLoaded();
});

When('I sign in as {string} with the valid password', async ({ loginPage }, username: string) => {
  await loginPage.login(username, users.standard.password);
});

When(
  'I sign in with username {string} and password {string}',
  async ({ loginPage }, username: string, password: string) => {
    await loginPage.login(username, password);
  },
);

When('I log out', async ({ inventoryPage }) => {
  await inventoryPage.logout();
});

Then(
  'I should see the product catalogue with {int} products',
  async ({ inventoryPage }, count: number) => {
    await expect(inventoryPage.items).toHaveCount(count);
    await inventoryPage.expectLoaded();
  },
);

Then('I should see the login error {string}', async ({ loginPage }, message: string) => {
  await loginPage.expectError(message);
});

Then('I should be back on the login page', async ({ loginPage }) => {
  await expect(loginPage.submit).toBeVisible();
});
