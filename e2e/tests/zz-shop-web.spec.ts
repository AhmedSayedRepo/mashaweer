// The shop app on a computer: the side menu, open and folded, every page under it, and an order followed.
// Makes its own accounts, so it doesn't lean on the order's story; every name and number is made up.
// With SHOTS=1 it keeps a picture of each screen.
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { type BrowserContext, type Page, expect, test } from '@playwright/test';

// Pictures only: show the scrollbars the way a computer does.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });
const SHOP = 'http://127.0.0.1:4601';
const COURIER = 'http://127.0.0.1:4602';
const ADMIN_APP = 'http://127.0.0.1:4605';
const { API_URL, SECRET_KEY } = process.env as Record<string, string>;
const password = randomUUID();
const desktop = { viewport: { width: 1440, height: 900 }, permissions: ['geolocation'], geolocation: { latitude: 29.976, longitude: 31.085 } };

async function asServer(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { apikey: SECRET_KEY!, 'content-type': 'application/json', prefer: 'return=representation', ...init.headers } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

async function drawStreets(target: BrowserContext) {
  const street = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#f2efe9" d="M0 0h256v256H0z"/><path stroke="#fff" stroke-width="14" d="M0 90h256M150 0v256"/><path stroke="#f7d58a" stroke-width="20" d="M0 210h256"/><text x="20" y="95" font-size="13" fill="#444">شارع الأهرام</text></svg>`;
  await target.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: street }));
}

async function addAccount(role: 'shop' | 'courier', number: string, name: string, rest: Record<string, unknown> = {}) {
  const [zone] = await asServer('/rest/v1/zones?select=id&name=eq.حدائق الأهرام');
  await asServer('/rest/v1/account_invites', { method: 'POST', body: JSON.stringify({ role, phone: `2${number}`, name, zone_id: zone.id, approved: false, ...rest }) });
}

async function signIn(page: Page, url: string, number: string) {
  await page.goto(url);
  await page.getByTestId('phone-input').fill(number);
  await page.getByTestId('send-code').click();
  await expect(page.getByTestId('code-input')).toBeVisible();
  // These numbers have no fixed test code (the order's story uses them all): read it where an admin would.
  const [{ code }] = await asServer(`/rest/v1/login_codes?phone=eq.2${number}&select=code`);
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('verify-code').click();
}

async function shot(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  if (!process.env.SHOTS) return;
  mkdirSync('.work/shots', { recursive: true });
  // Screens slide and fade in.
  await page.waitForTimeout(700);
  await page.screenshot({ path: `.work/shots/${name}.png` });
}

