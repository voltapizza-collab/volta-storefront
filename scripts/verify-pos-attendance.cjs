const { chromium } = require(process.env.POS_PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const assets =
  process.env.POS_TEST_ASSETS || path.resolve(__dirname, '../native/sunmi-v3/build/packaged/assets/pos');
(async () => {
  const browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 720 }, isMobile: true });
    page.setDefaultTimeout(6000);
    const files = [];
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.hostname !== 'pos.volta.invalid') return r.fulfill({ json: {} });
      files.push(u.pathname);
      const f = path.join(assets, u.pathname === '/' ? 'index.html' : u.pathname);
      return r.fulfill({
        body: fs.readFileSync(f),
        contentType: f.endsWith('.js')
          ? 'application/javascript'
          : f.endsWith('.html')
            ? 'text/html'
            : f.endsWith('.css')
              ? 'text/css'
              : 'application/octet-stream',
      });
    });
    await page.addInitScript(() => {
      const order = {
        id: 732,
        code: 'WEB-732',
        date: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        total: 5,
        status: 'PAID',
        delivery: 'PICKUP',
        customerData: { name: 'Prueba', paymentMode: 'card', paymentStatus: 'paid' },
        products: [{ name: 'Prueba', quantity: 1, price: 5 }],
      };
      window.testCalls = [];
      window.testOrder = false;
      window.VoltaNative = {
        call(id, op, raw) {
          const b = JSON.parse(raw);
          window.testCalls.push(op === 'request' ? b.path : op);
          let data = {};
          if (op === 'restore')
            data = { storeId: 1, partnerId: 1, storeName: 'Local de prueba', partnerName: 'Prueba' };
          if (op === 'printerStatus') data = { realConnected: true, label: 'SUNMI' };
          if (op === 'updateStatus') data = { state: 'idle', versionName: 'prueba' };
          if (op === 'request') {
            if (b.path === '/api/attendance/punches') {
              window.heldPunch = () =>
                window.__voltaResult(id, {
                  status: 200,
                  data: { at: new Date().toISOString(), name: 'Persona', zone: 'Europe/Madrid' },
                });
              return;
            }
            if (b.path.includes('/pending')) data = { items: window.testOrder ? [order] : [] };
            else if (b.path.includes('/presence/')) data = { presence: { activeVisitors: 0 } };
            else if (b.path.endsWith('/stores/1'))
              data = { id: 1, active: true, acceptingOrders: true, operationsPaused: false };
            else if (b.path.endsWith('/ready')) {
              window.testOrder = false;
              data = { notification: { queued: true } };
            } else data = [];
          }
          setTimeout(() => window.__voltaResult(id, { status: 200, data }), 30);
        },
      };
    });
    await page.goto('https://pos.volta.invalid/');
    const button = page.getByRole('button', { name: 'Marcar jornada', exact: true });
    await button.waitFor();
    const initial = files.filter((f) => f.endsWith('.js')).length;
    assert.equal(
      await page.evaluate(() => window.testCalls.filter((c) => c.includes('attendance')).length),
      0,
    );
    await button.click();
    await page.getByLabel('PIN personal').fill('123456');
    assert.ok(files.filter((f) => f.endsWith('.js')).length > initial);
    await page.getByRole('button', { name: 'Entrada', exact: true }).click();
    await page.waitForFunction(() => !!window.heldPunch);
    await page.evaluate(() => {
      window.testOrder = true;
      window.dispatchEvent(new Event('focus'));
    });
    await page.locator('.pos-newOrderAcceptBtn').waitFor();
    await page.getByRole('dialog', { name: 'Control horario' }).waitFor({ state: 'detached' });
    await page.locator('.pos-newOrderAcceptBtn').click({ force: true });
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await page.locator('.pos-orderCard').click();
    await page.getByRole('button', { name: 'Imprimir', exact: true }).click();
    await page.locator('.pos-printStatus--success').waitFor();
    await page.getByRole('button', { name: 'Ready', exact: true }).click();
    await page.getByRole('button', { name: /marcar listo/i }).click();
    await page.waitForFunction(() => window.testCalls.some((c) => c.endsWith('/ready')));
    await page.evaluate(() => window.heldPunch());
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        initialAttendanceRequests: 0,
        lazyModalLoaded: true,
        incomingOrderPreempted: true,
        printedAndReadyWhilePunchPending: true,
        errors: errors.length,
      }),
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
