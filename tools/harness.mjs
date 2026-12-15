// Shared browser harness for the visual checks: a static server over dist/, the
// two seeded states the checks need, and a navigator that can put the app on any
// screen (tab, sheet, error state) the same way a person would get there.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { LOTS } from '../src/engine/seed.js';
import { reduceLot, resetLot } from '../src/engine/lot.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const dist = path.join(here, '..', 'dist');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

export function serve() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(dist, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(dist, 'index.html');
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ port: server.address().port, close: () => server.close() }));
  });
}

// One builder covers every surface the app can show: orders with their caps, an
// optional automatic lock once the target is full, then payments.
function build({ orders = [], pay = [] } = {}) {
  const lots = {};
  for (const l of LOTS) lots[l.id] = resetLot(JSON.parse(JSON.stringify(l)));
  const now = new Date().toISOString();
  let rice = lots.rice;
  for (const o of orders) rice = reduceLot(rice, { type: 'order', ...o }, now).lot;
  for (const memberId of pay) rice = reduceLot(rice, { type: 'pay', memberId, method: 'transfer' }, now).lot;
  return JSON.stringify({ lots: { ...lots, rice }, activeLotId: 'rice' });
}

const ORDERS_COLLECTING = [
  { memberId: 'amaka', qty: 2 },
  { memberId: 'tunde', qty: 2 },
  { memberId: 'ngozi', qty: 2 },
  { memberId: 'bola', qty: 2 },
];
const ORDERS_LOCKED = [
  { memberId: 'amaka', qty: 2 },
  { memberId: 'tunde', qty: 2 },
  { memberId: 'ngozi', qty: 2 },
  { memberId: 'chidi', qty: 2 },
  { memberId: 'yemi', qty: 2 },
];

export const STATES = {
  empty: () => build(),
  collecting: () => build({ orders: ORDERS_COLLECTING }),
  // a household whose cap sits under the current price: the gate holds the line
  capBlocked: () => build({ orders: [{ memberId: 'amaka', qty: 2, capPerUnit: 56000 }, { memberId: 'tunde', qty: 2 }] }),
  locked: () => build({ orders: ORDERS_LOCKED }),
  allPaid: () => build({ orders: ORDERS_LOCKED, pay: ['amaka', 'tunde', 'ngozi', 'chidi', 'yemi'] }),
};