test('the shop works on a computer', async ({ browser }) => {
  test.setTimeout(200_000);
  const errors: string[] = [];
  const contexts: BrowserContext[] = [];
  async function open(options: Parameters<typeof browser.newContext>[0]) {
    const context = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', ...options });
    await drawStreets(context);
    contexts.push(context);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  }

  await addAccount('shop', '01000000101', 'صيدلية النور');
  const shop = await open(desktop);
  await shop.goto(SHOP);
  await shop.getByTestId('whats-new-ok').click();
  await shot(shop, '01-sign-in');
  await signIn(shop, SHOP, '01000000101');
  await shop.getByTestId('shop-name').fill('صيدلية النور');
  await shop.getByTestId('use-location').click();
  await expect(shop.getByText('اتحدد مكان المحل')).toBeVisible();
  await shop.getByTestId('zone-حدائق الأهرام').click();
  await expect(async () => {
    await shop.getByTestId('register-submit').click();
    await expect(shop.getByTestId('shop-status')).toBeVisible({ timeout: 3000 });
  }).toPass();

  // What the admin does: the shop switched on and its month paid.
  const [{ id: shopId }] = await asServer('/rest/v1/shops?name=eq.صيدلية النور&select=id');
  await asServer(`/rest/v1/shops?id=eq.${shopId}`, { method: 'PATCH', body: JSON.stringify({ status: 'active' }) });
  const day = (add: number) => new Date(Date.now() + add * 86_400_000).toISOString().slice(0, 10);
  await asServer('/rest/v1/subscriptions', { method: 'POST', body: JSON.stringify({ shop_id: shopId, amount_egp: 2500, starts_on: day(-1), ends_on: day(29), method: 'cash' }) });

  await addAccount('courier', '01000000111', 'كريم سعيد', { plate_number: 'ن و ر 45' });
  const courier = await open({ viewport: { width: 390, height: 844 }, permissions: ['geolocation'], geolocation: desktop.geolocation });
  await signIn(courier, COURIER, '01000000111');
  await expect(courier.getByTestId('courier-status')).toBeVisible();
  const [{ id: courierId }] = await asServer('/rest/v1/profiles?full_name=eq.كريم سعيد&select=id');
  await asServer(`/rest/v1/couriers?id=eq.${courierId}`, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) });

  await shop.reload();
  await expect(shop.getByTestId('rail-request')).toBeVisible();
  // The menu stands where reading starts, on every page.
  const rail = (await shop.getByTestId('rail').boundingBox())!;
  expect(rail.x + rail.width / 2).toBeGreaterThan(desktop.viewport.width / 2);

  async function order(number: string, name: string, address: string, value: string, picture?: string) {
    await shop.getByTestId('rail-request').click();
    await shop.getByTestId('customer-phone-input').fill(number);
    await shop.getByTestId('customer-name-input').fill(name);
    await shop.getByTestId('address-input').fill(address);
    await shop.getByTestId('fee-input').fill('30');
    await shop.getByTestId('order-value-input').fill(value);
    if (picture) {
      await expect(shop.getByTestId('dropoff-map')).toBeVisible();
      // The map stands beside what is typed, on the far side from where reading starts.
      const typed = (await shop.getByTestId('address-input').boundingBox())!;
      const map = (await shop.getByTestId('dropoff-map').boundingBox())!;
      expect(map.x + map.width).toBeLessThan(typed.x);
      // The map moves to the street that was typed, and draws it again.
      if (process.env.SHOTS) await shop.waitForTimeout(3000);
      await shot(shop, picture);
    }
    await shop.getByTestId('request-submit').click();
    await expect(shop.getByTestId('request-submit')).toHaveCount(0);
  }
  await order('01234500001', 'منى', 'شارع 9، عمارة 12، الدور التالت', '185', '02-new-order');
  await order('01234500002', 'أستاذ سامح', 'بوابة 3، شارع 14، عمارة 7', '90');
  await order('01234500003', 'دينا', 'شارع الأهرام، عمارة 3', '240');
  await order('01234500004', 'أ. هاني', 'بوابة 1، شارع 2، عمارة 20', '60');
  await order('01234500005', 'مدام سلوى', 'شارع 20، عمارة 8، الدور الأول', '150');

  // The courier delivers the last two, and takes the first.
  const rows: { id: string }[] = await asServer(`/rest/v1/orders?shop_id=eq.${shopId}&order=requested_at.asc&select=id`);
  const move = (id: string, patch: Record<string, unknown>) => asServer(`/rest/v1/orders?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ courier_id: courierId, ...patch }) });
  for (const { id } of rows.slice(3)) {
    await move(id, { status: 'accepted', accepted_at: new Date().toISOString() });
    await move(id, { status: 'picked_up', picked_up_at: new Date().toISOString() });
    await move(id, { status: 'delivered', delivered_at: new Date().toISOString() });
  }
  const first = rows[0]!;
  await move(first.id, { status: 'accepted', accepted_at: new Date().toISOString() });
  await asServer('/rest/v1/courier_locations', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ courier_id: courierId, location: 'SRID=4326;POINT(31.0872 29.9778)', updated_at: new Date().toISOString() }) });

  await shop.getByTestId('rail-home').click();
  await shop.reload();
  await expect(shop.getByText(/كريم سعيد/).first()).toBeVisible();
  await shot(shop, '01-home');
  await shop.setViewportSize({ width: 1440, height: 640 });
  const bar = () => shop.getByTestId('rail-menu').evaluate((el: HTMLElement) => [el.offsetWidth - el.clientWidth, el.scrollHeight > el.clientHeight]);
  await shot(shop, 'scroll-shop-open');
  console.log('shop open', JSON.stringify(await bar()));
  expect(await bar()).toEqual([4, true]);
  await shop.getByTestId('rail-fold').click();
  await shot(shop, 'scroll-shop-folded');
  expect(await bar()).toEqual([4, true]);
  await shop.getByTestId('rail-fold').click();
  await shop.setViewportSize(desktop.viewport);
  const unfolded = (await shop.getByTestId('rail').boundingBox())!;
  const wideCard = (await shop.getByTestId('stat-active').boundingBox())!;

  // Folded, the menu is a strip and the page takes the room.
  await shop.getByTestId('rail-fold').click();
  await expect.poll(async () => (await shop.getByTestId('rail').boundingBox())!.width).toBeLessThan(100);
  await expect.poll(async () => (await shop.getByTestId('stat-active').boundingBox())!.width).toBeGreaterThan(wideCard.width);
  expect(unfolded.width).toBeGreaterThan(200);
  await expect(shop.getByTestId('top-bar')).toContainText('مشاوير');
  await shot(shop, '03-home-folded');
  await shop.reload();
  await expect.poll(async () => (await shop.getByTestId('rail').boundingBox())!.width).toBeLessThan(100);
  await shop.getByTestId('rail-fold').click();
  await expect(shop.getByTestId('top-bar')).toHaveCount(0);

  await shop.getByTestId(`track-${first.id}`).click();
  await expect(shop.getByTestId('track-map')).toBeVisible();
  await shot(shop, '04-track');

  async function visit(item: string, picture: string, ready: () => Promise<unknown>) {
    await shop.getByTestId(`rail-${item}`).click();
    await ready();
    await shot(shop, picture);
  }
  await visit('orders', '05-orders', () => expect(shop.getByTestId(/^took-/).first()).toBeVisible());
  await visit('customers', '06-customers', () => expect(shop.getByText('مدام سلوى')).toBeVisible());
  await visit('cash', '07-cash', () => expect(shop.getByRole('heading', { name: 'مع الطيارين' })).toBeVisible());
  await visit('subscription', '08-subscription', () => expect(shop.getByTestId('subscription-state')).toBeVisible());
  await shop.getByTestId('rail-team').click();
  await shop.getByTestId('staff-name').fill('محمد');
  await shop.getByTestId('staff-phone').fill('01000000121');
  await shop.getByTestId('staff-add').click();
  await expect(shop.getByTestId('staff-remove-201000000121')).toBeVisible();
  await shot(shop, '09-team');
  await visit('payments', '10-payments', () => expect(shop.getByText('العميل يقدر يدفعلك بإيه؟')).toBeVisible());
  await visit('relay', '11-relay', () => expect(shop.getByTestId('relay-unpaid')).toBeVisible());
  await shop.getByTestId('rail-support').click();
  await shop.getByTestId('ticket-body').fill('عايز أسأل عن ميعاد تجديد الاشتراك');
  await shop.getByTestId('send-ticket').click();
  await expect(shop.getByTestId('ticket-sent')).toBeVisible();
  await shot(shop, '12-support');
  await visit('account', '13-account', () => expect(shop.getByTestId('open-support')).toBeVisible());

  // A narrow window keeps the phone's layout, tabs at the bottom and no side menu.
  await shop.getByTestId('rail-home').click();
  await shop.setViewportSize({ width: 390, height: 844 });
  await expect(shop.getByTestId('rail')).toHaveCount(0);
  const narrow = (await shop.getByRole('tab', { name: /حسابي/ }).boundingBox())!;
  expect(narrow.y).toBeGreaterThan(700);
  await shot(shop, '14-narrow');

  // The admin app's menu opens the dashboard in the browser.
  const user = await asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: 'web-link@example.test', password, email_confirm: true }) });
  await asServer(`/rest/v1/profiles?id=eq.${user.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  const app = await open({ viewport: { width: 390, height: 844 } });
  await app.goto(ADMIN_APP);
  await app.getByTestId('email-input').fill('web-link@example.test');
  await app.getByTestId('password-input').fill(password);
  await app.getByTestId('sign-in').click();
  await app.getByRole('button', { name: 'القايمة' }).click();
  const link = app.getByTestId('side-menu').getByRole('button', { name: 'لوحة الويب' });
  await expect(link).toBeVisible();
  await shot(app, '15-admin-menu');
  await app.context().route(/mashaweer-admin\.vercel\.app/, (r) => r.fulfill({ contentType: 'text/html', body: 'dashboard' }));
  const [page] = await Promise.all([app.context().waitForEvent('page'), link.click()]);
  await page.waitForURL(/mashaweer-admin\.vercel\.app/);

  expect(errors).toEqual([]);
  for (const c of contexts) await c.close();
});
