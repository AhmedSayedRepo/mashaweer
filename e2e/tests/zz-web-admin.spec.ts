// The web dashboard's side menu on a computer: every section with it open and folded, and a phone's
// width keeping its bar at the bottom. Makes its own admin. With SHOTS=1 it keeps a picture of each page.
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';

// Pictures only: show the scrollbars the way a computer does.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });
const ADMIN = 'http://127.0.0.1:4603';
const { API_URL, SECRET_KEY } = process.env as Record<string, string>;
const password = randomUUID();

const PAGES = [
  ['01-home', '/'],
  ['02-map', '/map'],
  ['03-orders', '/orders'],
  ['04-support', '/support'],
  ['05-logs', '/logs'],
  ['06-security', '/security'],
  ['07-admins', '/admins'],
  ['08-settings', '/settings'],
  ['09-shops', '/shops'],
  ['10-couriers', '/couriers'],
  ['11-payments', '/payments'],
  ['12-reports', '/reports'],
] as const;

async function asServer(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { apikey: SECRET_KEY!, 'content-type': 'application/json', prefer: 'return=representation', ...init.headers } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

/** Nothing runs out of the page sideways. */
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

async function shot(page: Page, name: string) {
  await fits(page);
  // Maps draw and move after the page is there; leaving in the middle of that is not what this tests.
  await page.waitForTimeout(900);
  if (!process.env.SHOTS) return;
  mkdirSync('.work/shots', { recursive: true });
  await page.screenshot({ path: `.work/shots/admin-${name}.png` });
}

test('the dashboard menu folds on a computer, and every section still opens', async ({ browser }) => {
  test.setTimeout(240_000);
  const user = await asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: 'menu@example.test', password, email_confirm: true, user_metadata: { full_name: 'أدمن' } }) });
  await asServer(`/rest/v1/profiles?id=eq.${user.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  await asServer('/rest/v1/admin_accounts', { method: 'POST', body: JSON.stringify({ user_id: user.id, is_super: true }) });

  const context = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1440, height: 900 } });
  const street = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#f2efe9" d="M0 0h256v256H0z"/><path stroke="#fff" stroke-width="14" d="M0 90h256M150 0v256"/><path stroke="#f7d58a" stroke-width="20" d="M0 210h256"/></svg>`;
  await context.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: street }));
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(`${ADMIN}/login`);
  await page.locator('input[name=email]').fill('menu@example.test');
  await page.locator('input[name=password]').fill(password);
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(page.getByRole('heading', { name: 'الرئيسية' })).toBeVisible();

  const rail = async () => (await page.locator('.rail').boundingBox())!;
  const content = async () => (await page.locator('main.content').boundingBox())!;

  async function visit(path: string) {
    await page.locator(`.rail-nav a[href="${path}"]`).click();
    await expect(page).toHaveURL(`${ADMIN}${path}`);
    await expect(page.locator('.rail-nav a[aria-current="page"]')).toHaveAttribute('href', path);
    await expect(page.locator('main.content h1, main.content h2').first()).toBeVisible();
    // Back at the top, however far the page before was scrolled.
    await page.evaluate(() => window.scrollTo(0, 0));
  }

  await page.setViewportSize({ width: 1440, height: 640 });
  const bar = () => page.locator('.rail-nav').evaluate((el: HTMLElement) => [el.offsetWidth - el.clientWidth, el.scrollHeight > el.clientHeight]);
  const old = await page.addStyleTag({ content: '.rail-nav { scrollbar-color: var(--color-line-strong) transparent !important; }' });
  await shot(page, 'scroll-before');
  console.log('admin before', JSON.stringify(await bar()));
  await old.evaluate((n) => (n as Element).remove());
  await shot(page, 'scroll-after');
  console.log('admin after', JSON.stringify(await bar()));
  expect(await bar()).toEqual([4, true]);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Open: the menu stands where reading starts, with the name on it.
  expect((await rail()).width).toBeGreaterThan(200);
  expect((await rail()).x).toBeGreaterThan(720);
  await expect(page.locator('.top-bar')).toBeHidden();
  const narrow = (await content()).width;
  for (const [picture, path] of PAGES) {
    await visit(path);
    await shot(page, `open-${picture}`);
  }

  // Folded: a strip of icons, the name on top, and the page takes the room. Still so after a reload.
  await visit('/');
  await page.getByRole('button', { name: 'اقفل القايمة' }).click();
  await expect.poll(async () => (await rail()).width).toBeLessThan(100);
  await expect(page.locator('.top-bar')).toContainText('مشاوير');
  await expect.poll(async () => (await content()).width).toBeGreaterThan(narrow);
  await page.reload();
  await expect(page.getByRole('button', { name: 'افتح القايمة' })).toBeVisible();
  expect((await rail()).width).toBeLessThan(100);
  for (const [picture, path] of PAGES) {
    await visit(path);
    // The links keep their names for screen readers.
    await expect(page.getByRole('link', { name: /المحلات/ }).first()).toBeAttached();
    await shot(page, `closed-${picture}`);
  }

  await page.getByRole('button', { name: 'افتح القايمة' }).click();
  await expect.poll(async () => (await rail()).width).toBeGreaterThan(200);
  await expect(page.locator('.top-bar')).toBeHidden();

  // A phone's width keeps the bar at the bottom, and none of the computer's parts.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(ADMIN);
  await expect(page.getByRole('button', { name: 'المزيد' })).toBeVisible();
  await expect(page.locator('.rail-fold')).toBeHidden();
  await expect(page.locator('.top-bar')).toBeHidden();
  await shot(page, 'phone');

  expect(errors).toEqual([]);
  await context.close();
});
