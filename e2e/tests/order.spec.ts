import { RELEASES } from '../../packages/shared/src/releases';
import { cairoToday } from '../../packages/shared/src/subscription';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { type Browser, type BrowserContext, type Page, expect, test } from '@playwright/test';

const SHOP = 'http://127.0.0.1:4601';
const COURIER = 'http://127.0.0.1:4602';
const ADMIN = 'http://127.0.0.1:4603';
const ADMIN_APP = 'http://127.0.0.1:4605';
const TRACK = 'http://127.0.0.1:4604';
const { API_URL, SECRET_KEY, PUBLISHABLE_KEY } = process.env as Record<string, string>;

/** Calls Supabase as the server itself: only to make the first admin and to read what a person would get by WhatsApp. */
async function asServer(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { apikey: SECRET_KEY!, 'content-type': 'application/json', prefer: 'return=representation', ...init.headers } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

const phone = { viewport: { width: 390, height: 844 }, permissions: ['geolocation'] };
const errors: string[] = [];
const password = randomUUID();
let shop: Page, courier: Page, admin: Page, employee: Page;
const contexts: BrowserContext[] = [];

test.describe.configure({ mode: 'serial' });

/** Stands in for the street map's server: the tests ask nothing of the internet. */
async function drawStreets(target: BrowserContext | Page) {
  const street = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#f2efe9" d="M0 0h256v256H0z"/><path stroke="#fff" stroke-width="14" d="M0 90h256M150 0v256"/><path stroke="#f7d58a" stroke-width="20" d="M0 210h256"/><text x="20" y="95" font-size="13" fill="#444">شارع الأهرام</text></svg>`;
  await target.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: street }));
}

/** The customer's pages load Leaflet from unpkg: the tests give them the copy in the repo. */
async function serveLeaflet(target: BrowserContext | Page) {
  await target.route(/unpkg\.com\/leaflet/, (r) =>
    r.fulfill({
      contentType: r.request().url().endsWith('.css') ? 'text/css' : 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
      body: readFileSync(`../node_modules/leaflet/dist/${r.request().url().split('/').pop()}`),
    }),
  );
}

