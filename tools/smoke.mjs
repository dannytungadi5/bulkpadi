// Functional smoke test: drives the real UI in Chrome and asserts the engine's
// promises hold in the browser, not just in unit tests.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, '..', 'dist');
const outDir = process.env.SHOT_DIR || path.join(here, '..', 'shots');
fs.mkdirSync(outDir, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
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

async function state(page) {
  return page.evaluate(() => JSON.parse(window.localStorage.getItem('bulkpadi.state.v1')));
}

async function main() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  await page.goto(`${base}/#/app`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);

  // 1. manual order through the sheet
  await page.evaluate(() => {
    [...document.querySelectorAll('.tab')].find((b) => b.textContent.includes('Order'))?.click();
  });
  await sleep(400);
  const sheetOpen = await page.$('.sheet');
  check('order sheet opens', Boolean(sheetOpen));
  await page.evaluate(() => {
    const add = [...document.querySelectorAll('.sheet button')].find((b) => b.textContent.startsWith('Add 1 bag'));
    add?.click();
  });
  await sleep(400);
  let s = await state(page);
  check('order recorded through the UI', s.lots.rice.members.find((m) => m.id === 'amaka').qty === 1);

  // 2. run the scripted demo end to end
  await page.evaluate(() => {
    [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Run demo')?.click();
  });
  let locked = false;
  let midShot = false;
  for (let i = 0; i < 40; i += 1) {
    await sleep(500);
    s = await state(page);
    const lot = s.lots.rice;
    if (!midShot && lot.members.reduce((n, m) => n + (m.status === 'cancelled' ? 0 : m.qty), 0) === 8 && !lot.lock) {
      await page.screenshot({ path: path.join(outDir, '12-demo-mid-run.png') });
      midShot = true;
    }
    if (lot.lock) { locked = true; break; }
  }
  s = await state(page);
  const lot = s.lots.rice;
  check('demo fills and locks the lot', locked, `${lot.lock?.qty} bags at ₦${lot.lock?.unitPrice}`);
  check('bills issued to 5 households', lot.bills.length === 5, `${lot.bills.length} bills`);
  check('bill total equals lot total', lot.bills.reduce((a, b) => a + b.amount, 0) === lot.lock.total, `₦${lot.lock.total}`);
  await page.screenshot({ path: path.join(outDir, '13-demo-locked.png') });

  // 3. demo checkout through the UI
  await page.evaluate(() => {
    [...document.querySelectorAll('.tab')].find((b) => b.textContent.includes('Bills'))?.click();
  });
  await sleep(400);
  await page.evaluate(() => document.querySelector('.bill-row.unpaid .btn-gold')?.click());
  await sleep(400);
  await page.evaluate(() => {
    [...document.querySelectorAll('.sheet button')].find((b) => b.textContent.startsWith('Pay ₦'))?.click();
  });
  await sleep(1800);
  s = await state(page);
  const paid = s.lots.rice.bills.filter((b) => b.status === 'paid');
  check('checkout records a payment', paid.length === 1, paid[0]?.reference);
  await page.screenshot({ path: path.join(outDir, '14-paid.png') });
  await page.evaluate(() => {
    [...document.querySelectorAll('.sheet button')].find((b) => b.textContent.trim() === 'Done')?.click();
  });

  // 4. cancel before lock is free; after lock it is refused
  await page.evaluate(() => {
    [...document.querySelectorAll('.tab')].find((b) => b.textContent.includes('Lot board'))?.click();
  });
  await sleep(300);
  await page.evaluate(() => {
    const card = document.querySelector('.house-card');
    card?.click();
  });
  await sleep(400);
  const cancelVisible = await page.evaluate(() => document.body.innerText.includes('Cancel this household'));
  check('cancel is not offered after lock', !cancelVisible);
  await page.evaluate(() => document.querySelector('.sheet .icon-btn')?.click());

  // 5. reload keeps state
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(400);
  s = await state(page);
  check('state survives a reload', Boolean(s.lots.rice.lock) && s.lots.rice.bills.length === 5);

  check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  server.close();

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
