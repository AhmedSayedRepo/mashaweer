import { createHmac, randomUUID } from 'node:crypto';
import { type BrowserContext, type Page, expect, test } from '@playwright/test';

const SHOP = 'http://127.0.0.1:4601';
const COURIER = 'http://127.0.0.1:4602';
const ADMIN = 'http://127.0.0.1:4603';
const TRACK = 'http://127.0.0.1:4604';
const { API_URL, SECRET_KEY } = process.env as Record<string, string>;

/** Calls Supabase as the server itself: only to make the first admin and to read what a person would get by WhatsApp. */
async function asServer(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { apikey: SECRET_KEY!, 'content-type': 'application/json', prefer: 'return=representation', ...init.headers } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

const phone = { viewport: { width: 390, height: 844 }, permissions: ['geolocation'] };
const errors: string[] = [];
let shop: Page, courier: Page, admin: Page, employee: Page;
const contexts: BrowserContext[] = [];

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser }) => {
  async function open(options: Parameters<typeof browser.newContext>[0]) {
    const context = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', ...options });
    // The street map is a picture from the internet; the tests don't need it.
    await context.route(/tile\.openstreetmap\.org/, (r) => r.abort());
    contexts.push(context);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  }
  const password = randomUUID();
  const user = await asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: 'admin@example.test', password, email_confirm: true }) });
  await asServer(`/rest/v1/profiles?id=eq.${user.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  shop = await open({ ...phone, geolocation: { latitude: 29.976, longitude: 31.085 } });
  employee = await open({ ...phone, geolocation: { latitude: 29.976, longitude: 31.085 } });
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
  await expect(shop.getByTestId('whats-new')).toContainText('ضيف موظفين');
  await expectRoomForLabel(shop, 'whats-new-ok');
  await expectRoomForLabel(shop, 'send-code');
  await shot(shop, 'whats-new');
  await shop.getByTestId('whats-new-ok').click();
  await expect(shop.getByTestId('whats-new')).toHaveCount(0);
  await shop.reload();
  await expect(shop.getByTestId('phone-input')).toBeVisible();
  await expect(shop.getByTestId('whats-new')).toHaveCount(0);
});

test('a shop and a courier register', async () => {
  await signIn(shop, SHOP, '01000000002');
  await shop.getByTestId('shop-name').fill('صيدلية الاختبار');
  await shop.getByTestId('shop-address').fill('شارع 3، عمارة 5');
  await shop.getByTestId('use-location').click();
  await shop.getByTestId('zone-حدائق الأهرام').click();
  await expect(async () => {
    await shop.getByTestId('register-submit').click();
    await expect(shop.getByTestId('shop-status')).toBeVisible({ timeout: 3000 });
  }).toPass();
  await expect(shop.getByText('مستنيين تفعيل المحل')).toBeVisible();

  await signIn(courier, COURIER, '01000000011');
  await courier.getByTestId('name-input').fill('محمود الطيار');
  await courier.getByTestId('plate-input').fill('م ط 123');
  await courier.getByTestId('zone-حدائق الأهرام').click();
  await courier.getByTestId('register-submit').click();
  await expect(courier.getByTestId('courier-status')).toBeVisible();
});

test('the admin accepts both, records their payments and asks for a delivery code', async () => {
  await admin.goto(`${ADMIN}/shops`);
  await admin.getByRole('link', { name: 'صيدلية الاختبار' }).click();
  await admin.getByRole('button', { name: 'فعّل المحل' }).click();
  await expect(admin.getByText('مفعّل', { exact: true })).toBeVisible();
  const record = admin.getByRole('button', { name: /سجّل/ });
  if (!(await admin.locator('input[name=amount]').isVisible())) await record.first().click();
  await admin.locator('form').filter({ has: admin.locator('input[name=amount]') }).getByRole('button', { name: /سجّل/ }).click();
  await expect(admin.getByText('2500 جنيه')).toBeVisible();
  await shot(admin, 'shop');

  await admin.goto(`${ADMIN}/couriers`);
  await admin.getByRole('link', { name: 'محمود الطيار' }).click();
  await admin.getByRole('button', { name: 'وافق على الطيار' }).click();
  await admin.locator('form').filter({ has: admin.locator('input[name=amount]') }).getByRole('button', { name: /سجّل/ }).click();
  await expect(admin.getByText('مدفوعة')).toBeVisible();

  await admin.goto(`${ADMIN}/settings`);
  await admin.getByRole('checkbox', { name: /كود التسليم/ }).check();
  await admin.getByRole('button', { name: 'احفظ' }).click();
  await expect(admin.getByText('اتحفظ، واشتغل من دلوقتي.')).toBeVisible();
  await shot(admin, 'settings');
});

test('an order goes from the shop to the customer', async ({ browser }) => {
  // Neither app is reloaded: the approval shows by itself.
  await courier.getByTestId('toggle-shift').click();
  await expect(courier.getByTestId('shift-state')).toHaveText('إنت في الوردية');

  await shop.getByTestId('request-courier').click();
  await shop.getByTestId('customer-phone-input').fill('01234567890');
  await shop.getByTestId('address-input').fill('شارع 9، عمارة 12');
  await shop.getByTestId('fee-input').fill('30');
  await shop.getByTestId('request-submit').click();

  const accept = courier.getByTestId(/^accept-/);
  await expect(accept).toBeVisible();
  const id = (await accept.getAttribute('data-testid'))!.replace('accept-', '');
  await expect(courier.getByText('01234567890')).toHaveCount(0);
  await accept.click();
  await expect(courier.getByText('01234567890')).toBeVisible();
  await expect(shop.getByText(/محمود الطيار/)).toBeVisible();

  const [order] = await asServer(`/rest/v1/orders?id=eq.${id}&select=track_token`);
  const customer = await browser.newPage();
  await customer.route(/tile\.openstreetmap\.org|unpkg\.com/, (r) => r.abort());
  await customer.goto(`${TRACK}/t/${order.track_token}`);
  await expect(customer.locator('#title')).toHaveText('الطيار رايح يستلم طلبك');
  const code = await customer.locator('#code').innerText();
  expect(code).toMatch(/^\d{4}$/);
  await expect(customer.locator('#codeCard')).toBeVisible();
  await expect(shop.getByTestId(`code-${id}`)).toContainText(code);
  await shot(shop, 'shop-order');
  await shot(customer, 'customer');

  await courier.getByTestId('advance-order').click();
  await courier.getByTestId('delivery-code').fill(code === '0000' ? '1111' : '0000');
  await courier.getByTestId('advance-order').click();
  await expect(courier.getByText('الكود غلط. اسأل العميل عليه تاني.')).toBeVisible();
  await shot(courier, 'courier-code');
  // As an Arabic keyboard types it.
  await courier.getByTestId('delivery-code').fill(code.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!));
  await courier.getByTestId('advance-order').click();
  await expect(courier.getByTestId('day-summary')).toContainText('وصّلت 1 أوردر');
  await expect(customer.locator('#title')).toHaveText('طلبك وصل');
  // Without a code to give, nothing on the page talks about one.
  await expect(customer.locator('#codeCard')).toBeHidden();
  await expect(customer.locator('#riderCard')).toBeHidden();
  await customer.close();
});

test('the shop sees the month, rates the courier and complains, and the admin answers', async () => {
  await shop.getByRole('tab', { name: /الأوردرات/ }).click();
  await expect(shop.getByTestId(/^month-/)).toContainText('30');
  await shop.getByTestId(/^star-4-/).click();
  await expect(shop.getByTestId(/^star-4-/)).toHaveAttribute('aria-selected', 'true');
  await shot(shop, 'shop-history');

  await shop.getByTestId(/^complain-/).click();
  await shop.getByTestId('ticket-body').fill('الأوردر اتأخر نص ساعة');
  await shop.getByTestId('send-ticket').click();
  await expect(shop.getByTestId('ticket-sent')).toBeVisible();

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

  // On a phone there is no side rail.
  await admin.setViewportSize({ width: 390, height: 844 });
  await admin.goto(ADMIN);
  await shot(admin, 'home-phone');
  await admin.getByRole('link', { name: 'الشكاوى والدعم' }).click();
  await expect(admin.getByText('مفيش حاجة مستنية رد')).toBeVisible();
  await shot(admin, 'support-phone');
  await admin.goto(`${ADMIN}/settings?zone=new`);
  await shot(admin, 'settings-phone');
  await admin.setViewportSize({ width: 1280, height: 900 });
});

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
  await employee.getByTestId('join-shop').click();
  await employee.getByTestId('request-courier').click();
  await employee.getByTestId('customer-phone-input').fill('01234567891');
  await employee.getByTestId('address-input').fill('شارع 20، عمارة 1');
  await employee.getByTestId('fee-input').fill('35');
  await employee.getByTestId('request-submit').click();
  await expect(shop.getByText('شغال معاك')).toBeVisible();
  await shot(shop, 'shop-team');
  await shop.goto(SHOP);
  await expect(shop.getByText(/شارع 20/)).toBeVisible();

  await employee.getByRole('tab', { name: /حسابي/ }).click();
  await expect(employee.getByTestId('leave-shop')).toBeVisible();
  await employee.getByTestId('app-version').click();
  await expect(employee.getByTestId('release-1')).toBeVisible();
  await expect(employee.getByTestId('open-subscription')).toHaveCount(0);
  await expect(employee.getByTestId('open-team')).toHaveCount(0);
  await shot(employee, 'employee-account');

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
  await expect(admin.getByText('حساب ممسوح')).toBeVisible();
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
  await page.getByLabel('كلمة السر').fill(password);
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(home).toBeVisible();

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
