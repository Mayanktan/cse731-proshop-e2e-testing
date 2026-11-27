// Page Object Model for ProShop. Locators use roles, labels and visible text wherever the app
// allows it, because the app has no test ids and these survive styling changes.
import { Locator, Page, expect } from '@playwright/test';
import { SHIPPING } from '../support/data';

export class Header {
  readonly searchBox: Locator;
  readonly cartLink: Locator;
  readonly cartBadge: Locator;
  readonly userMenu: Locator;
  readonly adminMenu: Locator;
  readonly signInLink: Locator;

  constructor(readonly page: Page) {
    this.searchBox = page.getByPlaceholder('Search Products...');
    this.cartLink = page.getByRole('link', { name: /Cart/ });
    this.cartBadge = this.cartLink.locator('.badge');
    this.userMenu = page.locator('#username');
    this.adminMenu = page.locator('#adminmenu');
    this.signInLink = page.getByRole('link', { name: 'Sign In' });
  }

  async search(keyword: string) {
    await this.searchBox.fill(keyword);
    await this.page.getByRole('button', { name: 'Search' }).click();
  }

  async logout() {
    await this.userMenu.click();
    await this.page.locator('.dropdown-item', { hasText: 'Logout' }).click();
  }

  async openAdmin(item: 'Products' | 'Orders' | 'Users') {
    await this.adminMenu.click();
    await this.page.locator('.dropdown-item', { hasText: item }).click();
  }
}

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  constructor(readonly page: Page) {
    this.email = page.getByLabel('Email Address');
    this.password = page.getByLabel('Password');
    this.submit = page.getByRole('button', { name: 'Sign In' });
  }
  goto(redirect?: string) {
    return this.page.goto(redirect ? `/login?redirect=${redirect}` : '/login');
  }
  async login(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }
}

export class RegisterPage {
  readonly name: Locator;
  readonly email: Locator;
  readonly password: Locator;
  readonly confirm: Locator;
  readonly submit: Locator;
  constructor(readonly page: Page) {
    this.name = page.getByLabel('Name');
    this.email = page.getByLabel('Email Address');
    this.password = page.getByLabel('Password', { exact: true });
    this.confirm = page.getByLabel('Confirm Password');
    this.submit = page.getByRole('button', { name: 'Register' });
  }
  goto() {
    return this.page.goto('/register');
  }
  async register(u: { name: string; email: string; password: string }, confirm = u.password) {
    await this.name.fill(u.name);
    await this.email.fill(u.email);
    await this.password.fill(u.password);
    await this.confirm.fill(confirm);
    await this.submit.click();
  }
}

export class ProductPage {
  readonly title: Locator;
  readonly qty: Locator;
  readonly addToCart: Locator;
  readonly status: Locator;
  readonly rating: Locator;
  readonly comment: Locator;
  readonly submitReview: Locator;
  readonly reviews: Locator;
  constructor(readonly page: Page) {
    this.title = page.locator('h3').first();
    this.qty = page.locator('.list-group-item', { hasText: 'Qty' }).locator('select');
    this.addToCart = page.getByRole('button', { name: 'Add To Cart' });
    this.status = page.locator('.list-group-item', { hasText: 'Status:' });
    this.rating = page.getByLabel('Rating');
    this.comment = page.getByLabel('Comment');
    this.submitReview = page.getByRole('button', { name: 'Submit' });
    this.reviews = page.locator('.review .list-group-item').filter({ has: page.locator('strong') });
  }
  goto(id: string) {
    return this.page.goto(`/product/${id}`);
  }
  async add(qty = 1) {
    if (qty !== 1) await this.qty.selectOption(String(qty));
    await this.addToCart.click();
    await expect(this.page).toHaveURL(/\/cart$/);
  }
  async review(rating: number, comment: string) {
    await this.rating.selectOption(String(rating));
    await this.comment.fill(comment);
    await this.submitReview.click();
  }
}

export class CartPage {
  readonly checkout: Locator;
  readonly subtotal: Locator;
  readonly empty: Locator;
  constructor(readonly page: Page) {
    this.checkout = page.getByRole('button', { name: 'Proceed To Checkout' });
    this.subtotal = page.locator('.card .list-group-item').first();
    this.empty = page.getByText('Your cart is empty');
  }
  goto() {
    return this.page.goto('/cart');
  }
  row(productName: string) {
    return this.page.locator('.list-group-item').filter({ has: this.page.getByRole('link', { name: productName }) });
  }
  async setQty(productName: string, qty: number) {
    await this.row(productName).locator('select').selectOption(String(qty));
  }
  async remove(productName: string) {
    await this.row(productName).getByRole('button').click();
  }
}

export class CheckoutPages {
  constructor(readonly page: Page) {}

  field(label: string) {
    return this.page.getByLabel(label);
  }

  async fillShipping(addr: Partial<typeof SHIPPING> = SHIPPING) {
    const a = { ...SHIPPING, ...addr };
    await this.field('Address').fill(a.address);
    await this.field('City').fill(a.city);
    await this.field('Postal Code').fill(a.postalCode);
    await this.field('Country').fill(a.country);
    await this.page.getByRole('button', { name: 'Continue' }).click();
  }