test.beforeAll(async ({ browser }) => {
  async function open(options: Parameters<typeof browser.newContext>[0]) {
    const context = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', ...options });
    await drawStreets(context);
    contexts.push(context);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  }
  const user = await asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: 'admin@example.test', password, email_confirm: true }) });
  await asServer(`/rest/v1/profiles?id=eq.${user.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  // Messages to customers are off for now; these tests keep them on, as they will be again. Delivery costs a
  // fixed 30, and nothing keeps one courier's orders apart by distance (supabase/tests covers that).
  for (const [key, value] of Object.entries({ customer_messages: 1, delivery_fee_fixed: 30, trip_range_m: 0, delivery_sla_min: 45, late_restaurant_min: 35, late_restaurant_warn_until: '2026-01-01' }))
    await asServer(`/rest/v1/app_settings?key=eq.${key}`, { method: 'PATCH', body: JSON.stringify({ value }) });
  shop = await open({ ...phone, geolocation: { latitude: 29.976, longitude: 31.085 } });
  employee = await open({ ...phone, geolocation: { latitude: 29.9712, longitude: 31.0921 } });
  courier = await open({ ...phone, geolocation: { latitude: 29.978, longitude: 31.087 } });
  admin = await open({ viewport: { width: 1280, height: 900 } });
  await admin.goto(`${ADMIN}/login`);
  await admin.locator('input[name=email]').fill('admin@example.test');
  await admin.locator('input[name=password]').fill(password);
  await admin.getByRole('button', { name: 'دخول' }).click();
  await expect(admin.getByRole('heading', { name: 'الرئيسية' })).toBeVisible();
});

test.afterAll(async () => {
  for (const c of contexts) await c.close();
});

/** Nothing on the page runs out of it sideways. */
async function expectFits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

/** Pictures for a person to look at: SHOTS=1 keeps them in .work/shots. */
async function shot(page: Page, name: string) {
  await expectFits(page);
  if (process.env.SHOTS) await page.screenshot({ path: `.work/shots/${name}.png`, fullPage: true });
}

/** The word in a button has room beside it: Android draws it a little wider than it measured, and drops what doesn't fit. */
async function expectRoomForLabel(page: Page, testId: string) {
  const room = await page.getByTestId(testId).evaluate((button) => {
    const range = document.createRange();
    const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
    let text = walker.nextNode()!;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) text = n;
    range.setStart(text, 0);
    range.setEnd(text, text.textContent!.trimEnd().length);
    return text.parentElement!.getBoundingClientRect().width - range.getBoundingClientRect().width;
  });
  expect(room).toBeGreaterThan(2);
}

/** A photo of a paper receipt, for the tests. */
async function drawReceipt(browser: Browser, customer = '') {
  const page = await browser.newPage({ viewport: { width: 600, height: 800 } });
  await page.setContent(`<body dir="rtl" style="margin:0;background:#8a7a66;font:28px sans-serif"><div style="background:#fff;margin:40px 70px;padding:30px;height:640px">
    <h2 style="text-align:center">صيدلية الاختبار</h2>${customer}<p>بانادول × 2 … 90 جنيه</p><p>فيتامين سي … 60 جنيه</p><hr><b>الإجمالي … 150 جنيه</b></div>`);
  const photo = await page.screenshot();
  await page.close();
  return photo;
}

/** The code screen's paste button fills the boxes from what was copied, and says so when nothing fits. */
async function pasteCode(page: Page, url: string, number: string) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(url);
  await page.getByTestId('phone-input').fill(number);
  await page.getByTestId('send-code').click();
  await page.evaluate(() => navigator.clipboard.writeText('مفيش أرقام'));
  await page.getByTestId('paste-code').click();
  await expect(page.getByText('مفيش كود منسوخ')).toBeVisible();
  await page.evaluate(() => navigator.clipboard.writeText('123456'));
  await page.getByTestId('paste-code').click();
  await expect(page.getByTestId('code-input')).toHaveValue('123456');
  await shot(page, 'paste-code');
}

/** What the admin does before someone's first sign-in: only a number the app knows gets a code. */
async function addAccount(role: 'shop' | 'courier', number: string, name: string, rest: Record<string, unknown> = {}) {
  const [zone] = await asServer('/rest/v1/zones?select=id&name=eq.حدائق الأهرام');
  await asServer('/rest/v1/account_invites', { method: 'POST', body: JSON.stringify({ role, phone: `2${number}`, name, zone_id: zone.id, approved: false, ...rest }) });
}

async function signIn(page: Page, url: string, number: string) {
  await page.goto(url);
  await page.getByTestId('phone-input').fill(number);
  await page.getByTestId('send-code').click();
  await page.getByTestId('code-input').fill('123456');
  await page.getByTestId('verify-code').click();
}

test('an updated app says what is new, once', async () => {
  await shop.goto(SHOP);
  await expect(shop.getByTestId('whats-new')).toContainText('التطبيق اتحدّث');
  await expect(shop.getByTestId('whats-new')).toContainText(RELEASES.find((r) => r.shop)!.shop![0]!);
  await expectRoomForLabel(shop, 'whats-new-ok');
  await expectRoomForLabel(shop, 'send-code');
  await shot(shop, 'whats-new');
  await shop.getByTestId('whats-new-ok').click();
  await expect(shop.getByTestId('whats-new')).toHaveCount(0);
  await shop.reload();
  await expect(shop.getByTestId('phone-input')).toBeVisible();
  await expect(shop.getByTestId('whats-new')).toHaveCount(0);
});

test("each app's picture moves on its sign-in screen", async ({ browser }) => {
  for (const [app, url] of [['shop', SHOP], ['courier', COURIER], ['admin', ADMIN_APP]] as const) {
    const page = await browser.newPage(phone);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    const moving = page.getByTestId('sign-in-logo-move');
    const at = async () => JSON.stringify(await moving.boundingBox());
    const first = await at();
    await expect.poll(at).not.toBe(first);
    if (app === 'courier') {
      // The turning spokes sit on the two wheels of the drawing, also with the screen read from the right.
      const room = (await page.getByTestId('sign-in-logo').boundingBox())!;
      const wheels = await Promise.all((await page.getByTestId('sign-in-logo-wheel').all()).map((w) => w.boundingBox()));
      const centres = wheels.map((w) => w!.x + w!.width / 2 - room.x).sort((a, b) => a - b);
      expect(centres).toHaveLength(2);
      expect(centres[0]).toBeCloseTo(17.5, 0);
      expect(centres[1]).toBeCloseTo(92.5, 0);
    }
    await shot(page, `sign-in-${app}`);
    await page.close();
  }
});

test('a number the app does not know gets no code, and hears nothing about other accounts', async () => {
  for (const [page, url, words] of [
    [shop, SHOP, 'انت مش متسجل بالرقم ده على تطبيق المحل.'],
    [courier, COURIER, 'انت مش متسجل بالرقم ده على تطبيق الطيار.'],
  ] as const) {
    await page.goto(url);
    await page.getByTestId('phone-input').fill('01099999999');
    await page.getByTestId('send-code').click();
    await expect(page.getByText(words)).toBeVisible();
    await expect(page.getByTestId('join-request')).toBeVisible();
    await expect(page.getByTestId('code-input')).toHaveCount(0);
  }
  // A courier's number in the shop app, and the other way round.
  await addAccount('courier', '01000000021', 'طيار');
  await addAccount('shop', '01000000022', 'محل');
  for (const [page, url, number] of [
    [shop, SHOP, '01000000021'],
    [courier, COURIER, '01000000022'],
  ] as const) {
    await page.goto(url);
    await page.getByTestId('phone-input').fill(number);
    await page.getByTestId('send-code').click();
    await expect(page.getByText('انت مش متسجل بالرقم ده على تطبيق')).toBeVisible();
    await expect(page.getByTestId('code-input')).toHaveCount(0);
  }
  await asServer('/rest/v1/account_invites?phone=in.(201000000021,201000000022)', { method: 'DELETE' });
});

test('who will not register now goes back to signing in, even with no network', async () => {
  await addAccount('shop', '01000000012', 'محل لسه');
  await signIn(shop, SHOP, '01000000012');
  await expect(shop.getByTestId('shop-name')).toBeVisible();
  await shot(shop, 'shop-register');
  await shop.context().setOffline(true);
  await shop.getByRole('button', { name: 'رجوع' }).click();
  await expect(shop.getByTestId('phone-input')).toBeVisible();
  await shop.context().setOffline(false);
  // It stays signed out when the app opens again.
  await shop.goto(SHOP);
  await expect(shop.getByTestId('phone-input')).toBeVisible();
  await asServer('/rest/v1/account_invites?phone=eq.201000000012', { method: 'DELETE' });
});

test('a shop and a courier register', async () => {
  await addAccount('shop', '01000000002', 'صيدلية');
  await signIn(shop, SHOP, '01000000002');
  await shop.getByTestId('shop-name').fill('صيدلية الاختبار');
  // The point is enough. What the shop types stays, and it can type nothing.
  await shop.getByTestId('shop-address').fill('شارع 3، عمارة 5');
  await shop.getByTestId('use-location').click();
  await expect(shop.getByText('اتحدد مكان المحل')).toBeVisible();
  await expect(shop.getByTestId('use-location')).toBeEnabled();
  await expect(shop.getByTestId('shop-address')).toHaveValue('شارع 3، عمارة 5');
  await shop.getByTestId('shop-address').fill('');
  await shop.getByTestId('zone-حدائق الأهرام').click();
  await expect(async () => {
    await shop.getByTestId('register-submit').click();
    await expect(shop.getByTestId('shop-status')).toBeVisible({ timeout: 3000 });
  }).toPass();
  await expect(shop.getByText('مستنيين تفعيل المحل')).toBeVisible();

  // The admin wrote the courier's name and plate: the first code opens their account.
  await addAccount('courier', '01000000011', 'محمود الطيار', { plate_number: 'م ط 123' });
  await signIn(courier, COURIER, '01000000011');
  await expect(courier.getByTestId('courier-status')).toBeVisible();
});

test('the admin accepts both, records their payments and asks for a delivery code', async () => {
  await admin.goto(`${ADMIN}/shops`);
  await admin.getByRole('link', { name: 'صيدلية الاختبار' }).click();
  await admin.getByRole('button', { name: 'فعّل المحل' }).click();
  await expect(admin.getByText('مفعّل', { exact: true })).toBeVisible();
  // Accepted but not paid: the shop reads why it cannot order yet.
  await expect(shop.getByText('المحل اتفعّل، ناقص الاشتراك')).toBeVisible({ timeout: 30_000 });
  await expect(shop.getByTestId('request-courier')).toHaveCount(0);
  await shot(shop, 'shop-unpaid');
  const record = admin.getByRole('button', { name: /سجّل/ });
  if (!(await admin.locator('input[name=amount]').isVisible())) await record.first().click();
  await admin.locator('form').filter({ has: admin.locator('input[name=amount]') }).getByRole('button', { name: /سجّل/ }).click();
  await expect(admin.getByText('2500 جنيه')).toBeVisible();
  await shot(admin, 'shop');

  // The launch: off during the trial, switched on from the settings before the new couriers are approved.
  // The switch is the super admin's: this admin is one only while pressing it, so the rest runs as before.
  const [{ id: adminId }] = await asServer('/rest/v1/profiles?role=eq.admin&select=id');
  await asServer('/rest/v1/admin_accounts', { method: 'POST', body: JSON.stringify({ user_id: adminId, is_super: true }) });
  await admin.goto(`${ADMIN}/settings`);
  await admin.getByRole('button', { name: 'فعّل حملة الانطلاق' }).click();
  await admin.getByRole('button', { name: 'أيوه، فعّلها' }).click();
  await expect(admin.getByRole('button', { name: 'وقّف الحملة' })).toBeVisible();
  await shot(admin, 'launch-campaign');
  await asServer(`/rest/v1/admin_accounts?user_id=eq.${adminId}`, { method: 'DELETE' });

  await admin.goto(`${ADMIN}/couriers`);
  await admin.getByRole('link', { name: 'محمود الطيار' }).click();
  await admin.getByRole('button', { name: 'وافق على الطيار' }).click();
  // A newly approved courier owes nothing for two weeks: no fee to record, and their app says until when.
  await expect(admin.getByText(/من غير رسوم لحد/)).toBeVisible();
  await expect(admin.locator('input[name=amount]')).toHaveCount(0);
  await expect(courier.getByTestId('fee-free')).toBeVisible({ timeout: 30_000 });
  await shot(admin, 'courier-free');
  await shot(courier, 'courier-free-app');
  await admin.goto(`${ADMIN}/couriers`);
  await expect(admin.getByText(/من غير رسوم لحد/)).toBeVisible();
  await shot(admin, 'couriers-free');
  // From here on their two weeks are over, and they pay by the day.
  const [{ id: courierId }] = await asServer(`/rest/v1/profiles?full_name=eq.${encodeURIComponent('محمود الطيار')}&select=id`);
  await asServer(`/rest/v1/couriers?id=eq.${courierId}`, { method: 'PATCH', body: JSON.stringify({ free_until: '2026-01-01' }) });
  await admin.getByRole('link', { name: 'محمود الطيار' }).click();
  await admin.locator('form').filter({ has: admin.locator('input[name=amount]') }).getByRole('button', { name: /سجّل/ }).click();
  await expect(admin.getByText('مدفوعة')).toBeVisible();

  await admin.goto(`${ADMIN}/settings`);
  await admin.getByRole('checkbox', { name: /كود التسليم/ }).check();
  await admin.locator('form').filter({ has: admin.locator('input[name=code]') }).getByRole('button', { name: 'احفظ' }).click();
  await expect(admin.getByText('اتحفظ، واشتغل من دلوقتي.')).toBeVisible();
  const auto = admin.locator('form').filter({ has: admin.locator('input[name=auto]') });
  await expect(auto.getByRole('checkbox', { name: /لأقرب طيار/ })).toBeChecked();
  await auto.getByLabel('متأخر لو محدش قبله بعد').fill('15');
  await auto.getByRole('button', { name: 'احفظ' }).click();
  await expect(auto.getByText('اتحفظ، واشتغل من دلوقتي.')).toBeVisible();
  await admin.reload();
  await expect(auto.getByLabel('متأخر لو محدش قبله بعد')).toHaveValue('15');
  await shot(admin, 'settings');
});

test('an order goes from the shop to the customer', async ({ browser }) => {
  // Neither app is reloaded: the approval shows by itself.
  // The admin added this courier, so the terms are asked before the first shift.
  await courier.getByTestId('toggle-shift').click();
  await expect(courier.getByText('دليفري الأوردر المتأخر ده بس', { exact: false })).toBeVisible();
  await shot(courier, 'courier-terms');
  await courier.getByTestId('accept-terms').click();
  await courier.getByTestId('toggle-shift').click();
  await expect(courier.getByTestId('shift-state')).toHaveText('إنت في الوردية');

  await shop.getByTestId('request-courier').click();
  await shop.getByTestId('customer-phone-input').fill('01234567890');
  await shop.getByTestId('address-input').fill('شارع 9، عمارة 12');
  // The customer's door, put on the map in full screen, is still there on the small map.
  await shop.getByTestId('map-expand').click();
  const wide = shop.getByTestId('map-full').frameLocator('iframe');
  await expect(wide.locator('.mk')).toHaveCount(1);
  await wide.locator('#map').click({ position: { x: 120, y: 420 } });
  await expect(wide.locator('.mk')).toHaveCount(2);
  await shot(shop, 'shop-map-full');
  await shop.getByTestId('map-full-done').click();
  await expect(shop.getByTestId('map-full')).toHaveCount(0);
  await expect(shop.getByTestId('dropoff-map').frameLocator('iframe').locator('.mk')).toHaveCount(2);
  await shot(shop, 'shop-request');
  // The fee is the database's, not the shop's to write. Zero says that the customer paid already.
  await expect(shop.getByTestId('fee-shown')).toContainText('30');
  await shop.getByTestId('order-value-input').fill('٠');
  await shop.getByTestId('request-submit').click();

  const accept = courier.getByTestId(/^accept-/);
  await expect(accept).toBeVisible();
  // The only free courier near the shop has it alone for now.
  await expect(courier.getByTestId('offer')).toBeVisible();
  await shot(courier, 'courier-offer');
  const id = (await accept.getAttribute('data-testid'))!.replace('accept-', '');
  await expect(courier.getByText('01234567890')).toHaveCount(0);
  // Until it is accepted: the area and how far it is from the shop, and not the address.
  await expect(courier.getByText(/ · حوالي [\d.]+ كم من المحل$/)).toBeVisible();
  await expect(courier.getByText(/شارع 9، عمارة 12/)).toHaveCount(0);
  await accept.click();
  // The map comes up on the whole screen, with the road to the shop under it.
  const full = courier.getByTestId('map-full');
  await expect(full.frameLocator('iframe').locator('.mk')).toHaveCount(2);
  await expect(full.getByTestId('map-directions')).toContainText('الطريق للمحل');
  await shot(courier, 'courier-pickup-map');
  await courier.getByTestId('map-full-done').click();
  await expect(full).toHaveCount(0);
  await expect(courier.getByText('01234567890')).toBeVisible();
  await expect(courier.getByText('شارع 9، عمارة 12')).toBeVisible();
  await expect(shop.getByText(/محمود الطيار/)).toBeVisible();
  // The courier sees the shop, the customer and themselves.
  const road = courier.getByTestId('order-map').frameLocator('iframe');
  await expect(road.locator('.mk')).toHaveCount(2);
  await expect(road.locator('.rider')).toHaveCount(1);
  await expect(road.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();
  await shot(courier, 'courier-order');

  const [order] = await asServer(`/rest/v1/orders?id=eq.${id}&select=track_token`);
  const customer = await browser.newPage();
  await customer.setViewportSize({ width: 390, height: 844 });
  await drawStreets(customer);
  await serveLeaflet(customer);
  const street = customer.waitForRequest(/tile\.openstreetmap\.org/);
  await customer.goto(`${TRACK}/t/${order.track_token}`);
  await expect(customer.locator('#title')).toHaveText('الطيار رايح يستلم طلبك');
  // The map's server must be told which site asks, and never the customer's link.
  expect((await (await street).allHeaders()).referer).toBe(`${TRACK}/`);
  await customer.getByRole('button', { name: 'الخريطة على الشاشة كلها' }).click();
  await expect(customer.locator('#mapbox')).toHaveCSS('position', 'fixed');
  await shot(customer, 'customer-map-full');
  await customer.goBack();
  await expect(customer.locator('#mapbox')).toHaveCSS('position', 'relative');
  const code = await customer.locator('#code').innerText();
  expect(code).toMatch(/^\d{4}$/);
  await expect(customer.locator('#codeCard')).toBeVisible();
  await expect(shop.getByTestId(`code-${id}`)).toContainText(code);
  // When it should arrive. No routing service is asked in the tests, so this is the database's own estimate.
  await expect(customer.locator('#etaTime')).toHaveText(/^هيوصلك خلال/);
  await expect(shop.getByTestId(`eta-${id}`)).toHaveText([/^الطيار هيوصل المحل خلال/, /^هيوصل للعميل خلال/]);
  // The customer's message opens in WhatsApp, on their number, with the code and the link.
  await shop.context().route(/wa\.me/, (r) => r.fulfill({ contentType: 'text/html', body: 'WhatsApp' }));
  const [chat] = await Promise.all([shop.context().waitForEvent('page'), shop.getByTestId(`share-${id}`).click()]);
  await chat.waitForURL(/wa\.me/);
  const message = new URL(chat.url());
  expect(message.pathname).toBe('/201234567890');
  expect(message.searchParams.get('text')).toContain(`كود التسليم: *${code}*`);
  expect(message.searchParams.get('text')).toContain(`/t/${order.track_token}`);
  await chat.close();
  await shot(shop, 'shop-order');
  await shot(customer, 'customer');

  await shop.getByRole('button', { name: /الطيار فين/ }).first().click();
  await expect(shop.getByTestId('track-map').frameLocator('iframe').locator('.rider')).toHaveCount(1);
  await expect(shop.getByText(/^هيوصل للعميل خلال/).last()).toBeVisible();
  await expect(shop.getByTestId('order-steps').last()).toBeVisible();
  await expect(customer.locator('#bead')).toBeVisible();
  await shot(shop, 'shop-track');
  await shop.goBack();
  await admin.goto(`${ADMIN}/map`);
  await expect(admin.locator('.pin-courier')).toHaveText('محمود');
  await shot(admin, 'map');
  await admin.getByRole('button', { name: 'الشاشة كلها' }).click();
  await expect(admin.locator('.map-frame')).toHaveCSS('position', 'fixed');
  await shot(admin, 'map-full');
  await admin.keyboard.press('Escape');
  await expect(admin.locator('.map-frame')).toHaveCSS('position', 'relative');

  // The receipt: the courier photographs it, and everyone on the order can open it.
  await expect(courier.getByTestId('advance-order')).toContainText('استلمت من غير ريسيت');
  await courier.getByTestId('advance-order').scrollIntoViewIfNeeded();
  await shot(courier, 'courier-receipt');
  await expect(customer.locator('#receiptCard')).toBeHidden();
  const receipt = courier.waitForEvent('filechooser');
  await courier.getByTestId('receipt').click();
  await (await receipt).setFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: await drawReceipt(browser) });
  await expect(courier.getByTestId('receipt-done')).toBeVisible();
  await expect(courier.getByTestId('advance-order')).toContainText('استلمت الأوردر من المحل');
  await courier.getByTestId('receipt-done').scrollIntoViewIfNeeded();
  await shot(courier, 'courier-receipt-done');
  await expect(shop.getByTestId(`receipt-${id}`)).toBeVisible();
  await shop.getByTestId(`receipt-${id}`).scrollIntoViewIfNeeded();
  await shot(shop, 'shop-order-receipt');
  await shop.getByTestId(`receipt-${id}`).click();
  await expect(shop.getByRole('button', { name: 'كبّرها في المتصفح' })).toBeVisible();
  await expect(shop.getByTestId('receipt-photo')).toBeVisible();
  // The photo fades in over the screen behind it.
  await shop.waitForTimeout(500);
  await shot(shop, 'shop-receipt');
  await shop.getByTestId('receipt-done').click();
  await expect(customer.locator('#receiptCard')).toBeVisible();
  expect(await customer.locator('#receiptPhoto').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await shot(customer, 'customer-receipt');
  await admin.goto(`${ADMIN}/orders`);
  await shot(admin, 'orders-receipt');
  const opened = await admin.request.get(`${ADMIN}${await admin.getByRole('link', { name: 'صورة الريسيت' }).getAttribute('href')}`);
  expect(opened.headers()['content-type']).toBe('image/png');
  // The address alone opens nothing.
  expect((await fetch(`${API_URL}/storage/v1/object/public/order-receipts/${id}/receipt`)).ok).toBe(false);
  expect((await fetch(`${API_URL}/functions/v1/order-receipt?t=${'0'.repeat(32)}`)).status).toBe(404);
  // Nor does calling for a road by hand.
  expect(await (await fetch(`${API_URL}/functions/v1/order-eta`, { method: 'POST', body: JSON.stringify({ id: randomUUID() }) })).json()).toEqual({ skipped: true });

  await courier.getByTestId('advance-order').click();
  await courier.getByTestId('delivery-code').fill(code === '0000' ? '1111' : '0000');
  await courier.getByTestId('advance-order').click();
  await expect(courier.getByText('الكود غلط. اسأل العميل عليه تاني.')).toBeVisible();
  await shot(courier, 'courier-code');
  // As an Arabic keyboard types it.
  await courier.getByTestId('delivery-code').fill(code.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!));
  await courier.getByTestId('advance-order').click();
  await expect(courier.getByTestId('day-summary')).toContainText('وصّلت 1 أوردر');
  // The delivered order stays a moment on the shop's screen, then leaves the list. Looked at first:
  // the customer's page asks again only every 10 seconds.
  await expect(shop.getByTestId(`delivered-${id}`)).toBeVisible();
  await shot(shop, 'shop-delivered');
  await expect(shop.getByTestId(`delivered-${id}`)).toHaveCount(0);
  await expect(customer.locator('#title')).toHaveText('طلبك وصل');
  await expect(customer.locator('#arrived')).toBeVisible();
  await shot(customer, 'customer-arrived');
  // Without a code to give, nothing on the page talks about one.
  await expect(customer.locator('#codeCard')).toBeHidden();
  await expect(customer.locator('#riderCard')).toBeHidden();
  // The customer rates the courier, and thinks again.
  await expect(customer.locator('#rateAverage')).toContainText('لسه من غير تقييمات');
  await customer.getByRole('button', { name: '3 من 5' }).click();
  await expect(customer.locator('#rateAverage')).toContainText('3 من 5 (تقييم واحد)');
  await customer.getByRole('button', { name: '5 من 5' }).click();
  await expect(customer.locator('#rateAverage')).toContainText('5 من 5 (تقييم واحد)');
  await shot(customer, 'customer-rating');
  await customer.reload();
  await expect(customer.getByRole('button', { name: '5 من 5' })).toHaveAttribute('aria-pressed', 'true');
  await customer.close();
});

test('the admin sees a courier on shift without an order, and hears when the position stops', async ({ browser }) => {
  await admin.goto(`${ADMIN}/couriers`);
  await admin.getByRole('link', { name: 'محمود الطيار' }).click();
  await expect(admin.getByRole('link', { name: 'شوفه على الخريطة' })).toBeVisible();
  await expect(admin.getByText('مكانه مش واصل')).toHaveCount(0);
  await shot(admin, 'courier-place');
  await admin.getByRole('link', { name: 'شوفه على الخريطة' }).click();
  await expect(admin).toHaveURL(/\/map\?courier=/);
  await expect(admin.locator('.pin-courier.pin-free')).toBeInViewport();
  await shot(admin, 'map-courier');

  // The phone goes silent for ten minutes.
  await courier.context().setOffline(true);
  const [{ id }] = await asServer('/rest/v1/profiles?full_name=eq.محمود الطيار&select=id');
  await asServer(`/rest/v1/courier_locations?courier_id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ updated_at: new Date(Date.now() - 600_000).toISOString() }) });
  await admin.goto(ADMIN);
  const silent = admin.getByRole('region', { name: /مكانهم مش واصل/ });
  await expect(silent).toContainText('محمود الطيار');
  await expect(silent).toContainText('آخر مكان وصل من 10 دقايق');
  await shot(admin, 'silent-courier');

  const context = await browser.newContext({ ...phone, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
  await drawStreets(context);
  const app = await context.newPage();
  await app.goto(ADMIN_APP);
  await app.getByTestId('email-input').fill('admin@example.test');
  await app.getByTestId('password-input').fill(password);
  await app.getByTestId('sign-in').click();
  await app.getByTestId('silent-courier').click();
  await expect(app.getByText('في الوردية ومكانه مش واصل. كلّمه يفتح التطبيق.')).toBeVisible();
  await expect(app.getByTestId('courier-place').frameLocator('iframe').getByText('محمود')).toBeVisible();
  await shot(app, 'admin-app-courier-place');
  await context.close();

  await courier.context().setOffline(false);
  await asServer(`/rest/v1/courier_locations?courier_id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ updated_at: new Date().toISOString() }) });
  await admin.goto(ADMIN);
  await expect(admin.getByRole('heading', { name: 'الرئيسية' })).toBeVisible();
  await expect(silent).toHaveCount(0);
});

test('the shop sees the month, rates the courier and complains, and the admin answers', async () => {
  await shop.getByRole('tab', { name: /الأوردرات/ }).click();
  await expect(shop.getByTestId(/^month-/)).toContainText('30');
  // A figure opens what it counted: a month, and today's count on the home tab.
  await shop.getByTestId(/^month-/).click();
  await expect(shop.getByTestId('history-all')).toBeVisible();
  await expect(shop.getByTestId(/^month-/)).toHaveCount(0);
  await shop.getByTestId('history-all').click();
  await shop.getByRole('tab', { name: /الرئيسية/ }).click();
  await shop.getByTestId('stat-delivered').click();
  await expect(shop.getByTestId('history-all')).toBeVisible();
  await shop.getByTestId('history-all').click();
  await expect(shop.getByTestId(/^took-/)).toContainText('التوصيل خد');
  await shop.getByTestId(/^star-4-/).click();
  await expect(shop.getByTestId(/^star-4-/)).toHaveAttribute('aria-selected', 'true');
  await expect(shop.getByTestId(/^receipt-/)).toBeVisible();
  await expect(shop.getByTestId(/^courier-rating-/)).toContainText('5 من 5 (تقييم واحد)');
  await shot(shop, 'shop-history');

  await shop.getByTestId(/^complain-/).click();
  await shop.getByTestId('ticket-body').fill('الأوردر اتأخر نص ساعة');
  await shop.getByTestId('send-ticket').click();
  await expect(shop.getByTestId('ticket-sent')).toBeVisible();

  // The customer's stars and the shop's are apart.
  await admin.goto(`${ADMIN}/couriers`);
  await expect(admin.getByText('العملاء 5 من 5')).toBeVisible();
  await expect(admin.getByText('المحلات 4 من 5')).toBeVisible();
  await admin.getByRole('link', { name: 'محمود الطيار' }).click();
  await expect(admin.getByText('5 من 5 (تقييم واحد)')).toBeVisible();
  await expect(admin.getByRole('heading', { name: 'تقييمات العملاء' })).toBeVisible();
  await shot(admin, 'courier-ratings');

  await admin.goto(`${ADMIN}/support`);
  await expect(admin.getByText('الأوردر اتأخر نص ساعة')).toBeVisible();
  await expect(admin.getByText(/مع الطيار محمود الطيار/)).toBeVisible();
  await shot(admin, 'support');
  await admin.getByLabel('الرد').fill('حقك علينا، كلّمنا الطيار.');
  await admin.getByRole('button', { name: 'ابعت واقفل' }).click();
  await expect(admin.getByText('مفيش حاجة مستنية رد')).toBeVisible();
  await expect(shop.getByText('حقك علينا، كلّمنا الطيار.')).toBeVisible();
  await shot(shop, 'shop-support');

  await admin.goto(`${ADMIN}/couriers`);
  await expect(admin.getByText(/4 من 5/)).toBeVisible();

  await admin.goto(`${ADMIN}/reports/weekly`);
  await expect(admin.getByRole('cell', { name: 'محلات طلبت كل يوم' })).toBeVisible();
  await shot(admin, 'weekly');
  // A figure of the report opens the orders it counted.
  await admin.goto(`${ADMIN}/reports`);
  await admin.getByRole('link', { name: 'اتسلّم', exact: true }).click();
  await expect(admin).toHaveURL(/\/orders\?status=delivered&from=/);
  await expect(admin.getByRole('listitem').filter({ hasText: 'صيدلية الاختبار' }).first()).toBeVisible();

  // On a phone there is no side rail.
  await admin.setViewportSize({ width: 390, height: 844 });
  await admin.goto(ADMIN);
  await shot(admin, 'home-phone');
  await admin.getByRole('button', { name: 'المزيد' }).click();
  await admin.getByRole('link', { name: 'الشكاوى والدعم' }).click();
  await expect(admin.getByText('مفيش حاجة مستنية رد')).toBeVisible();
  await shot(admin, 'support-phone');
  await admin.goto(`${ADMIN}/settings?zone=new`);
  await shot(admin, 'settings-phone');
  await admin.setViewportSize({ width: 1280, height: 900 });
});

/** An order with money to collect, up to the customer's door. */
async function carryOrder(address: string, value: string, phone = '01234567890') {
  await shop.goto(SHOP);
  await shop.getByTestId('request-courier').click();
  await shop.getByTestId('customer-phone-input').fill(phone);
  await shop.getByTestId('address-input').fill(address);
  await shop.getByLabel(/^قيمة الأوردر/).fill(value);
  await shop.getByTestId('request-submit').click();
  await expect(shop.getByTestId('request-submit')).toHaveCount(0);
  // Orders of other tests may still wait for a courier.
  const [{ id }] = await asServer(`/rest/v1/orders?dropoff_address=eq.${encodeURIComponent(address)}&select=id`);
  await courier.getByTestId(`accept-${id}`).click();
  await courier.getByTestId('map-full-done').click();
  await courier.getByTestId('advance-order').click();
  await expect(courier.getByTestId('delivery-code')).toBeVisible();
  return id;
}

async function deliverOrder(id: string, paid?: 'cash' | 'wallet' | 'instapay') {
  const [{ code }] = await asServer(`/rest/v1/order_codes?order_id=eq.${id}&select=code`);
  if (paid) {
    await courier.getByTestId(`pay-${paid}`).click();
    await expect(courier.getByTestId(`pay-${paid}`)).toBeChecked();
  }
  await courier.getByTestId('delivery-code').fill(code);
  await courier.getByTestId('advance-order').click();
  await expect(courier.getByTestId('advance-order')).toHaveCount(0);
}

test('an employee joins the shop, orders a courier, and is removed', async () => {
  await shop.goto(SHOP);
  await shop.getByRole('tab', { name: /حسابي/ }).click();
  await shop.getByTestId('open-team').click();
  await shop.getByTestId('staff-name').fill('سارة');
  await shop.getByTestId('staff-phone').fill('01000000003');
  await shop.getByTestId('staff-add').click();
  await expect(shop.getByText('لسه مدخلش')).toBeVisible();

  await signIn(employee, SHOP, '01000000003');
  await expect(employee.getByText('بتشتغل في صيدلية الاختبار؟')).toBeVisible();
  await shot(employee, 'employee-invite');
  // Someone with a shop of their own only marks where it is: the app writes what is near.
  await employee.getByTestId('use-location').click();
  await expect(employee.getByTestId('shop-address')).toHaveValue(/^قريب من ./);
  await shot(employee, 'register-located');
  await employee.getByTestId('join-shop').click();
  await employee.getByTestId('request-courier').click();
  await employee.getByTestId('customer-phone-input').fill('01234567891');
  await employee.getByTestId('address-input').fill('شارع 20، عمارة 1');
  await employee.getByTestId('order-value-input').fill('0');
  await employee.getByTestId('request-submit').click();
  await expect(shop.getByText('شغال معاك')).toBeVisible();
  await shot(shop, 'shop-team');
  await shop.goto(SHOP);
  await expect(shop.getByText(/شارع 20/)).toBeVisible();

  await employee.getByRole('tab', { name: /حسابي/ }).click();
  await expect(employee.getByTestId('leave-shop')).toBeVisible();
  await employee.getByTestId('app-version').click();
  // What changed, for the last ten updates.
  await expect(employee.getByTestId(/^release-\d+$/)).toHaveCount(10);
  await expect(employee.getByTestId('open-subscription')).toHaveCount(0);
  await expect(employee.getByTestId('open-team')).toHaveCount(0);
  await shot(employee, 'employee-account');
  // The look can be picked by hand on the bar: the app remembers it through a restart, and can go back to
  // automatic. Every tab has the bar, so this starts afresh, where only the first one is there.
  await employee.goto(SHOP);
  await employee.getByTestId('look-dark').click();
  await expect.poll(() => employee.evaluate(() => localStorage.getItem('mashaweer-scheme'))).toBe('dark');
  await employee.goto(SHOP);
  await expect(employee.getByTestId('look-dark')).toBeChecked();
  await shot(employee, 'look-dark');
  await employee.getByTestId('look-auto').click();
  await expect.poll(() => employee.evaluate(() => localStorage.getItem('mashaweer-scheme'))).toBe('auto');
  await employee.goto(SHOP);
  await expect(employee.getByTestId('look-auto')).toBeChecked();
  // And the language: English reads left to right, and Arabic comes back.
  await employee.getByTestId('lang-en').click();
  await expect(employee.getByRole('tab', { name: /Home/ })).toBeVisible();
  await expect.poll(() => employee.evaluate(() => document.documentElement.dir)).toBe('ltr');
  await shot(employee, 'english');
  await employee.getByTestId('lang-ar').click();
  await expect(employee.getByRole('tab', { name: /الرئيسية/ })).toBeVisible();

  await admin.goto(`${ADMIN}/shops`);
  await admin.getByRole('link', { name: 'صيدلية الاختبار' }).click();
  await expect(admin.getByText('بيستخدم التطبيق')).toBeVisible();
  await expect(admin.locator('dt:has-text("عملاء في الدفتر") + dd')).toHaveText('2');
  await shot(admin, 'shop-staff');

  await shop.getByRole('tab', { name: /حسابي/ }).click();
  await shop.getByTestId('open-team').click();
  await shop.getByTestId(/^staff-remove-201/).click();
  await shop.getByTestId('staff-remove-confirm').click();
  await expect(shop.getByText('شغال معاك')).toHaveCount(0);
  // The employee's app notices by itself.
  await expect(employee.getByTestId('shop-name')).toBeVisible();
  await expect(employee.getByTestId('join-shop')).toHaveCount(0);
});

test('the address writes itself: suggestions, a saved customer, and the customer who sends their location', async ({ browser }) => {
  await shop.context().route(/wa\.me/, (r) => r.fulfill({ contentType: 'text/html', body: 'WhatsApp' }));
  await shop.goto(SHOP);
  await shop.getByTestId('request-courier').click();
  const map = shop.getByTestId('dropoff-map').frameLocator('iframe');

  // Half a number lists who it could be, right under it. An address may be long.
  const [saved] = await asServer('/rest/v1/shop_customers?phone=eq.%2B201234567890&select=id');
  await asServer(`/rest/v1/shop_customers?id=eq.${saved.id}`, { method: 'PATCH', body: JSON.stringify({ name: 'منى عبد الرحمن' }) });
  await shop.goto(SHOP);
  await shop.getByTestId('request-courier').click();
  await shop.getByTestId('customer-phone-input').fill('012345');
  await expect(shop.getByTestId('customer-+201234567890')).toContainText('منى عبد الرحمن');
  const phoneBox = (await shop.getByTestId('customer-phone-input').boundingBox())!;
  const nameBox = (await shop.getByTestId('customer-name-input').boundingBox())!;
  const listBox = (await shop.getByTestId('customer-suggestions').boundingBox())!;
  expect(listBox.y).toBeGreaterThan(phoneBox.y);
  expect(listBox.y).toBeLessThan(nameBox.y);
  await shot(shop, 'customer-list');

  // A saved number brings its address and pin, and takes them away again.
  await shop.getByTestId('customer-phone-input').fill('01234567890');
  await expect(shop.getByTestId('customer-known')).toBeVisible();
  await expect(shop.getByTestId('address-input')).toHaveValue('شارع 9، عمارة 12');
  await expect(map.locator('.mk')).toHaveCount(2);
  await shot(shop, 'address-known');
  await shop.getByTestId('customer-phone-input').fill('01234567892');
  await expect(shop.getByTestId('address-input')).toHaveValue('');
  await expect(map.locator('.mk')).toHaveCount(1);

  await shop.getByTestId('address-input').pressSequentially('جاردي');
  await expect(shop.getByTestId('place-0')).toContainText('شارع جاردينيا');
  await shot(shop, 'address-suggestions');
  await shop.getByTestId('place-0').click();
  await expect(shop.getByTestId('address-input')).toHaveValue('شارع جاردينيا، ');
  await expect(shop.getByTestId('place-suggestions')).toHaveCount(0);
  await shop.getByTestId('address-input').pressSequentially('عمارة 7');
  // The words put a pin on the street. Taken off, it stays off until the address is another one.
  await expect(shop.getByTestId('pin-guess')).toContainText('شارع جاردينيا');
  await expect(map.locator('.mk')).toHaveCount(2);
  await shop.getByTestId('pin-guess').scrollIntoViewIfNeeded();
  await shot(shop, 'address-guess');
  await shop.getByTestId('pin-remove').click();
  await expect(map.locator('.mk')).toHaveCount(1);
  await shop.getByTestId('address-input').fill('عمارة لا يعرفها أحد');
  await expect(shop.getByTestId('pin-not-found')).toBeVisible();
  await shop.getByTestId('address-input').fill('شارع 9، عمارة 7');
  await expect(shop.getByTestId('pin-guess')).toContainText('شارع 9');
  await shop.getByTestId('pin-right').click();
  await expect(shop.getByTestId('pin-guess')).toHaveCount(0);
  await expect(map.locator('.mk')).toHaveCount(2);
  await shop.getByTestId('pin-remove').click();
  await shop.getByTestId('address-input').fill('شارع جاردينيا، عمارة 7');

  const popup = shop.context().waitForEvent('page');
  await shop.getByTestId('ask-location').click();
  const chat = await popup;
  await chat.waitForURL(/wa\.me/);
  const text = new URL(chat.url()).searchParams.get('text')!;
  expect(chat.url()).toContain('201234567892');
  await chat.close();
  await expect(shop.getByTestId('location-waiting')).toBeVisible();
  await shot(shop, 'address-waiting');
  // The order doesn't wait for the customer.
  await shop.getByTestId('order-value-input').fill('0');
  await shop.getByTestId('request-submit').click();
  await expect(shop.getByTestId('request-submit')).toHaveCount(0);
  await expect(shop.getByText(/عمارة 7/)).toBeVisible();

  const home = await browser.newContext({ ...phone, locale: 'ar-EG', geolocation: { latitude: 29.9712, longitude: 31.0921, accuracy: 12 } });
  await drawStreets(home);
  await serveLeaflet(home);
  const customer = await home.newPage();
  customer.on('pageerror', (e) => errors.push(e.message));
  await customer.goto(`${TRACK}/l/${text.match(/\/l\/([0-9a-f]{32})/)![1]}`);
  await expect(customer.locator('#sub')).toContainText('صيدلية الاختبار');
  await shot(customer, 'location-ask');
  await customer.getByRole('button', { name: 'شارك موقعي' }).click();
  await expect(customer.locator('#map .mk')).toHaveCount(1);
  await shot(customer, 'location-map');
  await customer.getByRole('button', { name: 'ابعت المكان ده' }).click();
  await expect(customer.locator('#title')).toHaveText('وصل، شكرًا!');
  await shot(customer, 'location-done');
  await customer.reload();
  await expect(customer.locator('#title')).toHaveText('وصل، شكرًا!');

  // It reached the order, and next time the form knows it. The orders on the road are sorted by
  // their delivery time, so this one is found by its address and not by its place in the list.
  const [sent] = await asServer(`/rest/v1/orders?dropoff_address=eq.${encodeURIComponent('شارع جاردينيا، عمارة 7')}&select=id`);
  await shop.getByTestId(`track-${sent.id}`).click();
  await expect(shop.getByTestId('track-map').frameLocator('iframe').locator('.mk')).toHaveCount(2);
  await shop.goto(SHOP);
  await shop.getByTestId('request-courier').click();
  await shop.getByTestId('customer-phone-input').fill('01234567892');
  await expect(shop.getByTestId('address-input')).toHaveValue('شارع جاردينيا، عمارة 7');
  await expect(map.locator('.mk')).toHaveCount(2);

  // While the form is open the pin arrives by itself. This customer's phone refuses to say where it is.
  await shop.getByTestId('customer-phone-input').fill('01234567893');
  await shop.getByTestId('order-value-input').fill('0');
  await shop.getByTestId('request-submit').click();
  await expect(shop.getByText('أو حط مكان العميل على الخريطة')).toBeVisible();
  const second = shop.context().waitForEvent('page');
  await shop.getByTestId('ask-location').click();
  const again = await second;
  await again.waitForURL(/wa\.me/);
  const link = new URL(again.url()).searchParams.get('text')!.match(/\/l\/([0-9a-f]{32})/)![1];
  await again.close();
  await home.clearPermissions();
  await customer.goto(`${TRACK}/l/${link}`);
  await customer.getByRole('button', { name: 'شارك موقعي' }).click();
  await expect(customer.locator('#error')).toBeVisible();
  await expect(customer.locator('#send')).toBeDisabled();
  await customer.locator('#map').click({ position: { x: 180, y: 200 } });
  await shot(customer, 'location-by-hand');
  await customer.getByRole('button', { name: 'ابعت المكان ده' }).click();
  await expect(customer.locator('#title')).toHaveText('وصل، شكرًا!');
  await expect(shop.getByTestId('location-arrived')).toBeVisible({ timeout: 15000 });
  await expect(map.locator('.mk')).toHaveCount(2);
  await shot(shop, 'address-arrived');
  await home.close();
  // The pin is enough: the address says what is near it.
  await expect(shop.getByTestId('address-input')).toHaveValue('');
  await shop.getByTestId('request-submit').click();
  await expect(shop.getByTestId('request-submit')).toHaveCount(0);
  await expect(shop.getByText(/قريب من|المكان متحدد على الخريطة/).first()).toBeVisible();
  await shot(shop, 'address-from-pin');
  // Two of the three on the road; one stays.
  for (const left of [2, 1]) {
    await shop.goto(SHOP);
    // The newest are at the bottom: they have the most time left.
    await shop.getByRole('button', { name: 'إلغاء' }).last().click();
    await expect(shop.getByRole('button', { name: 'إلغاء' })).toHaveCount(left);
  }
});

test('a photo of the receipt writes the customer in the order', async ({ browser }) => {
  // The model runs on our own server. Here the test answers for it, unless server/receipt-reader is
  // running against this database with READER_KEY=e2e-reader (REAL_READER=1).
  const asReader = async (name: string, body: object) => {
    const res = await fetch(`${API_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY!, 'content-type': 'application/json' }, body: JSON.stringify({ p_key: 'e2e-reader', ...body }) });
    if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  };
  await shop.goto(SHOP);
  await shop.getByTestId('request-courier').click();
  await expect(shop.getByTestId('customer-phone-input')).toBeVisible();
  await expect(shop.getByTestId('read-receipt')).toHaveCount(0);
  await asServer('/rest/v1/receipt_readers', { method: 'POST', body: JSON.stringify({ key_hash: createHash('sha256').update('e2e-reader').digest('hex') }) });
  expect(await asReader('take_receipt', {})).toEqual([]);

  await shop.goto(SHOP);
  await shop.getByTestId('request-courier').click();
  const photo = await drawReceipt(browser, '<p>العميل: سارة محمود<br>موبايل: 01234567894</p><p>العنوان: 111 شارع جاردينيا<br>الدور 5 شقة 2</p>');
  const chooser = shop.waitForEvent('filechooser');
  await shop.getByTestId('read-receipt').click();
  await (await chooser).setFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: photo });
  await expect(shop.getByTestId('receipt-reading')).toBeVisible();
  await shot(shop, 'receipt-reading');
  if (!process.env.REAL_READER) {
    let waiting: { id: string; photo: string }[] = [];
    await expect.poll(async () => (waiting = await asReader('take_receipt', {})).length).toBe(1);
    expect(Buffer.from(waiting[0]!.photo, 'base64').equals(photo)).toBe(true);
    // The mobile and the sum come first, and are in the form while the rest is still being read.
    await asReader('note_receipt', { p_id: waiting[0]!.id, p_words: 'موبايل 01234567894\nالصافي 150.00' });
    await expect(shop.getByTestId('customer-phone-input')).toHaveValue('01234567894');
    await expect(shop.getByTestId('order-value-input')).toHaveValue('150');
    await expect(shop.getByTestId('receipt-found')).toContainText('لسه بنقرا الاسم والعنوان');
    await asReader('finish_receipt', { p_id: waiting[0]!.id, p_words: '# صيدلية الاختبار\nالعميل: سارة محمود\nموبايل: 01234567894\nالعنوان: 111 شارع جاردينيا\nالدور 5 شقة 2\nبانادول × 2 … 90 جنيه\nالإجمالي … 150 جنيه' });
  }
  await expect(shop.getByTestId('receipt-found')).toBeVisible({ timeout: 120_000 });
  await expect(shop.getByTestId('address-input')).toHaveValue('111 شارع جاردينيا، الدور 5 شقة 2');
  await expect(shop.getByTestId('customer-phone-input')).toHaveValue('01234567894');
  await expect(shop.getByTestId('customer-name-input')).toHaveValue('سارة محمود');
  await expect(shop.getByTestId('order-value-input')).toHaveValue('150');
  await expect(shop.getByTestId('receipt-found')).toContainText('الإجمالي 150 جنيه');
  await expect(shop.getByTestId('pin-guess')).toContainText('شارع جاردينيا');
  await shot(shop, 'receipt-read');

  // What the shop writes itself stays, and the receipt's address is there to take.
  await shop.getByTestId('address-input').fill('شارع 9');
  await expect(shop.getByTestId('receipt-found')).toContainText('111 شارع جاردينيا');
  await shop.getByTestId('use-receipt-address').click();
  await expect(shop.getByTestId('address-input')).toHaveValue('111 شارع جاردينيا، الدور 5 شقة 2');
  await shop.goto(SHOP);
});

