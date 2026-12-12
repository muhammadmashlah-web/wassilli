// End-to-end smoke test in real Chrome (playwright-core). Usage:
//   node scripts/e2e.mjs [baseUrl]
// Covers the main acceptance scenarios against the demo build.
import { chromium } from 'playwright-core';

const BASE = process.argv[2] || 'http://localhost:4173';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const results = [];
const ok = (name, cond, extra = '') => { results.push([cond ? 'PASS' : 'FAIL', name, extra]); };

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar', permissions: [], isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/tile|Failed to load resource|ERR_|403|net::/.test(m.text()) && errors.push(m.text()));
// map tiles are not reachable from the CI sandbox – stub them
await ctx.route(/tile\.openstreetmap\.org|nominatim/, (r) => r.fulfill({ status: 204, body: '' }));
const waRequests = [];
await ctx.route(/wa\.me|whatsapp\.com/, (r) => { waRequests.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/html', body: 'whatsapp stub' }); });

// ---- Responsive layouts
for (const w of [320, 360, 390, 430]) {
  await page.setViewportSize({ width: w, height: 800 });
  await page.goto(BASE + '/');
  await page.getByText('شو بدك نوصّلك اليوم؟').waitFor();
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(`no horizontal overflow at ${w}px`, overflow <= 0, `overflow=${overflow}`);
  await page.screenshot({ path: `screenshots/home-${w}.png`, fullPage: true });
}
await page.setViewportSize({ width: 390, height: 844 });
ok('document is RTL Arabic', await page.evaluate(() => document.documentElement.dir === 'rtl' && document.documentElement.lang === 'ar'));
ok('OSM attribution visible', await page.locator('.leaflet-control-attribution').filter({ hasText: 'OpenStreetMap' }).count() > 0);

// ---- Booking: manual addresses, GPS denied, scheduled delivery, invalid time
await page.getByRole('button', { name: /اطلب توصيل هلق/ }).click();
await page.getByText('شو بدك نوصّل؟').waitFor();
await page.getByRole('radio', { name: /توصيل طرد أو غرض/ }).click();
await page.screenshot({ path: 'screenshots/book-1-service.png' });
await page.getByRole('button', { name: 'التالي' }).click();
await page.getByText('من وين بدنا نستلم الطلب؟').waitFor();
// GPS denied (no permission granted in this context)
await page.getByRole('button', { name: 'موقعي الحالي' }).first().click();
const denied = await page.getByText(/ما سمحت بالوصول للموقع|ما قدرنا نحدد موقعك/).first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
ok('GPS denial handled with manual fallback', denied);
// empty submit -> validation
await page.getByRole('button', { name: 'التالي' }).click();
ok('empty pickup is rejected', await page.getByText('حدد الموقع عالخريطة أو اكتب الحي وأقرب معلم').isVisible());
await page.getByLabel('اسم المحل أو الشخص').fill('محل تجربة');
await page.getByLabel('الحي').fill('الحي الشمالي');
await page.getByLabel('الشارع أو أقرب معلم').fill('جنب الجامع الكبير');
await page.screenshot({ path: 'screenshots/book-2-pickup.png', fullPage: true });
await page.getByRole('button', { name: 'التالي' }).click();
await page.getByText('لوين بدك نوصّل الطلب؟').waitFor();
// select destination on the map (map click)
const map = page.locator('.leaflet-container').first();
await map.waitFor();
const box = await map.boundingBox();
await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
ok('map click places destination pin', await page.getByText(/محدد: 35\./).isVisible());
await page.getByLabel('اسم المستلم').fill('سارة');
await page.getByLabel('رقم هاتف المستلم').fill('0933 000 002');
await page.getByLabel('العنوان بالتفصيل').fill('بناية 3، الطابق الثاني');
await page.getByRole('button', { name: 'التالي' }).click();
await page.getByText('إيمتى بدك ياه؟').waitFor();
await page.getByRole('radio', { name: /تحديد موعد مسبق/ }).click();
const tomorrow = await page.evaluate(() => { const d = new Date(Date.now() + 86400000); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' }).format(d); });
await page.getByLabel('تاريخ الاستلام').fill(tomorrow);
await page.getByLabel('أبكر وقت للاستلام').fill('12:00');
await page.getByLabel('آخر وقت للاستلام').fill('11:00');
await page.getByRole('button', { name: 'التالي' }).click();
ok('invalid time window rejected', await page.getByText('آخر وقت للاستلام لازم يكون بعد أبكر وقت').isVisible());
await page.getByLabel('أبكر وقت للاستلام').fill('10:00');
await page.getByLabel('آخر وقت للاستلام').fill('11:00');
await page.getByLabel(/آخر موعد للتسليم/).fill('12:30');
await page.screenshot({ path: 'screenshots/book-4-schedule.png', fullPage: true });
await page.getByRole('button', { name: 'التالي' }).click();
await page.getByText('تفاصيل الطلب').first().waitFor();
await page.getByLabel('شو الغرض؟').fill('كيس فيه أواعي');
await page.getByLabel('اسمك').fill('محمد التجريبي');
await page.getByLabel('رقم هاتفك').fill('0933123456');
await page.screenshot({ path: 'screenshots/book-5-details.png', fullPage: true });
await page.getByRole('button', { name: 'راجع الطلب' }).click();
await page.getByText('راجع طلبك').waitFor();
await page.screenshot({ path: 'screenshots/book-6-review.png', fullPage: true });
const submit = page.getByRole('button', { name: 'إرسال طلب التوصيل' });
ok('submit disabled until terms accepted', await submit.isDisabled());
await page.getByRole('checkbox').last().check();

// ---- Internet fails during submission -> order kept, not claimed as sent
await ctx.setOffline(true);
await submit.click();
ok('offline submit shows "not sent" and keeps draft', await page.getByText('الطلب ما انبعت لسا').waitFor({ timeout: 5000 }).then(() => true).catch(() => false));
ok('no false success while offline', !(await page.getByText('تمام! انسجل طلبك').isVisible()));
await page.screenshot({ path: 'screenshots/book-offline.png', fullPage: true });
await ctx.setOffline(false);
// auto-retry on reconnect, same idempotency key
await page.getByText('تمام! انسجل طلبك').waitFor({ timeout: 10000 });
ok('order saved after reconnect (auto retry)', true);
const ref = (await page.locator('p.ltr').first().textContent()).trim();
ok('human readable reference shown', /^WS-\d{6}$/.test(ref), ref);
ok('business WhatsApp configured -> open WhatsApp + copy fallback', await page.getByRole('button', { name: /افتح واتساب/ }).isVisible() && await page.getByRole('button', { name: 'نسخ الرسالة' }).isVisible());
await page.screenshot({ path: 'screenshots/order-sent.png', fullPage: true });

// ---- My orders (guest)
await page.getByRole('navigation', { name: 'التنقل الرئيسي' }).getByRole('link', { name: 'طلباتي' }).click();
await page.waitForURL(/my-orders/);
await page.getByText(ref, { exact: true }).waitFor();
ok('guest sees own order in طلباتي', true);
await page.screenshot({ path: 'screenshots/my-orders.png', fullPage: true });

// ---- Dashboard protected
await page.goto(BASE + '/dashboard/orders');
await page.waitForURL(/dashboard\/login/);
ok('unauthorized user redirected to login', true);
await page.screenshot({ path: 'screenshots/login.png' });
await page.getByRole('button', { name: 'عبّيهم عني' }).click();
await page.getByRole('button', { name: 'دخول' }).click();
await page.waitForURL(/dashboard\/orders/);
ok('login returns to the requested page', true);
await page.goto(BASE + '/dashboard');
await page.getByText('طلبات اليوم').waitFor();
await page.screenshot({ path: 'screenshots/dashboard.png', fullPage: true });

// set WhatsApp number in settings (admin)
await page.goto(BASE + '/dashboard/settings');
await page.getByLabel(/رقم واتساب الشغل/).fill('0933 111 222');
await page.getByRole('button', { name: 'حفظ الإعدادات' }).click();
await page.getByText('انحفظت الإعدادات').waitFor();

// courier flow on our order
await page.goto(BASE + '/dashboard/orders?f=all');
await page.getByRole('textbox', { name: 'بحث' }).fill(ref);
await page.locator('a', { hasText: ref }).first().click();
await page.getByText('سجل الحالة').waitFor();
await page.getByRole('button', { name: 'تحديد الأجرة' }).first().click();
await page.getByLabel(/الأجرة \(/).fill('15000');
await page.getByRole('button', { name: 'حفظ الأجرة' }).click();
await page.getByText('انحفظت الأجرة').waitFor();
await page.getByRole('button', { name: /قبول/ }).first().click();
const conflictDialog = page.getByRole('button', { name: 'قبول رغم التعارض' });
if (await conflictDialog.isVisible().catch(() => false)) await conflictDialog.click();
await page.getByRole('button', { name: 'بدء الاستلام' }).waitFor();
ok('courier confirmed order with price', true);
for (const label of ['بدء الاستلام', 'تأكيد الاستلام', 'بدء التوصيل', 'تم التسليم']) {
  await page.getByRole('button', { name: label }).click();
  await page.waitForTimeout(500);
}
await page.getByRole('button', { name: 'قبضت الأجرة' }).click();
await page.getByText('انسجلت الأجرة بالحسابات').waitFor();
ok('courier completed delivery and recorded fee', true);
await page.screenshot({ path: 'screenshots/order-detail.png', fullPage: true });

await page.goto(BASE + '/dashboard/finance');
await page.getByText('صافي الربح التشغيلي').waitFor();
const rev = await page.getByText('الإيرادات', { exact: true }).locator('..').textContent();
ok('daily revenue shows the fee', /15,000/.test(rev), rev);
await page.screenshot({ path: 'screenshots/finance.png', fullPage: true });
await page.goto(BASE + '/dashboard/schedule');
await page.getByText('الجدول اليومي').waitFor();
await page.screenshot({ path: 'screenshots/schedule.png', fullPage: true });
await page.goto(BASE + '/dashboard/merchants');
await page.getByRole('button', { name: 'QR' }).first().click();
await page.getByRole('img', { name: /رمز QR/ }).waitFor();
await page.screenshot({ path: 'screenshots/merchant-qr.png' });
const link = await page.locator('p.ltr.break-all').textContent();
ok('merchant QR link generated', /\/book\?merchant=/.test(link), link);

// customer view after confirmation + WhatsApp link format
await page.goto(BASE + '/my-orders');
await page.getByText('تم التسليم').first().waitFor();
ok('customer sees delivered status', true);

// new order with WhatsApp configured: check wa.me link
await page.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
await page.getByText('الاستلام من').waitFor();
ok('merchant link pre-fills pickup', true);
await page.screenshot({ path: 'screenshots/merchant-booking.png' });
await page.getByRole('radio', { name: /توصيل طرد أو غرض/ }).click();
await page.getByRole('button', { name: 'التالي' }).click();
await page.getByText('لوين بدك نوصّل الطلب؟').waitFor();
await page.getByLabel('اسم المستلم').fill('علي');
await page.getByLabel('رقم هاتف المستلم').fill('0944000000');
await page.getByLabel('الحي').fill('حي الضبيط');
await page.getByRole('button', { name: 'التالي' }).click();
await page.getByRole('button', { name: 'التالي' }).click();
await page.getByLabel('شو الغرض؟').fill('علبة صغيرة');
await page.getByLabel('اسمك').fill('زبون المحل');
await page.getByLabel('رقم هاتفك').fill('0955000000');
await page.getByRole('button', { name: 'راجع الطلب' }).click();
await page.getByRole('checkbox').last().check();
// double click submit -> still one order
await page.getByRole('button', { name: 'إرسال طلب التوصيل' }).dblclick();
await page.getByText('تمام! انسجل طلبك').waitFor();
const popupPromise = ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null);
await page.getByRole('button', { name: /افتح واتساب/ }).click();
const popup = await popupPromise;
await page.waitForTimeout(500);
const waUrl = waRequests[0] || '';
const waText = waUrl ? decodeURIComponent(new URL(waUrl).searchParams.get('text') || '') : '';
ok('WhatsApp opens wa.me/963… with encoded Arabic text', /^https:\/\/wa\.me\/963933111222\?text=/.test(waUrl) && waText.startsWith('🛵 عندك طلب توصيل جديد\nمن: ') && waText.includes('\nإلى: ') && waText.includes('\nلازم يوصل: ') && waText.includes('رقم الطلب: WS-'), waUrl.slice(0, 60));
ok('customer page stays open after opening WhatsApp', page.url().includes('/order-sent/'));
if (popup) await popup.close();
ok('WhatsApp opened is not shown as delivered', await page.getByText('تأكد إنك ضغطت زر الإرسال').isVisible());
await page.screenshot({ path: 'screenshots/order-sent-wa.png', fullPage: true });

// count merchant orders = 1 (double click didn't duplicate)
await page.goto(BASE + '/dashboard/orders?f=all');
await page.getByRole('textbox', { name: 'بحث' }).fill('زبون المحل');
await page.waitForTimeout(300);
const n = await page.locator('a', { hasText: 'زبون المحل' }).count();
ok('double submit created exactly one order', n === 1, `count=${n}`);

// Assistant chat bot
await page.goto(BASE + '/');
await page.getByLabel('اكتب طلبك للمساعد').fill('توصيلي هلا');
await page.getByRole('button', { name: 'اسأل المساعد' }).click();
const dlg = page.getByRole('dialog', { name: 'مساعد الطلبات' });
await dlg.getByText('من وين منستلم').waitFor({ timeout: 5000 });
ok('assistant understands "توصيلي هلا" and asks from where', true);
const say = async (t) => { await dlg.getByLabel('رسالتك').fill(t); await dlg.getByRole('button', { name: 'إرسال' }).click(); await page.waitForTimeout(500); };
await say('دوار المحراب');
await say('حي الثورة');
await say('كرتونة صغيرة');
ok('assistant shows a summary with real actions', await dlg.getByText('هاد ملخص طلبك').isVisible() && await dlg.getByRole('button', { name: /ابعت عالواتساب/ }).isVisible());
await page.screenshot({ path: 'screenshots/assistant.png' });
await dlg.getByRole('button', { name: /كمّل الطلب/ }).click();
await page.waitForURL(/\/book/);
await page.waitForTimeout(800);
ok('assistant pre-fills the booking form', (await page.locator('input').evaluateAll((els) => els.map((e) => e.value))).includes('دوار المحراب'));
await page.goto(BASE + '/');

// PWA manifest + SW
const manifest = await (await page.request.get(BASE + '/manifest.webmanifest')).json();
ok('PWA manifest standalone with maskable icon', manifest.display === 'standalone' && manifest.icons.some((i) => i.purpose === 'maskable'));
const sw = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()));
ok('service worker registered', sw);

ok('no runtime errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
for (const r of results) console.log(r.join('  '));
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
