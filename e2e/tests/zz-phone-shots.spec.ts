// Pictures only (temporary): the sign-in pages and the dashboard's "more" sheet at a phone's width.
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const SHOP = 'http://127.0.0.1:4601';
const ADMIN = 'http://127.0.0.1:4603';
const { API_URL, SECRET_KEY } = process.env as Record<string, string>;
const password = randomUUID();
const phone = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'ar-EG', timezoneId: 'Africa/Cairo' };

async function asServer(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { apikey: SECRET_KEY!, 'content-type': 'application/json', prefer: 'return=representation', ...init.headers } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

test('phone pictures', async ({ browser }) => {
  mkdirSync('.work/shots', { recursive: true });
  const bar = () => getComputedStyle(document.documentElement).scrollbarWidth;

  const shopContext = await browser.newContext(phone);
  const shop = await shopContext.newPage();
  await shop.goto(SHOP);
  await shop.getByTestId('whats-new-ok').click();
  await expect(shop.getByTestId('send-code')).toBeVisible();
  await shop.waitForTimeout(800);
  console.log('shop bar', await shop.evaluate(bar));
  await shop.screenshot({ path: '.work/shots/phone-shop-sign-in.png' });

  const context = await browser.newContext(phone);
  const page = await context.newPage();
  await page.goto(`${ADMIN}/login`);
  await expect(page.locator('.login-glyph')).toBeVisible();
  await page.waitForTimeout(800);
  const at = (ms: number) => page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), ms);
  const moved = () => page.locator('.login-glyph').evaluate((el) => [getComputedStyle(el, '::before').transform, getComputedStyle(el, '::after').transform]);
  await at(0);
  console.log('logo rest', JSON.stringify(await moved()));
  await page.screenshot({ path: '.work/shots/phone-admin-sign-in-rest.png' });
  await at(310);
  console.log('logo out', JSON.stringify(await moved()), 'admin bar', await page.evaluate(bar));
  await page.screenshot({ path: '.work/shots/phone-admin-sign-in-out.png' });
  await page.evaluate(() => document.getAnimations().forEach((a) => a.play()));

  const user = await asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: 'phone-shots@example.test', password, email_confirm: true }) });
  await asServer(`/rest/v1/profiles?id=eq.${user.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  await page.locator('input[name=email]').fill('phone-shots@example.test');
  await page.locator('input[name=password]').fill(password);
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(page.getByRole('heading', { name: 'الرئيسية' })).toBeVisible();
  await page.getByRole('button', { name: 'المزيد' }).click();
  await page.waitForTimeout(800);
  console.log('more bar', await page.evaluate(bar));
  await page.screenshot({ path: '.work/shots/phone-admin-more.png' });
  await shopContext.close();
  await context.close();
});