export async function launch() {
  return puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const clickText = (page, text) =>
  page.evaluate((t) => {
    const el = [...document.querySelectorAll('button, .tab')].find((b) => b.textContent.trim().includes(t));
    if (!el) throw new Error(`no control with text "${t}"`);
    el.click();
  }, text);

// Every screen the app can show, reached the way a person would reach it.
const openMember = (index) => (p) => p.evaluate((i) => document.querySelectorAll('.house-card')[i].click(), index);

// The member sheet only offers a checkout for a household that still owes, so
// walk the houses until one does.
async function openUnpaidMember(page) {
  const count = await page.evaluate(() => document.querySelectorAll('.house-card').length);
  for (let i = 0; i < count; i += 1) {
    await page.evaluate((idx) => document.querySelectorAll('.house-card')[idx].click(), i);
    await sleep(280);
    const offers = await page.evaluate(() => [...document.querySelectorAll('.sheet button')].some((b) => b.textContent.includes('Open demo checkout')));
    if (offers) return;
    await page.evaluate(() => document.querySelector('.sheet .icon-btn[aria-label="Close"]')?.click());
    await sleep(200);
  }
  throw new Error('no unpaid household to open a checkout for');
}

const openOrderSheet = (p) => clickText(p, '+ Add order');

export const SCREENS = [
  { name: 'landing', hash: '#/' },
  { name: 'board empty', hash: '#/app', state: 'empty' },
  { name: 'board collecting', hash: '#/app', state: 'collecting' },
  { name: 'board cap blocked', hash: '#/app', state: 'capBlocked' },
  { name: 'board locked', hash: '#/app', state: 'locked' },
  { name: 'bills empty', hash: '#/app', state: 'collecting', reach: (p) => clickText(p, 'Bills') },
  { name: 'bills with bills to pay', hash: '#/app', state: 'locked', reach: (p) => clickText(p, 'Bills') },
  { name: 'bills all paid', hash: '#/app', state: 'allPaid', reach: (p) => clickText(p, 'Bills') },
  { name: 'group collecting', hash: '#/app', state: 'collecting', reach: (p) => clickText(p, 'Group') },
  { name: 'group locked', hash: '#/app', state: 'locked', reach: (p) => clickText(p, 'Group') },
  { name: 'group all paid', hash: '#/app', state: 'allPaid', reach: (p) => clickText(p, 'Group') },
  { name: 'order sheet', hash: '#/app', state: 'collecting', reach: openOrderSheet },
  {
    name: 'order sheet with a bad cap',
    hash: '#/app',
    state: 'collecting',
    reach: async (p) => {
      await openOrderSheet(p);
      await sleep(250);
      const input = await p.$('.sheet .cap-input input');
      await input.click();
      await p.keyboard.down('Control');
      await p.keyboard.press('KeyA');
      await p.keyboard.up('Control');
      await p.keyboard.type('1000');
      await sleep(200);
    },
  },
  { name: 'member sheet with an order', hash: '#/app', state: 'collecting', reach: openMember(0) },
  {
    name: 'reset confirm',
    hash: '#/app',
    state: 'collecting',
    reach: (p) => p.evaluate(() => [...document.querySelectorAll('.log-card .link-btn')].find((b) => b.textContent.includes('Reset lot')).click()),
  },
  {
    name: 'run demo confirm',
    hash: '#/app',
    state: 'collecting',
    reach: (p) => p.evaluate(() => document.querySelector('.demo-btn').click()),
  },
  {
    name: 'cancel confirm',
    hash: '#/app',
    state: 'collecting',
    reach: async (p) => {
      await openMember(0)(p);
      await sleep(300);
      await clickText(p, "Cancel this household's order");
    },
  },
  { name: 'member sheet paid household', hash: '#/app', state: 'locked', reach: openMember(0) },
  {
    name: 'checkout by transfer',
    hash: '#/app',
    state: 'locked',
    reach: async (p) => {
      await openUnpaidMember(p);
      await clickText(p, 'Open demo checkout');
    },
  },
  {
    name: 'checkout by card',
    hash: '#/app',
    state: 'locked',
    reach: async (p) => {
      await openUnpaidMember(p);
      await clickText(p, 'Open demo checkout');
      await sleep(300);
      await p.evaluate(() => document.querySelectorAll('.sheet .method')[1].click());
    },
  },
  {
    name: 'checkout done',
    hash: '#/app',
    state: 'locked',
    reach: async (p) => {
      await openUnpaidMember(p);
      await clickText(p, 'Open demo checkout');
      await sleep(300);
      await clickText(p, 'Pay ₦');
      await sleep(1600);
    },
  },
];

// Open one screen and hand the page back, ready to measure.
export async function openScreen(browser, port, screen, viewport = { width: 390, height: 844 }) {
  const page = await browser.newPage();
  await page.setViewport({ width: viewport.width, height: viewport.height, deviceScaleFactor: 1, isMobile: viewport.width < 700, hasTouch: viewport.width < 700 });
  if (screen.state) {
    const value = STATES[screen.state]();
    await page.evaluateOnNewDocument((v) => window.localStorage.setItem('bulkpadi.state.v1', v), value);
  }
  await page.goto(`http://127.0.0.1:${port}/${screen.hash}`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(200);
  if (screen.reach) {
    await screen.reach(page);
    await sleep(300);
  }
  return page;
}

// Colour maths, run inside the page: resolve the ink, blend it over the nearest
// opaque surface behind it, and return a WCAG contrast ratio.
export const CONTRAST_FN = `(el) => {
  const parse = (c) => {
    const m = c.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(',').map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  // composite every background between the element and the page, so a 16% tint
  // over cream is measured as the colour it actually is, not as cream
  const bgOf = (node) => {
    const chain = [];
    let cur = node;
    while (cur && cur.nodeType === 1) {
      chain.push(parse(getComputedStyle(cur).backgroundColor));
      cur = cur.parentElement;
    }
    let bg = { r: 7, g: 33, b: 26, a: 1 };
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      const c = chain[i];
      if (!c || c.a === 0) continue;
      bg = { r: c.a * c.r + (1 - c.a) * bg.r, g: c.a * c.g + (1 - c.a) * bg.g, b: c.a * c.b + (1 - c.a) * bg.b, a: 1 };
    }
    return bg;
  };
  const blend = (f, b) => ({ r: f.a * f.r + (1 - f.a) * b.r, g: f.a * f.g + (1 - f.a) * b.g, b: f.a * f.b + (1 - f.a) * b.b });
  const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const cs = getComputedStyle(el);
  const fg = parse(cs.color);
  const bg = bgOf(el);
  const l1 = lum(blend(fg, bg));
  const l2 = lum(bg);
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  const size = parseFloat(cs.fontSize);
  const bold = Number(cs.fontWeight) >= 700;
  const large = size >= 24 || (bold && size >= 18.66);
  const host = el.closest('section, .sheet, .gate-locked, .hero-board, .log-card, .toast, .demo-note-bar, .bubble, .card');
  const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
  return {
    ratio: Number(ratio.toFixed(2)),
    size,
    large,
    min: large ? 3 : 4.5,
    text: (own || el.textContent).trim().replace(/\\s+/g, ' ').slice(0, 30),
    context: host ? '.' + String(host.className).split(' ').filter(Boolean).join('.') : 'page',
    tag: el.tagName.toLowerCase(),
    cls: String(el.className || '').split(' ').filter(Boolean).slice(0, 2).join('.'),
    isLabel: el.classList.contains('eyebrow'),
    inControl: Boolean(el.closest('button, a[href], [role="button"], .tab, .link-btn, label.auto-lock')),
  };
}`;
