// The super admin adds and removes other admins: the dashboard, the admin app and the real
// admin-users function. Makes its own accounts, so it doesn't lean on the order's story.
import { randomUUID } from 'node:crypto';
import { type Page, expect, test } from '@playwright/test';

const ADMIN = 'http://127.0.0.1:4603';
const ADMIN_APP = 'http://127.0.0.1:4605';
const { API_URL, SECRET_KEY } = process.env as Record<string, string>;
const password = randomUUID();

async function asServer(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { apikey: SECRET_KEY!, 'content-type': 'application/json', prefer: 'return=representation', ...init.headers } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

async function signIn(page: Page, email: string) {
  await page.goto(`${ADMIN}/login`);
  await page.locator('input[name=email]').fill(email);
  await page.locator('input[name=password]').fill(password);
  await page.getByRole('button', { name: 'دخول' }).click();
}

test('the super admin adds another admin, and removes them', async ({ browser }) => {
  const owner = await asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: 'owner@example.test', password, email_confirm: true, user_metadata: { full_name: 'أحمد' } }) });
  await asServer(`/rest/v1/profiles?id=eq.${owner.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  // What the migration does for the project's first admin.
  await asServer('/rest/v1/admin_accounts', { method: 'POST', body: JSON.stringify({ user_id: owner.id, is_super: true }) });

  const first = await browser.newContext({ locale: 'ar-EG', viewport: { width: 1280, height: 900 } });
  const boss = await first.newPage();
  await signIn(boss, 'owner@example.test');
  await boss.locator('.rail-nav').getByRole('link', { name: 'الأدمنز' }).click();
  await expect(boss.getByRole('heading', { name: 'ضيف أدمن' })).toBeVisible();
  await boss.getByLabel('الاسم').fill('سارة');
  await boss.getByLabel('الإيميل').fill('sara@example.test');
  await boss.getByLabel(/كلمة سر مؤقتة/).fill(password);
  await boss.getByRole('button', { name: 'ضيف الأدمن' }).click();
  await expect(boss.getByRole('status')).toContainText('اتضاف');
  // No sender is saved yet, so the super admin is told to pass the sign-in on by hand.
  await expect(boss.getByRole('status')).toContainText('ميل الإرسال لسه مش متظبط');
  await expect(boss.getByText('sara@example.test')).toBeVisible();

  const second = await browser.newContext({ locale: 'ar-EG', viewport: { width: 1280, height: 900 } });
  const sara = await second.newPage();
  await signIn(sara, 'sara@example.test');
  await expect(sara.getByRole('heading', { name: 'الرئيسية' })).toBeVisible();
  await expect(sara.locator('.rail-nav').getByRole('link', { name: 'الأدمنز' })).toHaveCount(0);
  await sara.goto(`${ADMIN}/admins`);
  await expect(sara.getByText('الصفحة دي للسوبر أدمن بس')).toBeVisible();

  await boss.getByRole('button', { name: 'شيل سارة' }).click();
  await boss.getByRole('button', { name: 'أيوه، شيله' }).click();
  await expect(boss.getByText('sara@example.test')).toHaveCount(0);

  // Signed out, and the same password opens nothing of the dashboard.
  await sara.goto(ADMIN);
  await expect(sara.getByRole('heading', { name: 'دخول لوحة الإدارة' })).toBeVisible();
  await signIn(sara, 'sara@example.test');
  await expect(sara.getByRole('heading', { name: 'الحساب ده مش أدمن' })).toBeVisible();

  // The sender of the sign-in mail: saved in the real Vault, and removed. Nothing is sent from here.
  await boss.goto(`${ADMIN}/settings`);
  const mail = boss.locator('#mail');
  await mail.getByLabel('إيميل Gmail').fill('sender@example.test');
  await mail.getByLabel(/App Password/).fill('abcd efgh ijkl mnop');
  await mail.getByRole('button', { name: 'احفظ ميل الإرسال' }).click();
  await expect(mail.getByRole('status')).toContainText('اتحفظ');
  await mail.getByRole('button', { name: 'شيل ميل الإرسال' }).click();
  await expect(mail.getByRole('button', { name: 'ابعت ميل تجربة' })).toHaveCount(0);

  // The same from the admin app, and adding them again brings the account back.
  const third = await browser.newContext({ locale: 'ar-EG', viewport: { width: 390, height: 844 } });
  const app = await third.newPage();
  await app.goto(ADMIN_APP);
  await app.getByTestId('email-input').fill('owner@example.test');
  await app.getByTestId('password-input').fill(password);
  await app.getByTestId('sign-in').click();
  await app.getByRole('button', { name: 'القايمة' }).click();
  await app.getByTestId('side-menu').getByRole('button', { name: 'الأدمنز', exact: true }).click();
  await app.getByRole('button', { name: 'ضيف أدمن' }).click();
  await app.getByLabel('الاسم').fill('سارة');
  await app.getByLabel('الإيميل').fill('sara@example.test');
  await app.getByLabel('كلمة سر مؤقتة').fill(password);
  await app.getByRole('button', { name: 'ضيف الأدمن' }).click();
  await expect(app.getByText('\u2066sara@example.test\u2069')).toBeVisible();

  for (const c of [first, second, third]) await c.close();
});