test('the admin draws a zone', async () => {
  await admin.goto(`${ADMIN}/settings?zone=new`);
  await admin.getByLabel('اسم المنطقة').fill('الهرم');
  const map = admin.getByRole('region', { name: 'خريطة حدود المنطقة' });
  await expect(map.locator('.leaflet-control-zoom')).toBeVisible();
  for (const [x, y] of [[150, 100], [450, 100], [300, 300]] as const) await map.click({ position: { x, y } });
  await expect(admin.getByText('3 نقطة.')).toBeVisible();
  await shot(admin, 'zone');
  await admin.getByRole('button', { name: 'احفظ المنطقة' }).click();
  const row = admin.getByRole('listitem').filter({ hasText: 'الهرم' }).filter({ hasText: '0 محل' });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText('من غير حدود');
});

test('the admin adds, edits and deletes', async ({ browser }) => {
  // A courier who never opened the app.
  await admin.goto(`${ADMIN}/couriers`);
  await admin.getByRole('link', { name: 'ضيف طيار' }).click();
  await admin.getByLabel('اسم الطيار').fill('كريم الجديد');
  await admin.getByLabel('رقم الموبايل').fill('01000000013');
  await admin.getByLabel('الإيميل (اختياري)').fill('Karim@Example.test');
  await admin.getByLabel('رقم لوحة الموتوسيكل').fill('ك ر 7');
  await admin.getByLabel('المنطقة').selectOption({ index: 1 });
  await shot(admin, 'add-courier');
  await admin.getByRole('button', { name: 'ضيف الطيار' }).click();
  await expect(admin.locator('#waiting')).toContainText('كريم الجديد');
  await shot(admin, 'couriers');

  const first = await browser.newPage(phone);
  await pasteCode(first, COURIER, '01000000013');
  await first.getByTestId('verify-code').click();
  await expect(first.getByTestId('toggle-shift')).toBeVisible();

  // Their number changes: the old phone is signed out and the new number opens the same account.
  await admin.goto(`${ADMIN}/couriers`);
  await expect(admin.locator('#waiting')).toHaveCount(0);
  await admin.getByRole('link', { name: 'كريم الجديد' }).click();
  await expect(admin.getByRole('heading', { name: 'كريم الجديد', level: 1 })).toBeVisible();
  await admin.getByRole('link', { name: 'عدّل' }).click();
  await expect(admin.getByLabel('الإيميل (اختياري)')).toHaveValue('karim@example.test');
  await admin.getByLabel('اسم الطيار').fill('كريم سعيد');
  await admin.getByLabel('رقم الموبايل').fill('01000000014');
  await admin.getByRole('button', { name: 'احفظ' }).click();
  await expect(admin.getByRole('heading', { name: 'كريم سعيد' })).toBeVisible();
  await shot(admin, 'courier');
  await first.close();
  const next = await browser.newPage(phone);
  await signIn(next, COURIER, '01000000014');
  await expect(next.getByTestId('toggle-shift')).toBeVisible();
  await next.close();

  // A payment recorded by mistake, once their two free weeks are over.
  await expect(admin.getByText(/من غير رسوم لحد/)).toBeVisible();
  const [{ id: karim }] = await asServer(`/rest/v1/profiles?full_name=eq.${encodeURIComponent('كريم سعيد')}&select=id`);
  await asServer(`/rest/v1/couriers?id=eq.${karim}`, { method: 'PATCH', body: JSON.stringify({ free_until: '2026-01-01' }) });
  await admin.reload();
  await admin.locator('form').filter({ has: admin.locator('input[name=amount]') }).getByRole('button', { name: /سجّل/ }).click();
  await admin.getByRole('button', { name: /^امسح رسوم/ }).click();
  await admin.getByRole('button', { name: 'أيوه، امسح' }).click();
  await expect(admin.getByText('مفيش رسوم متسجّلة.')).toBeVisible();

  await admin.getByText('امسح الحساب نهائيًا').click();
  await admin.getByLabel(/للتأكيد/).fill('امسح');
  await admin.getByRole('button', { name: 'امسح الحساب', exact: true }).click();
  await admin.goto(`${ADMIN}/couriers`);
  await expect(admin.getByRole('link', { name: 'محمود الطيار' })).toBeVisible();
  await expect(admin.getByText(/كريم سعيد|حساب ممسوح/)).toHaveCount(0);

  // On a phone the rest of the sections open from one button.
  await admin.setViewportSize({ width: 390, height: 844 });
  await shot(admin, 'phone-couriers');
  await admin.getByRole('button', { name: 'المزيد' }).click();
  await shot(admin, 'phone-more');
  await expect(admin.getByRole('link', { name: 'صفحة الموقع' })).toHaveAttribute('href', 'https://mashaweer-landing.vercel.app');
  await admin.getByRole('link', { name: 'الإعدادات' }).click();
  await expect(admin.getByRole('heading', { name: 'الإعدادات' })).toBeVisible();
  await expect(admin.getByRole('dialog')).toHaveCount(0);
  await admin.setViewportSize({ width: 1280, height: 900 });
});

