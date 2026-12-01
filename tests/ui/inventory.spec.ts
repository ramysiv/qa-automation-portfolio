import { test, expect } from '@fixtures';
import { products } from '@data/testData';

test.describe('Inventory', () => {
  test('lists six products @smoke', async ({ authedInventory }) => {
    await authedInventory.expectLoaded();
  });

  test('sorts by name Z to A', async ({ authedInventory }) => {
    await authedInventory.sortBy('za');
    const names = await authedInventory.productNames();
    expect(names).toEqual([...names].sort().reverse());
  });

  test('sorts by price low to high', async ({ authedInventory }) => {
    await authedInventory.sortBy('lohi');
    const prices = await authedInventory.productPrices();
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  test('cart badge reflects added and removed items', async ({ authedInventory }) => {
    await authedInventory.addToCart(products.backpack);
    await authedInventory.addToCart(products.bikeLight);
    await expect(authedInventory.cartBadge).toHaveText('2');
    await authedInventory.removeFromCart(products.backpack);
    await expect(authedInventory.cartBadge).toHaveText('1');
  });
});
