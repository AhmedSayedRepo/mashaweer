# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: order.spec.ts >> the shop follows the money of its orders until it has it, and Relay confirms a transfer
- Location: tests/order.spec.ts:1209:5

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: expect(locator).toHaveText(expected) failed

Locator:  getByTestId('transfer-done')
Expected: "التحويل وصل المحل ✓"
Received: "صورة التحويل اتبعتت ✓"

Call log:
  - Expect "toHaveText" getByTestId('transfer-done') with timeout 20000ms
  - waiting for getByTestId('transfer-done')
    30 × locator resolved to <div dir="auto" data-testid="transfer-done" class="css-146c3p1 r-12k8k7 r-g1krbk r-1b43r93">صورة التحويل اتبعتت ✓</div>
       - unexpected value "صورة التحويل اتبعتت ✓"
  - Target page, context or browser has been closed

```

```yaml
- text: صورة التحويل اتبعتت ✓
```

# Test source

```ts
  1279 | 
  1280 |   // The courier brought the money of one order only.
  1281 |   const receive = shop.getByTestId(/^cash-receive-/);
  1282 |   await expect(receive).toContainText('750.5');
  1283 |   await shot(shop, 'cash-shop');
  1284 |   await shop.getByTestId(`cash-order-${second}`).click();
  1285 |   await expect(receive).toContainText('300');
  1286 |   await receive.click();
  1287 |   await shop.waitForTimeout(500);
  1288 |   await shot(shop, 'cash-confirm');
  1289 |   await shop.getByTestId('ask-later').click();
  1290 |   await expect(shop.getByTestId(`received-${first}`)).toHaveCount(0);
  1291 |   await receive.click();
  1292 |   await shop.getByTestId('ask-ok').click();
  1293 |   await expect(shop.getByTestId(`received-${first}`)).toContainText('300');
  1294 |   await expect(courier.getByTestId('cash-total')).toContainText('450.5', { timeout: 20_000 });
  1295 | 
  1296 |   // The customer transferred the other one: the courier sends the photo, and the shop does not find the money.
  1297 |   const photo = await drawReceipt(browser);
  1298 |   const send = async (button: string) => {
  1299 |     const chooser = courier.waitForEvent('filechooser');
  1300 |     await courier.getByTestId(button).click();
  1301 |     await (await chooser).setFiles({ name: 'transfer.png', mimeType: 'image/png', buffer: photo });
  1302 |   };
  1303 |   await courier.getByTestId(/^owed-open-/).click();
  1304 |   await expect(courier.getByTestId(`late-transfer-${first}`)).toHaveCount(0);
  1305 |   await send(`late-transfer-${second}`);
  1306 |   await expect(courier.getByTestId(`sent-${second}`)).toContainText('مستني تأكيد');
  1307 |   await expect(courier.getByTestId('cash-total')).toHaveCount(0);
  1308 |   await expect(shop.getByTestId(`transfer-${second}`)).toBeVisible({ timeout: 15_000 });
  1309 |   await shot(shop, 'cash-transfer');
  1310 |   await shop.getByTestId(`transfer-photo-${second}`).click();
  1311 |   await expect(shop.getByRole('button', { name: 'كبّرها في المتصفح' })).toBeVisible();
  1312 |   await shop.getByTestId('receipt-done').click();
  1313 |   await shop.getByTestId(`transfer-no-${second}`).click();
  1314 |   await shop.getByTestId('ask-ok').click();
  1315 |   await expect(shop.getByTestId(`cash-order-${second}`)).toContainText('التحويل ما وصلش');
  1316 |   await receive.click();
  1317 |   await shop.getByTestId('ask-ok').click();
  1318 |   await expect(shop.getByTestId('cash-clear')).toBeVisible();
  1319 | 
  1320 |   // Mashaweer alone has no Relay. The admin records the other subscription, from today.
  1321 |   await shop.goto(`${SHOP}/relay`);
  1322 |   await expect(shop.getByTestId('relay-unpaid')).toBeVisible();
  1323 |   await expect(shop.getByTestId('relay-open')).toHaveCount(0);
  1324 |   await shot(shop, 'relay-unpaid');
  1325 |   await admin.goto(`${ADMIN}/shops`);
  1326 |   await admin.getByRole('link', { name: 'صيدلية الاختبار' }).click();
  1327 |   await expect(admin.getByRole('heading', { name: 'صيدلية الاختبار' })).toBeVisible();
  1328 |   const amount = admin.locator('input[name=amount]');
  1329 |   if (!(await amount.isVisible())) await admin.getByRole('button', { name: 'سجّل اشتراك' }).click();
  1330 |   await expect(amount).toHaveValue('2500');
  1331 |   await admin.getByRole('radio', { name: 'مشاوير مع Relay' }).check();
  1332 |   await expect(amount).toHaveValue('');
  1333 |   await amount.fill('3500');
  1334 |   await admin.locator('input[name=starts_on]').fill(cairoToday());
  1335 |   await shot(admin, 'subscription-plan');
  1336 |   await admin.getByRole('button', { name: 'سجّل الاشتراك' }).click();
  1337 |   await expect(admin.getByText('3500 جنيه')).toBeVisible();
  1338 |   await shot(admin, 'subscriptions');
  1339 |   await shop.goto(`${SHOP}/subscription`);
  1340 |   await expect(shop.getByText('مشاوير مع Relay')).toBeVisible();
  1341 |   await shot(shop, 'subscription');
  1342 | 
  1343 |   // Relay is linked: from here on the photo is enough. The test answers in its place.
  1344 |   await shop.goto(`${SHOP}/relay`);
  1345 |   const made = shop.waitForResponse((r) => r.url().endsWith('/rpc/make_relay_pairing') && r.request().method() === 'POST');
  1346 |   await shop.getByTestId('relay-show-qr').click();
  1347 |   const response = await made;
  1348 |   const ticket = (await response.json()) as string;
  1349 |   const url = new URL(response.url()).origin;
  1350 |   const publishable = (await response.request().allHeaders()).apikey!;
  1351 |   await expect(shop.getByTestId('relay-qr')).toBeVisible();
  1352 |   await shot(shop, 'relay-qr');
  1353 |   const ask = async (name: string, body: object) => {
  1354 |     const res = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: publishable, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  1355 |     if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  1356 |     return res.json();
  1357 |   };
  1358 |   // What Relay's page does: ask whose ticket it is, and on the person's yes trade it for the key.
  1359 |   expect(await ask('relay_pairing_info', { p_token: ticket })).toEqual([{ admin: false, shop_name: expect.stringContaining('صيدلية الاختبار') }]);
  1360 |   const key = (await ask('relay_claim_pairing', { p_token: ticket })) as string;
  1361 |   await expect(shop.getByTestId('relay-waiting')).toBeVisible();
  1362 |   await expect(shop.getByTestId('relay-qr')).toHaveCount(0);
  1363 |   const asRelay = (name: string, body: object) => ask(name, { p_key: key, ...body });
  1364 |   expect(await asRelay('relay_transfers', {})).toEqual([]);
  1365 |   const third = await carryOrder('شارع 17، عمارة 6', '200');
  1366 |   await courier.getByTestId('pay-instapay').click();
  1367 |   await courier.getByTestId('transfer').scrollIntoViewIfNeeded();
  1368 |   await shot(courier, 'transfer-door');
  1369 |   await send('transfer');
  1370 |   await expect(courier.getByTestId('transfer-done')).toHaveText('صورة التحويل اتبعتت ✓');
  1371 |   const [waiting] = await asRelay('relay_transfers', {});
  1372 |   expect(waiting).toMatchObject({ id: third, amount_egp: 200 });
  1373 |   const file = `${url}/functions/v1/relay-transfer?id=${third}`;
  1374 |   const got = await fetch(file, { headers: { 'x-relay-key': key } });
  1375 |   expect(Buffer.from(await got.arrayBuffer()).equals(photo)).toBe(true);
  1376 |   expect((await fetch(file, { headers: { 'x-relay-key': '0'.repeat(64) } })).status).toBe(404);
  1377 |   expect((await fetch(file)).status).toBe(404);
  1378 |   expect(await asRelay('relay_transfer_result', { p_id: third, p_sent_at: waiting.sent_at, p_state: 'confirmed', p_amount: 200 })).toBe('confirmed');
