// Unauthorized access through the UI: route guards, role checks and other users' data.
import { test, expect, signIn } from '../support/fixtures';
import { SEED_PRODUCTS, SEED_USERS } from '../support/data';

const CUSTOMER_PAGES = ['/profile', '/shipping', '/payment', '/placeorder', '/order/64b000000000000000000000'];
const ADMIN_PAGES = ['/admin/productlist', '/admin/orderlist', '/admin/userlist', '/admin/product/64b000000000000000000000/edit', '/admin/user/64b000000000000000000000/edit'];

test.describe('Unauthorized access (UI)', { tag: '@security' }, () => {
  test('TC-UA-01 guest is sent to the login page from every customer-only page', async ({ page }) => {
    for (const path of CUSTOMER_PAGES) {
      await page.goto(path);
      await expect.soft(page, `guest visiting ${path}`).toHaveURL(/\/login$/);
    }
  });

  test('TC-UA-02 guest is sent to the login page from every admin page', async ({ page }) => {
    for (const path of ADMIN_PAGES) {
      await page.goto(path);
      await expect.soft(page, `guest visiting ${path}`).toHaveURL(/\/login$/);
    }
  });

  test('TC-UA-03 signed-in customer cannot open admin pages and sees no admin menu', async ({ page, shop, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await expect(shop.header.userMenu).toBeVisible();
    await expect(shop.header.adminMenu).toHaveCount(0);
    for (const path of ADMIN_PAGES) {
      await page.goto(path);
      await expect.soft(page, `customer visiting ${path}`).not.toHaveURL(/\/admin\//);
    }
    await page.goto('/admin/userlist');
    await expect(page.getByText(SEED_USERS.admin.email)).toHaveCount(0);
  });

  test('TC-UA-04 customer cannot open another customer\'s order page', async ({ page, shop, customer, newApi }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const victimOrder = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);

    const attacker = await newApi();
    const creds = (await attacker.register(), attacker.credentials!);
    await signIn(page, creds.email, creds.password);
    await shop.order.goto(victimOrder._id);

    // The victim's personal data must not be shown to someone else; an error is shown instead.
    await expect(shop.header.userMenu).toHaveText(attacker.user!.name);
    await expect(page.getByText(customer.credentials!.email)).toHaveCount(0);
    await expect(page.getByText('26/C Hosur Road')).toHaveCount(0);
    await expect(shop.order.heading).toHaveCount(0);
  });

  test('TC-UA-05 after logout the browser Back button does not reveal the profile', async ({ page, shop, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.profile.goto();
    await expect(shop.profile.email).toHaveValue(customer.credentials!.email);
    await shop.header.logout();
    await expect(page).toHaveURL(/\/login$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator(`input[value="${customer.credentials!.email}"]`)).toHaveCount(0);
  });
});
