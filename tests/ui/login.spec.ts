import { test, expect } from '@fixtures';
import { users } from '@data/testData';

test.describe('Login', () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.goto();
  });

  test('standard user logs in successfully @smoke', async ({ loginPage, inventoryPage }) => {
    await loginPage.login(users.standard.username, users.standard.password);
    await inventoryPage.expectLoaded();
  });

  test('locked out user sees an error @smoke', async ({ loginPage }) => {
    await loginPage.login(users.lockedOut.username, users.lockedOut.password);
    await loginPage.expectError('Sorry, this user has been locked out');
  });

  test('wrong password is rejected', async ({ loginPage }) => {
    await loginPage.login(users.standard.username, 'wrong_password');
    await loginPage.expectError('Username and password do not match');
  });

  test('empty form requires a username', async ({ loginPage }) => {
    await loginPage.submit.click();
    await loginPage.expectError('Username is required');
  });

  test('protected page redirects anonymous users to login', async ({ page }) => {
    await page.goto('/inventory.html');
    await expect(page).toHaveURL('/');
    await expect(page.getByTestId('error')).toContainText("You can only access '/inventory.html'");
  });

  test('user can log out', async ({ loginPage, inventoryPage }) => {
    await loginPage.login(users.standard.username, users.standard.password);
    await inventoryPage.logout();
    await expect(loginPage.submit).toBeVisible();
  });
});