  async choosePayPal() {
    await expect(this.page.getByLabel('PayPal or Credit Card')).toBeChecked();
    await this.page.getByRole('button', { name: 'Continue' }).click();
  }

  get placeOrderButton() {
    return this.page.getByRole('button', { name: 'Place Order' });
  }

  /** Value next to a label in the "Order Summary" card, e.g. summary('Tax') -> "$27.00". */
  summary(label: 'Items' | 'Shipping' | 'Tax' | 'Total') {
    return this.page
      .locator('.card .list-group-item .row')
      .filter({ has: this.page.getByText(label, { exact: true }) })
      .locator('.col')
      .nth(1);
  }
}

export class OrderPage {
  readonly heading: Locator;
  readonly markDelivered: Locator;
  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1 });
    this.markDelivered = page.getByRole('button', { name: 'Mark As Delivered' });
  }
  goto(id: string) {
    return this.page.goto(`/order/${id}`);
  }
  paymentStatus() {
    return this.page.locator('.alert').filter({ hasText: /Paid on|Not Paid/ });
  }
  deliveryStatus() {
    return this.page.locator('.alert').filter({ hasText: /Delivered on|Not Delivered/ });
  }
}

export class ProfilePage {
  readonly name: Locator;
  readonly email: Locator;
  readonly password: Locator;
  readonly confirm: Locator;
  readonly update: Locator;
  readonly orders: Locator;
  constructor(readonly page: Page) {
    this.name = page.getByLabel('Name');
    this.email = page.getByLabel('Email Address');
    this.password = page.getByLabel('Password', { exact: true });
    this.confirm = page.getByLabel('Confirm Password');
    this.update = page.getByRole('button', { name: 'Update' });
    this.orders = page.locator('table tbody tr');
  }
  goto() {
    return this.page.goto('/profile');
  }
}

export class AdminPages {
  constructor(readonly page: Page) {}

  row(text: string) {
    return this.page.getByRole('row').filter({ hasText: text });
  }

  // react-bootstrap renders <Button as={Link}> as an <a role="button">, so the edit/details
  // controls are told apart from the real delete <button> by element type.
  editIn(row: Locator) {
    return row.locator('a.btn');
  }

  deleteIn(row: Locator) {
    return row.locator('button.btn-danger');
  }

  /** Product list is paginated; walk the pages until the product's row shows up. */
  async gotoProductRow(productId: string) {
    const res = await this.page.request.get('/api/products');
    const { pages } = await res.json();
    for (let p = pages; p >= 1; p -= 1) {
      await this.page.goto(`/admin/productlist/${p}`);
      await expect(this.page.getByRole('heading', { name: 'Products' })).toBeVisible();
      await this.page.locator('table').waitFor();
      if (await this.row(productId).count()) return this.row(productId);
    }
    throw new Error(`product ${productId} not found in admin product list`);
  }

  productField(label: 'Name' | 'Price' | 'Brand' | 'Count In Stock' | 'Category' | 'Description') {
    return this.page.getByLabel(label, { exact: true });
  }

  async fillProduct(fields: Partial<Record<'Name' | 'Price' | 'Brand' | 'Count In Stock' | 'Category' | 'Description', string>>) {
    for (const [label, value] of Object.entries(fields)) {
      await this.productField(label as any).fill(value!);
    }
  }

  get updateButton() {
    return this.page.getByRole('button', { name: 'Update' });
  }
}

export class Shop {
  readonly header: Header;
  readonly login: LoginPage;
  readonly register: RegisterPage;
  readonly product: ProductPage;
  readonly cart: CartPage;
  readonly checkout: CheckoutPages;
  readonly order: OrderPage;
  readonly profile: ProfilePage;
  readonly admin: AdminPages;
  readonly errorToast: Locator;
  readonly successToast: Locator;
  readonly errorAlert: Locator;

  constructor(readonly page: Page) {
    this.header = new Header(page);
    this.login = new LoginPage(page);
    this.register = new RegisterPage(page);
    this.product = new ProductPage(page);
    this.cart = new CartPage(page);
    this.checkout = new CheckoutPages(page);
    this.order = new OrderPage(page);
    this.profile = new ProfilePage(page);
    this.admin = new AdminPages(page);
    this.errorToast = page.locator('.Toastify__toast--error');
    this.successToast = page.locator('.Toastify__toast--success');
    this.errorAlert = page.locator('.alert-danger');
  }

  /** Product cards on the home/search page. */
  productCards() {
    return this.page.locator('.card').filter({ has: this.page.locator('.product-title') });
  }

  /** Puts items straight into the persisted cart (same JSON the app writes), then reloads. */
  async seedCart(items: object[], extra: object = {}) {
    await this.page.evaluate(
      ({ items, extra }) => {
        const cart = { cartItems: items, shippingAddress: {}, paymentMethod: 'PayPal', ...extra };
        localStorage.setItem('cart', JSON.stringify(cart));
      },
      { items, extra },
    );
    await this.page.reload();
  }
}