> 1379 |   await expect(courier.getByTestId('transfer-done')).toHaveText('التحويل وصل المحل ✓', { timeout: 20_000 });
       |                                                      ^ Error: expect(locator).toHaveText(expected) failed
  1380 |   await deliverOrder(third);
  1381 |   await shop.goto(`${SHOP}/cash`);
  1382 |   await expect(shop.getByTestId(`received-${third}`)).toContainText('أكّدها Relay');
  1383 |   await expect(shop.getByTestId('cash-clear')).toBeVisible();
  1384 |   await shot(shop, 'cash-relay');
  1385 |   await expect(courier.getByTestId(/^(owed|sent)-/)).toHaveCount(0);
  1386 |   await expect(courier.getByTestId('shift-hold')).toHaveCount(0);
  1387 |   await shop.goto(`${SHOP}/relay`);
  1388 |   await expect(shop.getByTestId('relay-on')).toBeVisible();
  1389 |   await shot(shop, 'relay-on');
  1390 |   await shop.goto(SHOP);
  1391 | });
  1392 | 
  1393 | test('a courier asks for their account to be erased, and it is', async () => {
  1394 |   await courier.getByTestId('toggle-shift').click();
  1395 |   await courier.getByTestId('open-support').click();
  1396 |   await courier.getByTestId('erase-account').click();
  1397 |   await courier.getByTestId('erase-confirm').click();
  1398 |   await expect(courier.getByText('طلب مسح الحساب وصل')).toBeVisible();
  1399 | 
  1400 |   await admin.goto(`${ADMIN}/support`);
  1401 |   await admin.getByText('امسح الحساب نهائيًا').click();
  1402 |   await admin.getByLabel(/للتأكيد/).fill('امسح');
  1403 |   await shot(admin, 'erase');
  1404 |   await admin.getByRole('button', { name: 'امسح الحساب', exact: true }).click();
  1405 |   await expect(admin.getByText('مفيش حاجة مستنية رد')).toBeVisible();
  1406 |   await admin.goto(`${ADMIN}/couriers`);
  1407 |   await expect(admin.getByText('محمود الطيار')).toHaveCount(0);
  1408 |   // An erased account is out of the lists; its orders stay as numbers.
  1409 |   await expect(admin.getByText('حساب ممسوح')).toHaveCount(0);
  1410 |   const left = await asServer('/rest/v1/profiles?phone=eq.%2B201000000011&select=id');
  1411 |   expect(left).toEqual([]);
  1412 | });
  1413 | 
  1414 | /** The six digits an authenticator app shows for this secret, `steps` half-minutes from now. */
  1415 | function totp(secret: string, steps = 0) {
  1416 |   const bits = [...secret].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  1417 |   const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  1418 |   const time = Buffer.alloc(8);
  1419 |   time.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + steps));
  1420 |   const mac = createHmac('sha1', key).update(time).digest();
  1421 |   return String((mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
  1422 | }
  1423 | 
  1424 | test('an admin who forgot the password sets a new one, and two-step sign-in still asks for its code', async ({ browser }) => {
  1425 |   const email = 'forgetful@example.test';
  1426 |   const user = await asServer('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, password: randomUUID(), email_confirm: true }) });
  1427 |   await asServer(`/rest/v1/profiles?id=eq.${user.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  1428 |   const context = await browser.newContext({ locale: 'ar-EG' });
  1429 |   contexts.push(context);
  1430 |   const page = await context.newPage();
  1431 |   page.on('pageerror', (e) => errors.push(e.message));
  1432 | 
  1433 |   let read = 0;
  1434 |   async function openEmailedLink() {
  1435 |     await page.goto(`${ADMIN}/login`);
  1436 |     await page.getByRole('link', { name: 'نسيت كلمة السر؟' }).click();
  1437 |     await expect(page.getByRole('heading', { name: 'نسيت كلمة السر' })).toBeVisible();
  1438 |     await page.getByLabel('الإيميل').fill(email);
  1439 |     await page.getByRole('button', { name: 'ابعت اللينك' }).click();
  1440 |     await expect(page.getByRole('status')).toBeVisible();
  1441 |     let link = '';
  1442 |     await expect(async () => {
  1443 |       const { messages } = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=to:${email}`)).json();
  1444 |       expect(messages.length).toBe(read + 1);
  1445 |       const { HTML } = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${messages[0].ID}`)).json();
  1446 |       link = HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
  1447 |     }).toPass();
  1448 |     read += 1;
  1449 |     return link;
  1450 |   }
  1451 |   async function choose(password: string) {
  1452 |     await page.getByLabel('كلمة السر الجديدة').fill(password);
  1453 |     await page.getByLabel('اكتبها تاني').fill(password);
  1454 |   }
  1455 |   const home = page.getByRole('heading', { name: 'الرئيسية' });
  1456 | 
  1457 |   const link = await openEmailedLink();
  1458 |   await page.goto(link);
  1459 |   await choose('short');
  1460 |   await page.getByRole('button', { name: 'احفظ وادخل' }).click();
  1461 |   await expect(home).toHaveCount(0);
  1462 |   const password = randomUUID();
  1463 |   await choose(password);
  1464 |   await shot(page, 'password');
  1465 |   await page.getByRole('button', { name: 'احفظ وادخل' }).click();
  1466 |   await expect(home).toBeVisible();
  1467 | 
  1468 |   // The link works once.
  1469 |   await context.clearCookies();
  1470 |   await page.goto(link);
  1471 |   await expect(page).toHaveURL(/\/(forgot|login)/);
  1472 |   await page.goto(`${ADMIN}/login`);
  1473 |   await page.getByLabel('الإيميل').fill(email);
  1474 |   await page.getByLabel('كلمة السر', { exact: true }).fill(password);
  1475 |   await page.getByRole('button', { name: 'دخول' }).click();
  1476 |   await expect(home).toBeVisible();
  1477 | 
  1478 |   await page.goto(`${ADMIN}/security`);
  1479 |   await page.getByRole('button', { name: 'شغّل الدخول بخطوتين' }).click();
```