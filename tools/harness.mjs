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

// Two states cover every surface: a lot still collecting (gate open, no bills)
// and a locked lot (bills, member sheets, checkout). Both are built by the real
// engine, so the screens match what the app actually renders.
function seeded(orders) {
  const lots = {};
  for (const l of LOTS) lots[l.id] = resetLot(JSON.parse(JSON.stringify(l)));
  const now = new Date().toISOString();
  let rice = lots.rice;
  for (const [memberId, qty] of orders) rice = reduceLot(rice, { type: 'order', memberId, qty }, now).lot;
  return JSON.stringify({ lots: { ...lots, rice }, activeLotId: 'rice' });
}

export const STATES = {
  collecting: () => seeded([['amaka', 2], ['tunde', 2], ['ngozi', 2], ['bola', 2]]),
  locked: () => seeded([['amaka', 2], ['tunde', 2], ['ngozi', 2], ['chidi', 2], ['yemi', 2]]),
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

// Every screen the app can show. `reach` walks there like a person would.
export const SCREENS = [
  { name: 'landing', hash: '#/' },
  { name: 'board collecting', hash: '#/app', state: 'collecting' },
  { name: 'board locked', hash: '#/app', state: 'locked' },
  { name: 'bills', hash: '#/app', state: 'locked', reach: (p) => clickText(p, 'Bills') },
  { name: 'group', hash: '#/app', state: 'locked', reach: (p) => clickText(p, 'Group') },
  { name: 'order sheet', hash: '#/app', state: 'collecting', reach: (p) => clickText(p, '+ Add order') },
  {
    name: 'order sheet with a bad cap',
    hash: '#/app',
    state: 'collecting',
    reach: async (p) => {
      await clickText(p, '+ Add order');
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
  { name: 'member sheet', hash: '#/app', state: 'locked', reach: openUnpaidMember },
  {
    name: 'checkout sheet',
    hash: '#/app',
    state: 'locked',
    reach: async (p) => {
      await openUnpaidMember(p);
      await clickText(p, 'Open demo checkout');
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
  const bgOf = (node) => {
    let cur = node;
    while (cur) {
      const c = parse(getComputedStyle(cur).backgroundColor);
      if (c && c.a > 0.6) return c;
      cur = cur.parentElement;
    }
    return { r: 7, g: 33, b: 26, a: 1 };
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
  const host = el.closest('section, .sheet, .gate-locked, .hero-board, .log-card, .card');
  return {
    ratio: Number(ratio.toFixed(2)),
    size,
    large,
    min: large ? 3 : 4.5,
    text: el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 30),
    context: host ? '.' + String(host.className).split(' ').filter(Boolean).join('.') : 'page',
  };
}`;