test('the admin adds, edits and deletes from the phone app', async ({ browser }) => {
  const app = await browser.newPage(phone);
  app.on('pageerror', (e) => errors.push(e.message));
  await drawStreets(app);
  await app.goto(ADMIN_APP);
  await app.getByTestId('email-input').fill('admin@example.test');
  await app.getByTestId('password-input').fill(password);
  await app.getByTestId('sign-in').click();
  // The side menu has every section of the dashboard.
  await app.getByRole('button', { name: 'القايمة' }).click();
  const menu = app.getByTestId('side-menu');
  for (const name of ['النهارده', 'الخريطة', 'الأوردرات', 'الشكاوى والدعم', 'السجل', 'الأمان', 'الإعدادات', 'المحلات', 'الطيارين', 'صفحة الموقع', 'المدفوعات', 'التقارير', 'خروج']) {
    await expect(menu.getByRole('button', { name, exact: true })).toBeVisible();
  }
  // On a phone of this height the whole menu is there without scrolling.
  expect(await app.getByTestId('side-menu-list').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  // The motorcycle under it keeps riding.
  const rider = app.getByTestId('menu-rider-moto');
  const at = async () => (await rider.boundingBox())!.x;
  const first = await at();
  await expect.poll(at).not.toBe(first);
  await app.waitForTimeout(400);
  await shot(app, 'app-menu');

  // «وريني على الخريطة» is pressed from the list under the map, and brings the map back into view.
  await app.goto(`${ADMIN_APP}/map`);
  // What is new in this version, so the screen has its whole height.
  await app.getByTestId('whats-new-ok').click();
  await app.setViewportSize({ width: 390, height: 640 });
  const show = app.getByRole('button', { name: 'وريني على الخريطة' }).last();
  await expect(show).toBeVisible();
  // Scrolled as a person does it, beside the map.
  await app.mouse.move(6, 300);
  await app.mouse.wheel(0, 3000);
  await expect(app.getByTestId('live-map')).not.toBeInViewport({ ratio: 0.9 });
  await show.click();
  await expect(app.getByTestId('live-map')).toBeInViewport({ ratio: 0.9 });
  await app.setViewportSize(phone.viewport);

  // A fresh page: the map above was moved to one place.
  await app.goto(`${ADMIN_APP}/map`);
  await app.getByTestId('map-expand').click();
  await expect(app.getByTestId('map-full').getByText('طيار في أوردر')).toBeVisible();
  await app.waitForTimeout(500);
  await shot(app, 'app-map-full');
  // A name on the map opens its page.
  await app.getByTestId('map-full').frameLocator('iframe').getByText('محمود', { exact: true }).click();
  await expect(app.getByTestId('map-full')).toHaveCount(0);
  await expect(app).toHaveURL(/\/courier\//);
  await expect(app.getByTestId('customer-rating')).toHaveText('5 من 5 (تقييم واحد)');
  await expect(app.getByText('أوردر من صيدلية الاختبار')).toBeVisible();
  await shot(app, 'app-courier');
  await app.getByRole('button', { name: 'إنهاء الوردية' }).click();
  await expect(app.getByRole('button', { name: 'أيوه، أنهي الوردية' })).toBeVisible();
  await app.waitForTimeout(500);
  await shot(app, 'app-end-shift');
  await app.getByRole('button', { name: 'لأ', exact: true }).click();

  await app.goto(`${ADMIN_APP}/accounts`);
  await app.getByRole('button', { name: 'ضيف محل' }).click();
  await app.getByLabel('اسم المحل').fill('مخبز الهرم');
  await app.getByLabel('موبايل صاحب المحل').fill('01000000015');
  await app.getByRole('radio', { name: /الهرم/ }).click();
  await shot(app, 'app-add-shop');
  await app.getByRole('button', { name: 'ضيف المحل' }).click();
  await expect(app.getByText('مستنيين أول دخول')).toBeVisible();
  await shot(app, 'app-accounts');
  await app.getByText('مخبز الهرم').click();
  await app.getByRole('button', { name: 'أيوه، امسح' }).click();
  await expect(app.getByText('مخبز الهرم')).toHaveCount(0);

  await app.getByText('صيدلية الاختبار').click();
  await app.getByRole('button', { name: 'عدّل' }).click();
  await app.getByLabel('اسم المحل').fill('صيدلية الاختبار الجديدة');
  await shot(app, 'app-edit-shop');
  await app.getByRole('button', { name: 'احفظ' }).click();
  await expect(app.getByRole('heading', { name: 'صيدلية الاختبار الجديدة' })).toBeVisible();
  await shot(app, 'app-shop');
  // The two subscriptions have different prices: the one with Relay is not saved before its amount is typed.
  await app.getByRole('button', { name: 'سجّل اشتراك' }).click();
  await app.getByTestId('plan-relay').click();
  await shot(app, 'app-plan');
  await app.getByTestId('save-subscription').click();
  await expect(app.getByText('كمّل المبلغ والتواريخ.')).toBeVisible();
  await app.close();
});

test('every section of the dashboard opens from the phone app’s side menu', async ({ browser }) => {
  const context = await browser.newContext({ ...phone, locale: 'ar-EG', timezoneId: 'Africa/Cairo', hasTouch: true });
  await drawStreets(context);
  const app = await context.newPage();
  app.on('pageerror', (e) => errors.push(e.message));
  await app.goto(ADMIN_APP);
  await app.getByTestId('email-input').fill('admin@example.test');
  await app.getByTestId('password-input').fill(password);
  await app.getByTestId('sign-in').click();
  await expect(app.getByRole('heading', { name: 'النهارده' })).toBeVisible();
  // What is new in this version, so the screen has its whole height.
  await app.getByRole('button', { name: 'تمام', exact: true }).click();
  const open = async (name: string, heading: string = name) => {
    // The tabs stay drawn under one another in the browser, each with its button in the same place:
    // a press there reaches the one on top.
    const button = (await app.getByRole('button', { name: 'القايمة' }).first().boundingBox())!;
    await app.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
    await app.getByTestId('side-menu').getByRole('button', { name, exact: true }).click();
    await expect(app.getByTestId('side-menu')).toHaveCount(0);
    await expect(app.getByRole('heading', { name: heading }).filter({ visible: true }).first()).toBeVisible();
  };

  // Swiping up and down in the menu moves the menu only, never the screen behind it.
  await app.setViewportSize({ width: 390, height: 480 });
  const behind = () =>
    app.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('*')]
        .filter((e) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.dataset.testid !== 'side-menu-list')
        .map((e) => e.scrollTop),
    );
  await app.mouse.move(195, 300);
  await app.mouse.wheel(0, 150);
  // As far as it goes, up to 150: how far that is depends on how long «النهارده» is.
  await expect.poll(async () => Math.max(0, ...(await behind()))).toBeGreaterThan(0);
  const before = await behind();
  await app.getByRole('button', { name: 'القايمة' }).click();
  await app.waitForTimeout(400);
  const list = app.getByTestId('side-menu-list');
  const box = (await list.boundingBox())!;
  const cdp = await context.newCDPSession(app);
  // A finger moving from one height to another: negative scrolls further down the list.
  const swipe = async (x: number, y: number, by: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y - by / 2 }] });
    for (let step = 1; step <= 10; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - by / 2 + (by * step) / 10 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await app.waitForTimeout(600);
  };
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const top = () => list.evaluate((e) => e.scrollTop);
  // Up to the end of the list and past it, then down to the top and past it.
  for (let i = 0; i < 5; i++) await swipe(x, y, -200);
  expect(await top()).toBeGreaterThan(100);
  expect(await behind()).toEqual(before);
  await shot(app, 'app-menu-scrolled');
  for (let i = 0; i < 6; i++) await swipe(x, y, 200);
  expect(await top()).toBe(0);
  expect(await behind()).toEqual(before);
  // The same with a mouse wheel, and nor does a swipe on the dimmed part beside the menu.
  await app.mouse.move(x, y);
  await app.mouse.wheel(0, 2000);
  await app.mouse.wheel(0, -4000);
  await app.waitForTimeout(600);
  await swipe(355, 250, 200);
  await swipe(355, 250, -200);
  expect(await behind()).toEqual(before);
  await app.getByTestId('close-menu').click({ position: { x: 35, y: 200 } });
  await expect(app.getByTestId('side-menu')).toHaveCount(0);
  await app.setViewportSize(phone.viewport);

  await open('المدفوعات');
  await expect(app.getByText('إجمالي اللي اتحصّل')).toBeVisible();
  await expect(app.getByText(/اشتراك محل/).first()).toBeVisible();
  await shot(app, 'app-payments');
  await app.getByRole('button', { name: 'فترة مخصوصة' }).click();
  await app.waitForTimeout(400);
  await shot(app, 'app-custom-range');
  await app.getByRole('button', { name: 'اعرض' }).click();

  const [{ id }] = await asServer('/rest/v1/profiles?full_name=eq.محمود الطيار&select=id');
  await asServer('/rest/v1/support_tickets', { method: 'POST', body: JSON.stringify({ user_id: id, kind: 'other', body: 'سؤال من الطيار' }) });
  await open('الشكاوى والدعم');
  const ticket = app.getByTestId('ticket').filter({ hasText: 'سؤال من الطيار' });
  await expect(ticket).toContainText('محمود الطيار');
  await ticket.getByLabel('الرد').fill('هنكلّمك حالا');
  await shot(app, 'app-support');
  await ticket.getByRole('button', { name: 'ابعت واقفل' }).click();
  await expect(ticket).toContainText('ردّك: هنكلّمك حالا');
  await expect(ticket.getByRole('button', { name: 'ابعت واقفل' })).toHaveCount(0);

  await open('السجل');
  await app.getByRole('tab', { name: 'كل الأحداث' }).click();
  await expect(app.getByTestId('log-item').first()).toBeVisible();
  await shot(app, 'app-logs');
  // The newest event may be the server's own, which belongs to no run of an app.
  await app.getByRole('button', { name: 'شوف عمل إيه قبلها' }).first().click();
  await expect(app.getByRole('heading', { name: 'الخطوات بالترتيب' })).toBeVisible();
  await shot(app, 'app-log-session');
  await app.getByRole('button', { name: 'رجوع' }).filter({ visible: true }).click();

  await open('الإعدادات');
  await expect(app.getByRole('heading', { name: 'توزيع الأوردرات' })).toBeVisible();
  await shot(app, 'app-settings');
  await app.getByRole('button', { name: 'احفظ التوزيع' }).click();
  await expect(app.getByText('اتحفظ، واشتغل من دلوقتي.')).toBeVisible();
  await app.getByRole('button', { name: 'احفظ اللي بيحصل لوحده' }).click();
  await expect(app.getByText('اتحفظ، واشتغل من دلوقتي.')).toHaveCount(2);
  await app.getByRole('button', { name: 'ضيف منطقة' }).click();
  await app.getByLabel('اسم المنطقة').fill('منطقة تجربة');
  const map = app.getByTestId('zone-map').frameLocator('iframe').locator('#map');
  for (const position of [{ x: 100, y: 100 }, { x: 250, y: 120 }, { x: 180, y: 250 }]) {
    await map.click({ position });
    await app.waitForTimeout(400);
  }
  await expect(app.getByText('3 نقطة.', { exact: false })).toBeVisible();
  await shot(app, 'app-zone');
  await app.getByRole('button', { name: 'احفظ المنطقة' }).click();
  await expect(app.getByText('منطقة تجربة')).toBeVisible();
  const saved = await asServer('/rest/v1/zones?name=eq.منطقة تجربة&select=boundary');
  expect(saved[0].boundary).toBeTruthy();
  await app.getByRole('button', { name: 'امسح المنطقة' }).first().click();
  await app.getByRole('button', { name: 'أيوه، امسح' }).click();
  await expect(app.getByText('منطقة تجربة')).toHaveCount(0);

  await open('الأمان');
  await expect(app.getByRole('heading', { name: 'سجل الإدارة' })).toBeVisible();
  await app.getByRole('button', { name: 'غيّر كلمة السر' }).click();
  await app.getByLabel('كلمة السر الجديدة').fill(password);
  await app.getByLabel('اكتبها تاني').fill(password);
  await app.getByRole('button', { name: 'احفظ', exact: true }).click();
  await expect(app.getByText('دي نفس كلمة السر القديمة.')).toBeVisible();
  await app.getByRole('button', { name: 'اقفل' }).last().click();
  // Two-step sign-in on and off again, so the later steps sign in as before.
  await app.getByRole('button', { name: 'شغّل الدخول بخطوتين' }).click();
  const secret = (await app.getByTestId('factor-secret').textContent())!.trim();
  await app.getByLabel('الكود').fill(totp(secret));
  await shot(app, 'app-two-step');
  await app.getByRole('button', { name: 'تأكيد' }).click();
  await expect(app.getByText('موبايل 1')).toBeVisible();
  await app.getByRole('button', { name: 'شيله' }).click();
  await app.getByRole('button', { name: 'أيوه، شيله' }).click();
  await expect(app.getByRole('button', { name: 'شغّل الدخول بخطوتين' })).toBeVisible();
  await shot(app, 'app-security');

  await open('الطيارين', 'الحسابات');
  await expect(app.getByRole('button', { name: 'ضيف طيار' })).toBeVisible();
  await open('المحلات', 'الحسابات');
  await expect(app.getByRole('button', { name: 'ضيف محل' })).toBeVisible();
  await open('الأوردرات');
  await open('التقارير');
  // The campaign's weekly numbers, and back.
  await app.getByRole('button', { name: 'أرقام الأسبوع' }).click();
  await expect(app.getByTestId('weekly-shops')).toBeVisible();
  await shot(app, 'app-weekly');
  await app.getByRole('button', { name: 'رجوع' }).click();
  // The report leaves as an Excel file, from the app and from the dashboard.
  const [fromApp] = await Promise.all([app.waitForEvent('download'), app.getByRole('button', { name: 'تصدير إكسل' }).click()]);
  expect(fromApp.suggestedFilename()).toContain('.xlsx');
  await open('النهارده');
  // A figure opens what it counted, and the list goes back to the latest orders.
  await app.getByRole('button', { name: /اتسلّموا النهارده/ }).click();
  const all = app.getByRole('button', { name: 'اعرض آخر الأوردرات' });
  await expect(all).toBeVisible();
  await all.click();
  await expect(all).toHaveCount(0);
  await context.close();

  // Turning two-step sign-in on ends the other sessions that never gave a code: the dashboard signs in again.
  await admin.goto(`${ADMIN}/login`);
  await admin.locator('input[name=email]').fill('admin@example.test');
  await admin.locator('input[name=password]').fill(password);
  await admin.getByRole('button', { name: 'دخول' }).click();
  await expect(admin.getByRole('heading', { name: 'الرئيسية' })).toBeVisible();
  await admin.goto(`${ADMIN}/reports`);
  const [fromDashboard] = await Promise.all([admin.waitForEvent('download'), admin.getByRole('link', { name: 'تصدير إكسل' }).click()]);
  expect(fromDashboard.suggestedFilename()).toContain('.xlsx');
  expect(readFileSync(await fromDashboard.path()).subarray(0, 2).toString()).toBe('PK');
});

