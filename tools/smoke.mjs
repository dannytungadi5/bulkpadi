// Functional smoke test: drives the real UI in Chrome and asserts the promises the
// app makes, including the ones the audit found broken (blank screen on auto-lock,
// cross-tab overwrite, corrupt saved state, a cap that can never be met).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, '..', 'dist');
const outDir = process.env.SHOT_DIR || path.join(here, '..', 'shots');
fs.mkdirSync(outDir, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(dist, urlPath === '/' ? 'index.html' : urlPath);
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const results = [];
const check = (name, pass, extra = '') => {
  results.push({ name, pass, extra });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });
  const errors = [];
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  const state = () => page.evaluate(() => JSON.parse(window.localStorage.getItem('bulkpadi.state.v1')));
  const clickText = (text) => page.evaluate((t) => {
    const el = [...document.querySelectorAll('button')].find((b) => b.textContent.trim().includes(t));
    if (!el) throw new Error(`no button with text ${t}`);
    el.click();
  }, text);
  const renders = () => page.evaluate(() => Boolean(document.querySelector('.board-card')) && document.body.innerText.length > 200);

  await page.goto(`${base}/#/app`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);

  // 1. an order through the sheet
  await clickText('Order');
  await sleep(350);
  check('order sheet opens', Boolean(await page.$('.sheet')));
  const focusedInside = await page.evaluate(() => document.querySelector('.sheet')?.contains(document.activeElement));
  check('focus moves into the sheet', focusedInside);
  await clickText('Add 1 bag');
  await sleep(350);
  check('order recorded through the UI', (await state()).lots.rice.members.find((m) => m.id === 'amaka').qty === 1);

  // 2. a cap under the deepest price is refused with a reason
  await clickText('+ Add order');
  await sleep(300);
  await page.evaluate(() => {
    const input = document.querySelector('.sheet .cap-input input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '30000');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(250);
  const capMsg = await page.evaluate(() => document.querySelector('.sheet .field-error')?.textContent || '');
  const submitDisabled = await page.evaluate(() => document.querySelector('.sheet .btn-primary')?.disabled);
  check('cap under the floor is explained, not accepted', /below the lowest price/i.test(capMsg) && submitDisabled === true, capMsg.slice(0, 70));

  // 3. clearing the cap field does not silently save ₦1
  await page.evaluate(() => {
    const input = document.querySelector('.sheet .cap-input input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(200);
  const emptyMsg = await page.evaluate(() => document.querySelector('.sheet .field-error')?.textContent || '');
  check('an empty cap field is refused', /Enter a price cap/i.test(emptyMsg), emptyMsg);
  await page.keyboard.press('Escape');
  await sleep(200);

  // 4. the auto-lock toggle no longer blanks the app (K1)
  await page.evaluate(() => document.querySelector('.auto-lock input')?.click());
  await sleep(350);
  check('auto-lock toggle keeps the app on screen', await renders());
  await page.evaluate(() => document.querySelector('.auto-lock input')?.click());
  await sleep(250);

  // 5. a saved state with the wrong shape does not blank the app (T2)
  await page.evaluate(() => window.localStorage.setItem('bulkpadi.state.v1', '{"lots":{"rice":{"members":"oops"}},"activeLotId":"rice"}'));
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(400);
  check('corrupt saved data falls back to a clean lot', await renders());
  const recoveredNotice = await page.evaluate(() => document.querySelector('.toast')?.textContent || '');
  check('and the user is told', /started fresh|could not be read/i.test(recoveredNotice), recoveredNotice.slice(0, 60));

  // 6. two tabs do not silently overwrite each other (T1) and do not chatter (N2)
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  await page.evaluate(() => {
    window.__writes = 0;
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function patched(...args) {
      if (args[0] === 'bulkpadi.state.v1') window.__writes += 1;
      return original.apply(this, args);
    };
  });
  const second = await browser.newPage();
  await second.setViewport({ width: 390, height: 844 });
  await second.goto(`${base}/#/app`, { waitUntil: 'networkidle0' });
  await sleep(300);
  await clickText('Order');
  await sleep(250);
  await clickText('Add 1 bag');
  await sleep(600);
  const secondSeesIt = await second.evaluate(() => document.body.innerText.includes('1 in · 1/8 bags'));
  check('a second tab picks up the order from the first', secondSeesIt);
  const writes = await page.evaluate(() => window.__writes);
  check('one change means one write, not a burst', writes <= 2, `${writes} write(s)`);
  await sleep(900);
  const noise = await page.evaluate(() => document.querySelector('.toast')?.textContent || '');
  check('the other tab does not nag on every change', noise === '', noise.slice(0, 50));
  await second.close();

  // 7. the scripted demo fills and locks the lot
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(300);
  await clickText('Run demo');
  await sleep(400);
  const demoAsked = await page.evaluate(() => Boolean(document.querySelector('.sheet')));
  check('run demo asks before it clears a lot with progress', demoAsked);
  if (demoAsked) await clickText('Yes, run the demo');
  let locked = false;
  for (let i = 0; i < 40; i += 1) {
    await sleep(500);
    const s = await state();
    if (s?.lots?.rice?.lock) { locked = true; break; }
  }
  const lot = (await state()).lots.rice;
  check('demo fills and locks the lot', locked, `${lot.lock?.qty} bags at ₦${lot.lock?.unitPrice}`);
  check('bills issued to 5 households', lot.bills.length === 5);
  check('bill total equals lot total', lot.bills.reduce((a, b) => a + b.amount, 0) === lot.lock.total);
  await page.screenshot({ path: path.join(outDir, '13-demo-locked.png') });

  // 8. after the lock the order controls are closed (S5)
  const addDisabled = await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Lot locked'))?.disabled);
  const navDisabled = await page.evaluate(() => document.querySelector('.tab-add')?.disabled);
  check('add-order is closed after the lock', addDisabled === true && navDisabled === true);

  // 9. the demo checkout records a payment
  await clickText('Bills');
  await sleep(400);
  await page.evaluate(() => document.querySelector('.bill-row.unpaid .btn-gold')?.click());
  await sleep(400);
  await clickText('Pay ₦');
  await sleep(1800);
  const paid = (await state()).lots.rice.bills.filter((b) => b.status === 'paid');
  check('checkout records a payment', paid.length === 1, paid[0]?.reference);
  await clickText('Done');
  await sleep(200);

  // 10. the announcement region exists and carries the lock (S2)
  const live = await page.evaluate(() => {
    const el = document.querySelector('[aria-live="polite"]');
    return el ? { exists: true, text: el.textContent } : { exists: false, text: '' };
  });
  check('screen readers get a live status region', live.exists && live.text.length > 0, live.text.slice(0, 70));

  // 11. state survives a reload
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(400);
  const afterReload = await state();
  check('state survives a reload', Boolean(afterReload.lots.rice.lock) && afterReload.lots.rice.bills.length === 5);

  check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  server.close();

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
