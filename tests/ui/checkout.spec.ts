import { test, expect } from '@fixtures';
import { checkoutInfo, products } from '@data/testData';

test.describe('Checkout', () => {
  test('end-to-end purchase of two items @smoke', async ({
    authedInventory,
    cartPage,
    checkoutPage,
  }) => {
    await authedInventory.addToCart(products.backpack);
    await authedInventory.addToCart(products.onesie);
    await authedInventory.openCart();

    await cartPage.expectItems([products.backpack.name, products.onesie.name]);
    await cartPage.checkout();
    await checkoutPage.fillInfo(checkoutInfo);

    const expectedSubtotal = +(products.backpack.price + products.onesie.price).toFixed(2);
    expect(await checkoutPage.itemTotal()).toBeCloseTo(expectedSubtotal, 2);
    // Business rule: total = subtotal + tax
    const total = await checkoutPage.total();
    expect(total).toBeCloseTo(expectedSubtotal + (await checkoutPage.tax()), 2);

    await checkoutPage.finish();
    await checkoutPage.expectOrderComplete();
  });

  test('checkout form validates required fields', async ({
    authedInventory,
    cartPage,
    checkoutPage,
  }) => {
    await authedInventory.addToCart(products.bikeLight);
    await authedInventory.openCart();
    await cartPage.checkout();
    await checkoutPage.continueButton.click();
    await expect(checkoutPage.error).toContainText('First Name is required');
  });

  test('cart persists items after navigating back', async ({ authedInventory, cartPage, page }) => {
    await authedInventory.addToCart(products.backpack);
    await authedInventory.openCart();
    await page.getByTestId('continue-shopping').click();
    await authedInventory.openCart();
    await cartPage.expectItems([products.backpack.name]);
  });
});