test('someone asks to join on the landing page and the admin accepts', async ({ browser }) => {
  const page = await browser.newPage(phone);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${TRACK}/#join`);
  const form = page.locator('#join-form');
  await form.getByRole('button', { name: 'ابعت الطلب' }).click();
  await expect(form.getByRole('alert')).toContainText('اكتب الاسم');
  await form.getByText('طيار', { exact: true }).click();
  await form.getByLabel('اسمك').fill('سامي');
  await form.getByLabel('رقم الموبايل').fill('123');
  await form.getByRole('button', { name: 'ابعت الطلب' }).click();
  await expect(form.getByRole('alert')).toContainText('رقم موبايل');
  await form.getByLabel('رقم الموبايل').fill('٠١٠ ٠٠٠٠ ٠٠١٦');
  await form.getByLabel('المنطقة').fill('الهرم');
  // A courier sends the motorcycle's number and their ID; the licence is their choice.
  await form.getByRole('button', { name: 'ابعت الطلب' }).click();
  await expect(form.getByRole('alert')).toContainText('لوحة الموتوسيكل');
  await form.getByLabel('رقم لوحة الموتوسيكل').fill('س ص ع 123');
  await form.getByRole('button', { name: 'ابعت الطلب' }).click();
  await expect(form.getByRole('alert')).toContainText('صورة البطاقة');
  await form.getByLabel('صورة البطاقة').setInputFiles({ name: 'id.png', mimeType: 'image/png', buffer: await drawReceipt(browser) });
  await form.getByRole('button', { name: 'ابعت الطلب' }).click();
  await expect(form.getByRole('alert')).toContainText('الشروط');
  // Asking for the tick opens the terms.
  await expect(form.getByRole('listitem').filter({ hasText: 'بيتخصم منك 50%' })).toBeVisible();
  await form.getByRole('checkbox', { name: /موافق عليها/ }).check();
  await shot(page, 'landing');
  await form.getByRole('button', { name: 'ابعت الطلب' }).click();
  await expect(page.locator('#join-done')).toBeVisible();

  await admin.goto(ADMIN);
  const request = admin.locator('#signups li');
  await expect(request).toContainText('سامي');
  await shot(admin, 'signups');
  await request.getByRole('link', { name: 'اقبل' }).click();
  await expect(admin.getByLabel('رقم الموبايل')).toHaveValue('01000000016');
  await expect(admin.getByRole('checkbox')).not.toBeChecked();
  await expect(admin.getByLabel('رقم لوحة الموتوسيكل')).toHaveValue('س ص ع 123');
  await expect(admin.getByRole('img', { name: 'البطاقة' })).toBeVisible();
  await shot(admin, 'signup-papers');
  await admin.getByLabel('المنطقة').selectOption({ label: 'الهرم' });
  await admin.getByRole('button', { name: 'ضيف الطيار' }).click();
  await expect(admin.locator('#waiting')).toContainText('سامي');
  await admin.goto(ADMIN);
  await expect(admin.locator('#signups')).toHaveCount(0);

  // The download link never changes; what it downloads is the newest build.
  await page.goto(`${TRACK}/get/shop`);
  await expect(page.getByText('مفيش نسخة جاهزة دلوقتي')).toBeVisible();
  const apk = 'https://files.example.test/shop.apk';
  const release = (app: string) => ({ app, version: '2.0.0', build: 7, url: apk, size_bytes: 41_000_000 });
  await asServer('/rest/v1/app_releases', { method: 'POST', body: JSON.stringify([release('shop'), release('admin-mobile')]) });
  await page.route(apk, (r) => r.fulfill({ contentType: 'text/plain', body: 'the file' }));
  await page.goto(`${TRACK}/get/shop`);
  await page.waitForURL(apk);
  await page.goto(TRACK);
  await expect(page.locator('.release[data-app="shop"]')).toContainText('نسخة 2.0.0 (7)');
  await shot(page, 'landing-apps');
  await page.close();
  await admin.goto(`${ADMIN}/settings`);
  await expect(admin.locator('#apps').getByText('تطبيق الأدمن', { exact: true })).toBeVisible();
  await shot(admin, 'settings-apps');
});

