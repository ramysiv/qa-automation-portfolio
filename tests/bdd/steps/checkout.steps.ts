import type { DataTable } from 'playwright-bdd';
import { checkoutInfo } from '@data/testData';
import { expect } from '@fixtures';
import { Given, When, Then } from './fixtures';
import { productByName } from './common.steps';

Given('I have {string} in my cart', async ({ inventoryPage, world }, name: string) => {
  const product = productByName(name);
  await inventoryPage.addToCart(product);
  world.cart.push(product);
});

When(
  'I add the following products to the cart:',
  async ({ inventoryPage, world }, table: DataTable) => {
    for (const row of table.hashes()) {
      const product = productByName(row.product ?? '');
      await inventoryPage.addToCart(product);
      world.cart.push(product);
    }
  },
);

When('I add {string} products to the cart', async ({ inventoryPage, world }, count: string) => {
  const catalogue = [
    productByName('Sauce Labs Backpack'),
    productByName('Sauce Labs Bike Light'),
    productByName('Sauce Labs Onesie'),
  ];
  for (const product of catalogue.slice(0, Number(count))) {
    await inventoryPage.addToCart(product);
    world.cart.push(product);
  }
});

When('I remove {string} from the cart', async ({ inventoryPage, world }, name: string) => {
  const product = productByName(name);
  await inventoryPage.removeFromCart(product);
  world.cart = world.cart.filter((p) => p !== product);
});

When('I open the cart', async ({ inventoryPage }) => {
  await inventoryPage.openCart();
});

When('I start checkout with my shipping details', async ({ cartPage, checkoutPage }) => {
  await cartPage.checkout();
  await checkoutPage.fillInfo(checkoutInfo);
});

When(
  'I start checkout with first name {string}, last name {string} and postal code {string}',
  async (
    { inventoryPage, cartPage, checkoutPage },
    firstName: string,
    lastName: string,
    postalCode: string,
  ) => {
    await inventoryPage.openCart();
    await cartPage.checkout();
    await checkoutPage.fillInfo({ firstName, lastName, postalCode });
  },
);

When('I finish the order', async ({ checkoutPage }) => {
  await checkoutPage.finish();
});

Then('the cart should contain {string}', async ({ cartPage }, names: string) => {
  await cartPage.expectItems(names.split(',').map((n) => n.trim()));
});

Then('the cart badge should show {string}', async ({ inventoryPage }, count: string) => {
  await expect(inventoryPage.cartBadge).toHaveText(count);
});

Then('the cart badge should be empty', async ({ inventoryPage }) => {
  await expect(inventoryPage.cartBadge).toBeHidden();
});

Then(
  'the item total should equal the sum of the product prices',
  async ({ checkoutPage, world }) => {
    const expected = world.cart.reduce((sum, p) => sum + p.price, 0);
    expect(await checkoutPage.itemTotal()).toBeCloseTo(expected, 2);
  },
);

Then('the order total should equal the item total plus tax', async ({ checkoutPage }) => {
  const total = await checkoutPage.total();
  expect(total).toBeCloseTo((await checkoutPage.itemTotal()) + (await checkoutPage.tax()), 2);
});

Then('I should see the order confirmation', async ({ checkoutPage }) => {
  await checkoutPage.expectOrderComplete();
});

Then('I should see the checkout error {string}', async ({ checkoutPage }, message: string) => {
  await expect(checkoutPage.error).toContainText(message);
});
