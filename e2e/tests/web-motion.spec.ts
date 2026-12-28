// The small movements of the dashboard and the site, in a real browser. Makes its own accounts, so it
// doesn't lean on the other tests.
import { randomUUID } from 'node:crypto';
import { type Page, expect, test } from '@playwright/test';

const ADMIN = 'http://127.0.0.1:4603';
const SITE = 'http://127.0.0.1:4604';
const { API_URL, SECRET_KEY } = process.env as Record<string, string>;
const password = randomUUID();

async function asServer(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { apikey: SECRET_KEY!, 'content-type': 'application/json', prefer: 'return=representation', ...init.headers } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

const post = (table: string, row: object, headers?: Record<string, string>) => asServer(`/rest/v1/${table}`, { method: 'POST', body: JSON.stringify(row), headers });

/** The dashboard shows only those with a mobile number. */
async function person(phone: string, name: string, role: 'shop' | 'courier') {
  return asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ phone, phone_confirm: true, user_metadata: { full_name: name, role } }) });
}

/** Keeps a note of what moved: the movements are too short to be caught by looking now and then. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { moved: string[] };
    w.moved = [];
    new MutationObserver((changes) => {
      for (const c of changes) {
        if (c.type === 'attributes' && (c.target as Element).classList.contains('motion-new')) w.moved.push(`new:${(c.target as HTMLElement).dataset.motion}`);
        for (const n of c.addedNodes) if (n instanceof HTMLElement && n.classList.contains('motion-ghost')) w.moved.push(`done:${n.querySelector('strong')?.textContent}`);
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    document.addEventListener('animationstart', (e) => w.moved.push(`css:${e.animationName}`), true);
  });
}
const moved = (page: Page) => () => page.evaluate(() => (window as unknown as { moved: string[] }).moved);

test('the dashboard, the map, the reports and the site move when something changes', async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  const boss = await asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: 'motion@example.test', password, email_confirm: true }) });
  await asServer(`/rest/v1/profiles?id=eq.${boss.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  const [zone] = await asServer('/rest/v1/zones?select=id&limit=1');
  const [shop] = await post('shops', { owner_id: (await person('+201099900001', 'صاحب محل', 'shop')).id, name: 'مخبز الحركة', zone_id: zone.id, status: 'active', location: 'SRID=4326;POINT(31.0900 29.9800)' });
  await post('shops', { owner_id: (await person('+201099900002', 'صاحب جديد', 'shop')).id, name: 'صيدلية الموافقة', zone_id: zone.id, location: 'SRID=4326;POINT(31.0880 29.9780)' });
  const rider = await person('+201099900003', 'سريع الحركة', 'courier');
  // The name in the metadata is written after the profile is made.
  await asServer(`/rest/v1/profiles?id=eq.${rider.id}`, { method: 'PATCH', body: JSON.stringify({ full_name: 'سريع الحركة' }) });
  await post('couriers', { id: rider.id, plate_number: '123', zone_id: zone.id, status: 'approved', is_available: true });
  const standAt = (lng: number, lat: number) =>
    post('courier_locations?on_conflict=courier_id', { courier_id: rider.id, location: `SRID=4326;POINT(${lng} ${lat})`, updated_at: new Date().toISOString() }, { prefer: 'resolution=merge-duplicates,return=representation' });
  await standAt(31.085, 29.976);

  const context = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1280, height: 900 }, recordVideo: { dir: testInfo.outputPath('video'), size: { width: 1280, height: 900 } } });
  await context.route(/tile\.openstreetmap\.org/, (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#f2efe9" d="M0 0h256v256H0z"/><path stroke="#fff" stroke-width="14" d="M0 90h256M150 0v256"/></svg>' }),
  );
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await watch(page);
  await page.goto(`${ADMIN}/login`);
  await page.locator('input[name=email]').fill('motion@example.test');
  await page.locator('input[name=password]').fill(password);
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(page.getByRole('heading', { name: 'الرئيسية' })).toBeVisible();
  const pic = (name: string) => page.screenshot({ path: testInfo.outputPath(`${name}.png`) });

  // A finished row is ticked on its way out.
  // Once active, the same shop comes back lower down as a subscription to record.
  const waiting = page.locator('[data-motion^="join-"]', { hasText: 'صيدلية الموافقة' });
  await expect(waiting).toBeVisible();
  await pic('1-before');
  await waiting.getByRole('button', { name: 'فعّل المحل' }).click();
  await expect.poll(moved(page), { timeout: 30_000, intervals: [30] }).toContain('done:صيدلية الموافقة');
  await pic('2-ticked');
  await expect(waiting).toHaveCount(0);
  await expect(page.locator('.motion-ghost')).toHaveCount(0);

  // A new order slides into the latest ones.
  const [order] = await post('orders', { shop_id: shop.id, zone_id: zone.id, dropoff_location: 'SRID=4326;POINT(31.0950 29.9820)', dropoff_address: 'شارع الحركة 7', delivery_fee_egp: 25 });
  await expect.poll(moved(page), { timeout: 75_000, intervals: [50] }).toContain(`new:latest-${order.id}`);
  await pic('3-new-order');

  // The courier glides to the new place: many places on the way, not one jump.
  await page.goto(`${ADMIN}/map`);
  const mark = page.locator('.leaflet-marker-icon', { hasText: 'سريع' });
  // The mark itself has no size: its motorcycle and name hang from it.
  await expect(mark.locator('.pin-courier')).toBeVisible();
  await page.waitForTimeout(1500);
  await mark.evaluate((el) => {
    const w = window as unknown as { places: Set<string> };
    w.places = new Set();
    const look = () => {
      w.places.add((el as HTMLElement).style.transform);
      requestAnimationFrame(look);
    };
    look();
  });
  await pic('4-map-before');
  await standAt(31.0878, 29.9785);
  await expect.poll(() => page.evaluate(() => (window as unknown as { places: Set<string> }).places.size), { timeout: 75_000, intervals: [100] }).toBeGreaterThan(1);
  await page.waitForTimeout(250);
  await pic('5-map-gliding');
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as unknown as { places: Set<string> }).places.size)).toBeGreaterThan(5);
  await expect(mark.locator('.pin-moto')).toHaveAttribute('style', /rotate\((?!0deg)/);
  await pic('6-map-after');

  // A new period grows the bars.
  await page.goto(`${ADMIN}/reports?range=30d`);
  await expect(page.getByRole('heading', { name: 'التقارير' })).toBeVisible();
  await page.evaluate(() => ((window as unknown as { moved: string[] }).moved = []));
  await page.locator('.tabs').getByRole('link').nth(2).click();
  await expect.poll(moved(page), { timeout: 30_000, intervals: [50] }).toContain('css:bar-grow');
  await page.waitForTimeout(800);
  await pic('7-reports');
  expect(errors).toEqual([]);
  await context.close();

  // The site's four stops are driven when they are scrolled to, on a computer and on a phone.
  for (const [name, viewport] of [['wide', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
    const visitor = await browser.newContext({ locale: 'ar-EG', viewport });
    const site = await visitor.newPage();
    const broke: string[] = [];
    site.on('pageerror', (e) => broke.push(e.message));
    await site.goto(SITE);
    const road = site.locator('.road');
    await expect(road).toHaveClass(/draws/);
    await expect(road).not.toHaveClass(/drawn/);
    await road.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(road).toHaveClass(/drawn/);
    await site.waitForTimeout(600);
    await site.screenshot({ path: testInfo.outputPath(`8-site-${name}-driving.png`) });
    await site.waitForTimeout(1500);
    await site.screenshot({ path: testInfo.outputPath(`9-site-${name}-done.png`) });
    await expect(road.locator('.stop h3').last()).toHaveCSS('opacity', '1');
    expect(broke).toEqual([]);
    await visitor.close();
  }
});