test('a number without a test code gets it from the admin', async ({ browser }) => {
  const page = await browser.newPage(phone);
  page.on('pageerror', (e) => errors.push(e.message));
  await addAccount('shop', '01234567890', 'محل جديد');
  await page.goto(SHOP);
  await page.getByTestId('phone-input').fill('01234567890');
  await page.getByTestId('send-code').click();
  await expect(page.getByTestId('code-input')).toBeVisible();
  await shot(page, 'login-code');

  await admin.goto(ADMIN);
  const waiting = admin.locator('#logins li');
  await expect(waiting).toContainText('01234567890');
  await shot(admin, 'logins');
  const link = new URL((await waiting.getByRole('link', { name: 'ابعته واتساب' }).getAttribute('href'))!);
  expect(link.pathname).toBe('/201234567890');
  const code = /\d{6}/.exec(link.searchParams.get('text')!)![0];

  const app = await browser.newPage(phone);
  await app.goto(ADMIN_APP);
  await app.getByTestId('email-input').fill('admin@example.test');
  await app.getByTestId('password-input').fill(password);
  await app.getByTestId('sign-in').click();
  await expect(app.getByTestId('login-code')).toContainText(code);
  await shot(app, 'app-logins');
  await app.close();

  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('verify-code').click();
  await expect(page.getByTestId('shop-name')).toBeVisible();
  await page.close();
  await admin.goto(ADMIN);
  await expect(admin.getByRole('heading', { name: 'الرئيسية' })).toBeVisible();
  await expect(admin.locator('#logins')).toHaveCount(0);
});

test('someone signs in by sending a WhatsApp message, and the code by hand still works', async ({ browser }) => {
  await asServer('/rest/v1/app_settings?key=eq.whatsapp_login_number', { method: 'PATCH', body: JSON.stringify({ value: '201000000099' }) });
  const page = await browser.newPage(phone);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.open = (url) => ((window as unknown as { opened: string }).opened = String(url), null);
  });
  await addAccount('shop', '01234567892', 'محل واتساب');
  await page.goto(SHOP);
  await page.getByTestId('phone-input').fill('01234567892');
  await page.getByTestId('send-code').click();
  await expect(page.getByTestId('whatsapp-login')).toBeVisible();
  await expect(page.getByTestId('code-input')).toBeVisible();
  await shot(page, 'whatsapp-login');
  await page.getByTestId('whatsapp-login').click();
  const link = new URL(await page.evaluate(() => (window as unknown as { opened: string }).opened));
  expect(link.pathname).toBe('/201000000099');
  // The admin can still send the code by hand.
  await admin.goto(ADMIN);
  await expect(admin.locator('#logins li')).toContainText('01234567892');
  // What the webhook does once WhatsApp has delivered the message.
  const arrived = (from: string) => asServer('/rest/v1/rpc/confirm_whatsapp_login', { method: 'POST', body: JSON.stringify({ p_phone: from, p_text: link.searchParams.get('text') }) });
  expect(await arrived('201234567899')).toBe(false);
  expect(await arrived('201234567892')).toBe(true);
  await expect(page.getByTestId('shop-name')).toBeVisible();
  await page.close();
  await asServer('/rest/v1/app_settings?key=eq.whatsapp_login_number', { method: 'PATCH', body: JSON.stringify({ value: '' }) });
});

test('the shop adds a customer and edits them', async () => {
  await shop.goto(`${SHOP}/customers`);
  await shop.getByTestId('customer-add').click();
  await shop.getByTestId('customer-phone').fill('01234567777');
  await shop.getByTestId('customer-name').fill('هدى');
  await shop.getByTestId('customer-address').fill('شارع 3');
  await shop.getByTestId('customer-email').fill('Hoda@Example.test');
  await shop.getByTestId('customer-save').click();
  await expect(shop.getByTestId('book-+201234567777')).toContainText('هدى');
  await expect(shop.getByTestId('book-+201234567777')).toContainText('hoda@example.test');
  await shop.getByTestId('customer-edit-+201234567777').click();
  await shop.getByTestId('customer-name').fill('هدى محمود');
  await shot(shop, 'customer-edit');
  await shop.getByTestId('customer-save').click();
  await expect(shop.getByTestId('book-+201234567777')).toContainText('هدى محمود');
  await shot(shop, 'customers');
  // A new order for them comes with their email.
  await shop.goto(SHOP);
  await shop.getByTestId('request-courier').click();
  await shop.getByTestId('customer-phone-input').fill('01234567777');
  await expect(shop.getByTestId('customer-email-input')).toHaveValue('hoda@example.test');
});

