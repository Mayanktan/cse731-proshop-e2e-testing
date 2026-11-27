// Admin back-office: product and user management (records created, edited and deleted in MongoDB).
import { test, expect, signIn } from '../support/fixtures';
import { SEED_USERS, newProduct } from '../support/data';

test.describe('Admin management', { tag: '@admin' }, () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, SEED_USERS.admin.email, SEED_USERS.admin.password);
  });

  test('TC-ADM-01 admin creates a product, edits its details and customers see the new details', async ({ page, shop, adminApi }) => {
    await shop.header.openAdmin('Products');
    page.once('dialog', (d) => d.accept());
    const [created] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/products') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Create Product' }).click(),
    ]);
    expect(created.status()).toBe(201);
    const { _id } = await created.json();

    const row = await shop.admin.gotoProductRow(_id);
    await shop.admin.editIn(row).click();
    await expect(page).toHaveURL(`/admin/product/${_id}/edit`);
    await expect(shop.admin.productField('Name')).toHaveValue('Sample name');

    const p = newProduct({ price: 49.5, countInStock: 12 });
    await shop.admin.fillProduct({
      Name: p.name,
      Price: '49.5',
      Brand: p.brand,
      'Count In Stock': '12',
      Category: p.category,
      Description: p.description,
    });
    await shop.admin.updateButton.click();
    await expect(shop.successToast).toHaveText('Product updated');
    await expect(page).toHaveURL(/\/admin\/productlist$/);

    await shop.header.search(p.name);
    await expect(shop.productCards().filter({ hasText: p.name })).toContainText('$49.5');
    expect(await adminApi.product(_id)).toMatchObject({
      name: p.name, price: 49.5, countInStock: 12, brand: p.brand, category: p.category, description: p.description,
    });
  });

  test('TC-ADM-02 admin deletes a product and it disappears from the catalogue', async ({ page, shop, adminApi }) => {
    const product = await adminApi.createProduct();
    const row = await shop.admin.gotoProductRow(product._id);
    page.once('dialog', (d) => d.accept());
    await shop.admin.deleteIn(row).click();

    await expect(shop.admin.row(product._id)).toHaveCount(0);
    expect((await page.request.get(`/api/products/${product._id}`)).status()).toBe(404);
  });

  test('TC-ADM-03 admin renames a customer and grants admin rights', async ({ page, shop, customer, newApi }) => {
    const email = customer.credentials!.email;
    await page.goto('/admin/userlist');
    await shop.admin.editIn(shop.admin.row(email)).click();
    await expect(page).toHaveURL(/\/admin\/user\/[a-f\d]{24}\/edit$/);
    await expect(page.getByLabel('Email Address')).toHaveValue(email);

    await page.getByLabel('Name').fill('Promoted Customer');
    await page.getByLabel('Is Admin').check();
    await page.getByRole('button', { name: 'Update' }).click();
    await expect(shop.successToast).toHaveText('user updated successfully');
    await expect(page).toHaveURL(/\/admin\/userlist$/);
    await expect(shop.admin.row(email)).toContainText('Promoted Customer');
    await expect(shop.admin.row(email).locator('.btn')).toHaveCount(0); // admins cannot be edited/deleted

    const api = await newApi();
    expect(await api.login(email, customer.credentials!.password)).toMatchObject({ name: 'Promoted Customer', isAdmin: true });
  });

  test('TC-ADM-04 admin deletes a customer account; admin accounts offer no delete action', async ({ page, shop, customer, newApi }) => {
    const email = customer.credentials!.email;
    await page.goto('/admin/userlist');
    await expect(shop.admin.row(SEED_USERS.admin.email).locator('.btn')).toHaveCount(0);

    page.once('dialog', (d) => d.accept());
    await shop.admin.deleteIn(shop.admin.row(email)).click();
    await expect(shop.admin.row(email)).toHaveCount(0);

    const api = await newApi();
    expect((await api.ctx.post('/api/users/auth', { data: { email, password: customer.credentials!.password } })).status()).toBe(401);
  });

  test('TC-ADM-06 admin uploads a product image and the shop serves that image', async ({ page, shop, adminApi }) => {
    const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const product = await adminApi.createProduct();
    await page.goto(`/admin/product/${product._id}/edit`);
    await expect(shop.admin.productField('Name')).toHaveValue(product.name);

    const [upload] = await Promise.all([
      page.waitForResponse('**/api/upload'),
      page.locator('input[type="file"]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG_1X1 }),
    ]);
    expect(upload.status()).toBe(200);
    await expect(shop.successToast.filter({ hasText: 'Image uploaded successfully' })).toBeVisible();
    const imagePath = await page.getByPlaceholder('Enter image url').inputValue();
    expect(imagePath).toMatch(/^\/uploads\/.+\.png$/);
    await shop.admin.updateButton.click();
    await expect(page).toHaveURL(/\/admin\/productlist$/);

    const image = await page.request.get(imagePath);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toBe('image/png');
    expect((await adminApi.product(product._id)).image).toBe(imagePath);
  });

  test('TC-ADM-05 admin order list shows every customer order with its buyer and total', async ({ page, shop, customer }) => {
    const product = await customer.productByName('Logitech G-Series Gaming Mouse');
    const order = await customer.placeOrderOk([{ product, qty: 1 }]);
    await page.goto('/admin/orderlist');
    const row = shop.admin.row(order._id);
    await expect(row).toContainText(customer.user!.name);
    await expect(row).toContainText(`$${order.totalPrice}`);
  });
});