test('the shop follows the money of its orders until it has it, and Relay confirms a transfer', async ({ browser }) => {
  // The courier's app asks for new orders every few seconds, and this one waits for three of them.
  test.setTimeout(120_000);
  // The orders before this one collected nothing.
  await shop.goto(SHOP);
  await expect(shop.getByTestId('request-courier')).toBeVisible();
  await expect(shop.getByTestId('open-cash')).toHaveCount(0);

  // The owner takes no wallets.
  await shop.getByRole('tab', { name: /حسابي/ }).click();
  await expect(shop.getByTestId('open-payments')).toContainText('كاش ومحفظة وإنستاباي');
  await shop.getByTestId('open-payments').click();
  await shop.getByTestId('accepts-cash-instapay').click();
  await expect(shop.getByTestId('accepts-saved')).toBeVisible();
  await expect(shop.getByTestId('accepts-cash-instapay')).toBeChecked();
  await shot(shop, 'payment-methods');
  await shop.reload();
  await expect(shop.getByTestId('accepts-cash-instapay')).toBeChecked();

  await courier.getByTestId('whats-new').getByRole('button').click();
  const first = await carryOrder('شارع 11، عمارة 3', '300');
  await expect(shop.getByTestId('open-cash')).toHaveCount(0);
  // This shop takes cash and InstaPay: the courier is asked, and cash has no photo to take.
  await expect(courier.getByTestId('pay-instapay')).toBeVisible();
  await expect(courier.getByTestId('pay-wallet')).toHaveCount(0);
  await expect(courier.getByTestId('transfer')).toHaveCount(0);
  await courier.getByTestId('delivery-code').fill('0000');
  await expect(courier.getByTestId('advance-order')).toBeDisabled();
  await courier.getByTestId('pay-instapay').scrollIntoViewIfNeeded();
  await shot(courier, 'pay-ask');
  await courier.getByTestId('pay-instapay').click();
  await expect(courier.getByTestId('transfer')).toBeVisible();
  await courier.getByTestId('pay-cash').click();
  await expect(courier.getByTestId('transfer')).toHaveCount(0);
  await shot(courier, 'pay-cash');
  await deliverOrder(first, 'cash');
  await expect(courier.getByTestId('cash-total')).toContainText('300');
  const second = await carryOrder('شارع 14، عمارة 8، الدور 2', '450.5');
  await deliverOrder(second, 'instapay');
  await expect(courier.getByTestId('cash-total')).toContainText('750.5');
  await courier.getByTestId('cash-total').scrollIntoViewIfNeeded();
  await shot(courier, 'cash-courier');

  // The shift can't end with the shop's money in hand, not even by signing out.
  await expect(courier.getByTestId('shift-hold')).toContainText('سلّم 750.5');
  await courier.getByTestId('toggle-shift').click();
  await expect(courier.getByText('مينفعش تنهي الوردية ومعاك فلوس محل', { exact: false })).toBeVisible();
  await courier.getByText('خروج', { exact: true }).click();
  await expect(courier.getByText('مينفعش تنهي الوردية ومعاك فلوس محل', { exact: false })).toBeVisible();
  await expect(courier.getByTestId('shift-state')).toHaveText('إنت في الوردية');
  await shot(courier, 'end-shift-held');

  // The shop forgot to confirm: the admin ends the shift, and the money stays on the courier.
  await admin.goto(`${ADMIN}/couriers`);
  // Holding cash, they are listed twice: in the cash panel and in the table.
  await admin.getByRole('table').getByRole('link', { name: 'محمود الطيار' }).click();
  await admin.getByRole('button', { name: 'إنهاء الوردية' }).click();
  await shot(admin, 'end-shift-admin');
  await admin.getByRole('button', { name: 'أيوه، أنهي الوردية' }).click();
  await expect(admin.getByRole('button', { name: /أنهي الوردية|إنهاء الوردية/ })).toHaveCount(0);
  await expect(courier.getByTestId('shift-state')).toHaveText('إنت خارج الوردية', { timeout: 20_000 });
  await expect(courier.getByTestId('cash-total')).toContainText('750.5');
  await courier.getByTestId('toggle-shift').click();
  await expect(courier.getByTestId('shift-state')).toHaveText('إنت في الوردية');

  await shop.goto(SHOP);
  await expect(shop.getByTestId('open-cash')).toContainText('فلوسك لسه برا: 750.5 جنيه');
  await shot(shop, 'cash-home');
  await shop.getByRole('tab', { name: /الأوردرات/ }).click();
  await expect(shop.getByTestId(`cash-line-${first}`)).toContainText('الفلوس مع الطيار: 300 جنيه');
  await shot(shop, 'cash-history');
  await shop.getByTestId(`cash-line-${first}`).click();

  // The courier brought the money of one order only.
  const receive = shop.getByTestId(/^cash-receive-/);
  await expect(receive).toContainText('750.5');
  await shot(shop, 'cash-shop');
  await shop.getByTestId(`cash-order-${second}`).click();
  await expect(receive).toContainText('300');
  await receive.click();
  await shop.waitForTimeout(500);
  await shot(shop, 'cash-confirm');
  await shop.getByTestId('ask-later').click();
  await expect(shop.getByTestId(`received-${first}`)).toHaveCount(0);
  await receive.click();
  await shop.getByTestId('ask-ok').click();
  await expect(shop.getByTestId(`received-${first}`)).toContainText('300');
  await expect(courier.getByTestId('cash-total')).toContainText('450.5', { timeout: 20_000 });

  // The customer transferred the other one: the courier sends the photo, and the shop does not find the money.
  const photo = await drawReceipt(browser);
  const send = async (button: string) => {
    const chooser = courier.waitForEvent('filechooser');
    await courier.getByTestId(button).click();
    await (await chooser).setFiles({ name: 'transfer.png', mimeType: 'image/png', buffer: photo });
  };
  await courier.getByTestId(/^owed-open-/).click();
  await expect(courier.getByTestId(`late-transfer-${first}`)).toHaveCount(0);
  await send(`late-transfer-${second}`);
  await expect(courier.getByTestId(`sent-${second}`)).toContainText('مستني تأكيد');
  await expect(courier.getByTestId('cash-total')).toHaveCount(0);
  await expect(shop.getByTestId(`transfer-${second}`)).toBeVisible({ timeout: 15_000 });
  await shot(shop, 'cash-transfer');
  await shop.getByTestId(`transfer-photo-${second}`).click();
  await expect(shop.getByRole('button', { name: 'كبّرها في المتصفح' })).toBeVisible();
  await shop.getByTestId('receipt-done').click();
  await shop.getByTestId(`transfer-no-${second}`).click();
  await shop.getByTestId('ask-ok').click();
  await expect(shop.getByTestId(`cash-order-${second}`)).toContainText('التحويل ما وصلش');
  await receive.click();
  await shop.getByTestId('ask-ok').click();
  await expect(shop.getByTestId('cash-clear')).toBeVisible();

  // Mashaweer alone has no Relay. The admin records the other subscription, from today.
  await shop.goto(`${SHOP}/relay`);
  await expect(shop.getByTestId('relay-unpaid')).toBeVisible();
  await expect(shop.getByTestId('relay-open')).toHaveCount(0);
  await shot(shop, 'relay-unpaid');
  await admin.goto(`${ADMIN}/shops`);
  await admin.getByRole('link', { name: 'صيدلية الاختبار' }).click();
  await expect(admin.getByRole('heading', { name: 'صيدلية الاختبار' })).toBeVisible();
  const amount = admin.locator('input[name=amount]');
  if (!(await amount.isVisible())) await admin.getByRole('button', { name: 'سجّل اشتراك' }).click();
  await expect(amount).toHaveValue('2500');
  await admin.getByRole('radio', { name: 'مشاوير مع Relay' }).check();
  await expect(amount).toHaveValue('');
  await amount.fill('3500');
  await admin.locator('input[name=starts_on]').fill(cairoToday());
  await shot(admin, 'subscription-plan');
  await admin.getByRole('button', { name: 'سجّل الاشتراك' }).click();
  await expect(admin.getByText('3500 جنيه')).toBeVisible();
  await shot(admin, 'subscriptions');
  await shop.goto(`${SHOP}/subscription`);
  await expect(shop.getByText('مشاوير مع Relay')).toBeVisible();
  await shot(shop, 'subscription');

  // Relay is linked: from here on the photo is enough. The test answers in its place.
  await shop.goto(`${SHOP}/relay`);
  const made = shop.waitForResponse((r) => r.url().endsWith('/rpc/make_relay_pairing') && r.request().method() === 'POST');
  await shop.getByTestId('relay-show-qr').click();
  const response = await made;
  const ticket = (await response.json()) as string;
  const url = new URL(response.url()).origin;
  const publishable = (await response.request().allHeaders()).apikey!;
  await expect(shop.getByTestId('relay-qr')).toBeVisible();
  await shot(shop, 'relay-qr');
  const ask = async (name: string, body: object) => {
    const res = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: publishable, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
    return res.json();
  };
  // What Relay's page does: ask whose ticket it is, and on the person's yes trade it for the key.
  expect(await ask('relay_pairing_info', { p_token: ticket })).toEqual([{ admin: false, shop_name: expect.stringContaining('صيدلية الاختبار') }]);
  const key = (await ask('relay_claim_pairing', { p_token: ticket })) as string;
  await expect(shop.getByTestId('relay-waiting')).toBeVisible();
  await expect(shop.getByTestId('relay-qr')).toHaveCount(0);
  const asRelay = (name: string, body: object) => ask(name, { p_key: key, ...body });
  expect(await asRelay('relay_transfers', {})).toEqual([]);
  const third = await carryOrder('شارع 17، عمارة 6', '200');
  await courier.getByTestId('pay-instapay').click();
  await courier.getByTestId('transfer').scrollIntoViewIfNeeded();
  await shot(courier, 'transfer-door');
  await send('transfer');
  await expect(courier.getByTestId('transfer-done')).toHaveText('صورة التحويل اتبعتت ✓');
  const [waiting] = await asRelay('relay_transfers', {});
  expect(waiting).toMatchObject({ id: third, amount_egp: 200 });
  const file = `${url}/functions/v1/relay-transfer?id=${third}`;
  const got = await fetch(file, { headers: { 'x-relay-key': key } });
  expect(Buffer.from(await got.arrayBuffer()).equals(photo)).toBe(true);
  expect((await fetch(file, { headers: { 'x-relay-key': '0'.repeat(64) } })).status).toBe(404);
  expect((await fetch(file)).status).toBe(404);
  expect(await asRelay('relay_transfer_result', { p_id: third, p_sent_at: waiting.sent_at, p_state: 'confirmed', p_amount: 200 })).toBe('confirmed');
  await expect(courier.getByTestId('transfer-done')).toHaveText('التحويل وصل المحل ✓', { timeout: 20_000 });
  await deliverOrder(third);
  await shop.goto(`${SHOP}/cash`);
  await expect(shop.getByTestId(`received-${third}`)).toContainText('أكّدها Relay');
  await expect(shop.getByTestId('cash-clear')).toBeVisible();
  await shot(shop, 'cash-relay');
  await expect(courier.getByTestId(/^(owed|sent)-/)).toHaveCount(0);
  await expect(courier.getByTestId('shift-hold')).toHaveCount(0);
  await shop.goto(`${SHOP}/relay`);
  await expect(shop.getByTestId('relay-on')).toBeVisible();
  await shot(shop, 'relay-on');
  await shop.goto(SHOP);
});

test('a courier with two customers\' orders works them one card at a time', async () => {
  // Another customer each time: nothing joins them.
  const one = await carryOrder('شارع 21، عمارة 1', '100', '01234567811');
  const two = await carryOrder('شارع 22، عمارة 2', '200', '01234567822');
  await expect(courier.getByTestId('orders-in-hand')).toHaveText('معاك أوردرين');
  // Only the one just accepted is open, and its button says what is missing.
  const advance = courier.getByTestId('advance-order');
  await expect(advance).toHaveCount(1);
  await expect(advance).toContainText('اختار طريقة الدفع الأول');
  await expect(advance).toBeDisabled();
  await courier.getByTestId(`order-head-${two}`).scrollIntoViewIfNeeded();
  await shot(courier, 'two-orders');

  await courier.getByTestId(`order-head-${one}`).click();
  await courier.getByTestId('pay-cash').click();
  await expect(courier.getByTestId('pay-cash')).toBeChecked();
  await expect(advance).toContainText('اكتب كود التسليم');
  const [{ code }] = await asServer(`/rest/v1/order_codes?order_id=eq.${one}&select=code`);
  await courier.getByTestId('delivery-code').fill(code);
  await expect(advance).toContainText('سلّمت الأوردر للعميل');
  // What was typed stays on the card while the other one is looked at.
  await courier.getByTestId(`order-head-${two}`).click();
  await courier.getByTestId(`order-head-${one}`).click();
  await expect(courier.getByTestId('delivery-code')).toHaveValue(code);
  await advance.click();
  await expect(courier.getByTestId(`order-card-${one}`)).toHaveCount(0);
  await deliverOrder(two, 'cash');

  await shop.goto(`${SHOP}/cash`);
  await shop.getByTestId(/^cash-receive-/).click();
  await shop.getByTestId('ask-ok').click();
  await expect(shop.getByTestId('cash-clear')).toBeVisible();
  await shop.goto(SHOP);
});

test('one customer\'s second order joins the first on one card, with one transfer', async ({ browser }) => {
  const phone = '01234567833';
  const request = async (address: string, value: string) => {
    await shop.getByTestId('request-courier').click();
    await shop.getByTestId('customer-phone-input').fill(phone);
    await shop.getByTestId('address-input').fill(address);
    await shop.getByLabel(/^قيمة الأوردر/).fill(value);
    await shop.getByTestId('request-submit').click();
    await expect(shop.getByTestId('request-submit')).toHaveCount(0);
    // Both go to the same address: the newest is the one just asked for.
    const [{ id }] = await asServer(`/rest/v1/orders?dropoff_address=eq.${encodeURIComponent(address)}&select=id&order=requested_at.desc&limit=1`);
    return id as string;
  };
  const one = await request('شارع 31، عمارة 1', '200');
  await courier.getByTestId(`accept-${one}`).click();
  await courier.getByTestId('map-full-done').click();
  // Not picked up yet: the next one for this customer is theirs without a press.
  const two = await request('شارع 31، عمارة 1', '145');
  await expect(courier.getByTestId('group-count')).toContainText('أوردرين من صيدلية الاختبار');
  await expect(courier.getByTestId('group-total')).toHaveText('345 جنيه');
  await expect(courier.getByTestId(`accept-${two}`)).toHaveCount(0);
  const advance = courier.getByTestId('advance-group');
  await expect(advance).toContainText('استلمت الأوردرين من المحل');
  await courier.getByTestId('group-count').scrollIntoViewIfNeeded();
  await shot(courier, 'group-pickup');
  await advance.click();

  await expect(advance).toContainText('اختار طريقة الدفع الأول');
  await courier.getByTestId('pay-instapay').click();
  await expect(advance).toContainText('اكتب كود التسليم');
  const chooser = courier.waitForEvent('filechooser');
  await courier.getByTestId('transfer').click();
  await (await chooser).setFiles({ name: 'transfer.png', mimeType: 'image/png', buffer: await drawReceipt(browser) });
  await expect(courier.getByTestId('transfer-done')).toBeVisible();
  const codeOf = async (id: string) => (await asServer(`/rest/v1/order_codes?order_id=eq.${id}&select=code`))[0].code as string;
  await courier.getByTestId('delivery-code-1').fill(await codeOf(one));
  await expect(advance).toContainText('سلّمت أوردر 1 بس');
  await courier.getByTestId('delivery-code-2').fill(await codeOf(two));
  await expect(advance).toContainText('سلّمت الأوردرين للعميل');
  await advance.scrollIntoViewIfNeeded();
  await shot(courier, 'group-ready');
  await advance.click();
  await expect(courier.getByTestId('order-group')).toHaveCount(0);
  await expect(courier.getByTestId('advance-order')).toHaveCount(0);

  await shop.goto(`${SHOP}/cash`);
  await expect(shop.getByTestId('transfer-orders')).toHaveText('أوردرين في تحويل واحد');
  await shot(shop, 'group-shop-cash');
  await shop.getByTestId(/^transfer-ok-/).click();
  await shop.getByTestId('ask-ok').click();
  await expect(shop.getByTestId('cash-clear')).toBeVisible();
  await shop.goto(SHOP);
});

test('an order with only an address takes the customer from the courier’s photo of the receipt', async ({ browser }) => {
  // A reader of its own: the test answers for the model (see server/receipt-reader).
  const key = 'e2e-courier-reader';
  const asReader = async (name: string, body: object) => {
    const res = await fetch(`${API_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY!, 'content-type': 'application/json' }, body: JSON.stringify({ p_key: key, ...body }) });
    if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  };
  await asServer('/rest/v1/receipt_readers', { method: 'POST', body: JSON.stringify({ key_hash: createHash('sha256').update(key).digest('hex') }) });
  // Nothing left waiting by the earlier tests.
  while ((await asReader('take_receipt', {})).length) continue;

  await shop.goto(SHOP);
  await shop.getByTestId('request-courier').click();
  await shop.getByTestId('address-input').fill('شارع 40');
  await shot(shop, 'shop-address-only');
  await shop.getByTestId('request-submit').click();
  await expect(shop.getByTestId('request-submit')).toHaveCount(0);
  const [{ id }] = await asServer(`/rest/v1/orders?dropoff_address=eq.${encodeURIComponent('شارع 40')}&select=id`);
  await courier.getByTestId(`accept-${id}`).click();
  await courier.getByTestId('map-full-done').click();
  await expect(courier.getByTestId(`value-unknown-${id}`)).toBeVisible();

  const chooser = courier.waitForEvent('filechooser');
  await courier.getByTestId('receipt').click();
  const photo = await drawReceipt(browser, '<p>العميل: منى علي<br>موبايل: 01234567855</p><p>العنوان: 111 شارع جاردينيا<br>الدور 5 شقة 2</p>');
  await (await chooser).setFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: photo });
  await expect(courier.getByTestId(`receipt-note-${id}`)).toContainText('بنقرا العنوان');
  let waiting: { id: string }[] = [];
  await expect.poll(async () => (waiting = await asReader('take_receipt', {})).length).toBe(1);
  await asReader('finish_receipt', { p_id: waiting[0]!.id, p_words: '# صيدلية الاختبار\nالعميل: منى علي\nموبايل: 01234567855\nالعنوان: 111 شارع جاردينيا\nالدور 5 شقة 2\nالإجمالي … 150 جنيه' });

  await expect(courier.getByTestId(`receipt-note-${id}`)).toContainText('اتحدّث من الريسيت', { timeout: 30_000 });
  await expect(courier.getByText('111 شارع جاردينيا، الدور 5 شقة 2').first()).toBeVisible();
  await expect(courier.getByTestId(`shop-wrote-${id}`)).toContainText('شارع 40');
  await expect(courier.getByTestId(`value-unknown-${id}`)).toHaveCount(0);
  await courier.getByTestId(`receipt-note-${id}`).scrollIntoViewIfNeeded();
  await shot(courier, 'courier-receipt-filled');
  // The shop sees it without reloading.
  await expect(shop.getByText('111 شارع جاردينيا، الدور 5 شقة 2').first()).toBeVisible({ timeout: 30_000 });
  await expect(shop.getByText(/منى علي/).first()).toBeVisible();
  await shot(shop, 'shop-receipt-filled');
  const [saved] = await asServer(`/rest/v1/orders?id=eq.${id}&select=dropoff_address,order_value_egp,order_contacts(customer_name,customer_phone)`);
  expect(saved.dropoff_address).toBe('111 شارع جاردينيا، الدور 5 شقة 2');
  expect(Number(saved.order_value_egp)).toBe(150);
  expect([saved.order_contacts].flat()[0]).toEqual({ customer_name: 'منى علي', customer_phone: '+201234567855' });

  // Handed back to nobody: the next test needs a courier with empty hands.
  await shop.getByRole('button', { name: 'إلغاء' }).last().click();
  await expect(courier.getByTestId('advance-order')).toHaveCount(0, { timeout: 30_000 });
});

test('a restaurant’s order that was late with the courier leaves a deduction owed to the restaurant', async () => {
  // The shop by its owner's number: earlier tests rename it.
  const [{ id: ownerId }] = await asServer('/rest/v1/profiles?phone=eq.%2B201000000002&select=id');
  const [{ id: shopId }] = await asServer(`/rest/v1/shops?owner_id=eq.${ownerId}&select=id`);
  const restaurant = (on: boolean) => asServer(`/rest/v1/shops?id=eq.${shopId}`, { method: 'PATCH', body: JSON.stringify({ is_restaurant: on }) });
  await restaurant(true);
  const id = await carryOrder('شارع 41، عمارة 1', '0', '01234567841');
  // Picked up 40 minutes ago: the terms give the courier 35.
  await asServer(`/rest/v1/orders?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ picked_up_at: new Date(Date.now() - 40 * 60_000).toISOString() }) });
  await deliverOrder(id);
  await expect(courier.getByTestId(`late-cut-${shopId}`)).toContainText('15', { timeout: 30_000 });
  await courier.getByTestId(`late-cut-${shopId}`).scrollIntoViewIfNeeded();
  await shot(courier, 'courier-late-cut');

  await shop.goto(SHOP);
  await expect(shop.getByTestId('open-cash').first()).toBeVisible();
  await shop.goto(`${SHOP}/cash`);
  await expect(shop.getByTestId(`late-cut-order-${id}`)).toContainText('15');
  await shot(shop, 'shop-late-cut');
  await shop.getByTestId(/^cash-receive-/).first().click();
  await shop.getByTestId('ask-ok').click();
  await expect(shop.getByTestId(`late-cut-order-${id}`)).toHaveCount(0);
  await expect(courier.getByTestId(`late-cut-${shopId}`)).toHaveCount(0, { timeout: 30_000 });
  // The admin sees the late order too.
  await admin.goto(ADMIN);
  await expect(admin.getByTestId('late-orders')).toContainText('15');
  await restaurant(false);
  await shop.goto(SHOP);
});

test('a courier asks for their account to be erased, and it is', async () => {
  await courier.getByTestId('toggle-shift').click();
  await courier.getByTestId('open-support').click();
  await courier.getByTestId('erase-account').click();
  await courier.getByTestId('erase-confirm').click();
  await expect(courier.getByText('طلب مسح الحساب وصل')).toBeVisible();

  await admin.goto(`${ADMIN}/support`);
  await admin.getByText('امسح الحساب نهائيًا').click();
  await admin.getByLabel(/للتأكيد/).fill('امسح');
  await shot(admin, 'erase');
  await admin.getByRole('button', { name: 'امسح الحساب', exact: true }).click();
  await expect(admin.getByText('مفيش حاجة مستنية رد')).toBeVisible();
  await admin.goto(`${ADMIN}/couriers`);
  await expect(admin.getByText('محمود الطيار')).toHaveCount(0);
  // An erased account is out of the lists; its orders stay as numbers.
  await expect(admin.getByText('حساب ممسوح')).toHaveCount(0);
  const left = await asServer('/rest/v1/profiles?phone=eq.%2B201000000011&select=id');
  expect(left).toEqual([]);
});

/** The six digits an authenticator app shows for this secret, `steps` half-minutes from now. */
function totp(secret: string, steps = 0) {
  const bits = [...secret].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + steps));
  const mac = createHmac('sha1', key).update(time).digest();
  return String((mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

test('an admin who forgot the password sets a new one, and two-step sign-in still asks for its code', async ({ browser }) => {
  const email = 'forgetful@example.test';
  const user = await asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, password: randomUUID(), email_confirm: true }) });
  await asServer(`/rest/v1/profiles?id=eq.${user.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  const context = await browser.newContext({ locale: 'ar-EG' });
  contexts.push(context);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));

  let read = 0;
  async function openEmailedLink() {
    await page.goto(`${ADMIN}/login`);
    await page.getByRole('link', { name: 'نسيت كلمة السر؟' }).click();
    await expect(page.getByRole('heading', { name: 'نسيت كلمة السر' })).toBeVisible();
    await page.getByLabel('الإيميل').fill(email);
    await page.getByRole('button', { name: 'ابعت اللينك' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    let link = '';
    await expect(async () => {
      const { messages } = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=to:${email}`)).json();
      expect(messages.length).toBe(read + 1);
      const { HTML } = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${messages[0].ID}`)).json();
      link = HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
    }).toPass();
    read += 1;
    return link;
  }
  async function choose(password: string) {
    await page.getByLabel('كلمة السر الجديدة').fill(password);
    await page.getByLabel('اكتبها تاني').fill(password);
  }
  const home = page.getByRole('heading', { name: 'الرئيسية' });

  const link = await openEmailedLink();
  await page.goto(link);
  await expect(page.getByLabel('كلمة السر الحالية')).toHaveCount(0);
  await choose('short');
  await page.getByRole('button', { name: 'احفظ وادخل' }).click();
  await expect(home).toHaveCount(0);
  const password = randomUUID();
  await choose(password);
  await shot(page, 'password');
  await page.getByRole('button', { name: 'احفظ وادخل' }).click();
  await expect(home).toBeVisible();

  // The link works once.
  await context.clearCookies();
  await page.goto(link);
  await expect(page).toHaveURL(/\/(forgot|login)/);
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel('الإيميل').fill(email);
  await page.getByLabel('كلمة السر', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(home).toBeVisible();

  // Signed in with the password, changing it asks for it again.
  await page.goto(`${ADMIN}/password`);
  await page.getByLabel('كلمة السر الحالية').fill(randomUUID());
  await choose(randomUUID());
  await page.getByRole('button', { name: 'احفظ وادخل' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'كلمة السر الحالية غلط' })).toBeVisible();

  await page.goto(`${ADMIN}/security`);
  await page.getByRole('button', { name: 'شغّل الدخول بخطوتين' }).click();
  const secret = (await page.locator('.factor-secret').textContent())!.trim();
  await page.getByLabel('الكود').fill(totp(secret));
  await page.getByRole('button', { name: 'تأكيد' }).click();
  await expect(page.getByText('شغّال: الدخول من الموقع')).toBeVisible();

  await context.clearCookies();
  await page.goto(await openEmailedLink());
  await expect(page.getByLabel('الكود من تطبيق الأكواد')).toBeVisible();
  // Leaving without the code does not open the dashboard.
  await page.getByRole('link', { name: 'من غير تغيير' }).click();
  await expect(page.getByRole('heading', { name: 'كود الدخول' })).toBeVisible();
  await page.goto(`${ADMIN}/password`);
  // Nor does sending the form without its code field change the password.
  await page.getByLabel('الكود من تطبيق الأكواد').evaluate((input) => input.remove());
  await choose(randomUUID());
  await page.getByRole('button', { name: 'احفظ وادخل' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'ما اتغيرتش' })).toBeVisible();
  await page.goto(`${ADMIN}/password`);
  await choose(randomUUID());
  await page.getByLabel('الكود من تطبيق الأكواد').fill('000000');
  await page.getByRole('button', { name: 'احفظ وادخل' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'الكود غلط' })).toBeVisible();
  await choose(randomUUID());
  // A code works once: the next one is accepted a little early.
  await page.getByLabel('الكود من تطبيق الأكواد').fill(totp(secret, 1));
  await page.getByRole('button', { name: 'احفظ وادخل' }).click();
  await expect(home).toBeVisible();
});

test('no page crashed along the way', () => {
  expect(errors).toEqual([]);
});
