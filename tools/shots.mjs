// Screenshot harness: serves the built app, seeds real engine state, captures views.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { LOTS } from '../src/engine/seed.js';
import { reduceLot, resetLot } from '../src/engine/lot.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, '..', 'dist');
const outDir = process.env.SHOT_DIR || path.join(here, '..', 'shots');
fs.mkdirSync(outDir, { recursive: true });

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(dist, urlPath === '/' ? 'index.html' : urlPath);
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(dist, 'index.html');
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const clone = (v) => JSON.parse(JSON.stringify(v));
const at = (n) => new Date(Date.UTC(2026, 11, 15, 9, 0 + n, 0)).toISOString();

function baseLots() {
  const lots = {};
  for (const lot of LOTS) lots[lot.id] = resetLot(clone(lot));
  return lots;
}

let clock = 0;
function apply(lot, steps) {
  let current = lot;
  steps.forEach((step) => {
    const res = reduceLot(current, step, at(clock++));
    if (res.error) throw new Error(`seed step failed: ${res.error}`);
    current = res.lot;
  });
  return current;
}

const ORDER = (memberId, qty) => ({ type: 'order', memberId, qty });

function stateFor(kind) {
  const lots = baseLots();
  if (kind === 'empty') return { lots, activeLotId: 'rice' };

  const mid = [
    ORDER('amaka', 2),
    ORDER('tunde', 2),
    ORDER('ngozi', 2),
    ORDER('bola', 2),
  ];
  if (kind === 'partial') {
    lots.rice = apply(lots.rice, [ORDER('amaka', 2), ORDER('tunde', 1)]);
    return { lots, activeLotId: 'rice' };
  }
  if (kind === 'mid') {
    lots.rice = apply(lots.rice, mid);
    return { lots, activeLotId: 'rice' };
  }

  const full = [
    ...mid,
    { type: 'cancel', memberId: 'bola' },
    ORDER('chidi', 2),
    ORDER('yemi', 2),
  ];
  lots.rice = apply(lots.rice, full);
  if (kind === 'locked') {
    lots.rice = apply(lots.rice, [
      { type: 'pay', memberId: 'amaka', method: 'card' },
      { type: 'pay', memberId: 'ngozi', method: 'transfer' },
    ]);
  }
  return { lots, activeLotId: 'rice' };
}

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });

  const errors = [];
  const shots = [];

  async function shoot(name, { hash = '#/app', state = null, width = 390, height = 844, full = false, act = null }) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`);
    });
    await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: width < 700 });
    if (state) {
      await page.evaluateOnNewDocument((s) => {
        window.localStorage.setItem('bulkpadi.state.v1', s);
      }, JSON.stringify(state));
    }
    await page.goto(`${base}/${hash}`, { waitUntil: 'networkidle0' });
    await page.evaluate(() => document.fonts.ready);
    await new Promise((r) => setTimeout(r, 500));
    if (act) await act(page);
    await new Promise((r) => setTimeout(r, 650));
    const file = path.join(outDir, `${name}.png`);
    await page.screenshot({ path: file, fullPage: full });
    shots.push(file);
    await page.close();
  }

  await shoot('01-landing-mobile', { hash: '#/', state: stateFor('empty'), full: true });
  await shoot('02-board-empty', { state: stateFor('empty') });
  await shoot('03-board-gate-blocked', { state: stateFor('mid') });
  await shoot('03b-board-full', { state: stateFor('mid'), height: 1500 });
  await shoot('04-board-locked', { state: stateFor('locked') });
  await shoot('04b-board-locked-full', { state: stateFor('locked'), height: 1500 });
  await shoot('05-bills', {
    state: stateFor('locked'),
    act: async (page) => {
      await page.evaluate(() => {
        const btn = [...document.querySelectorAll('.tab')].find((b) => b.textContent.includes('Bills'));
        btn?.click();
      });
    },
  });
  await shoot('06-group', {
    state: stateFor('locked'),
    act: async (page) => {
      await page.evaluate(() => {
        const btn = [...document.querySelectorAll('.tab')].find((b) => b.textContent.includes('Group'));
        btn?.click();
      });
    },
  });
  await shoot('07-checkout', {
    state: stateFor('locked'),
    act: async (page) => {
      await page.evaluate(() => {
        const btn = [...document.querySelectorAll('.tab')].find((b) => b.textContent.includes('Bills'));
        btn?.click();
      });
      await new Promise((r) => setTimeout(r, 350));
      await page.evaluate(() => {
        document.querySelector('.bill-row.unpaid .btn-gold')?.click();
      });
    },
  });
  await shoot('08-add-order-sheet', {
    state: stateFor('mid'),
    act: async (page) => {
      await page.evaluate(() => {
        [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+ Add order')?.click();
      });
    },
  });
  await shoot('08b-cap-error', {
    state: stateFor('mid'),
    act: async (page) => {
      await page.evaluate(() => {
        [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+ Add order')?.click();
      });
      await new Promise((r) => setTimeout(r, 350));
      await page.evaluate(() => {
        const input = document.querySelector('.sheet .cap-input input');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, '30000');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    },
  });
  await shoot('09-board-desktop', { state: stateFor('mid'), width: 1280, height: 900 });
  await shoot('10-board-landscape', { state: stateFor('mid'), width: 844, height: 390 });
  await shoot('11-landing-desktop', { hash: '#/', state: stateFor('empty'), width: 1280, height: 900, full: true });

  await shoot('15-household-cancel', {
    state: stateFor('partial'),
    act: async (page) => {
      await page.evaluate(() => document.querySelectorAll('.house-card')[0]?.click());
    },
  });
  await shoot('16-cancel-confirm', {
    state: stateFor('partial'),
    act: async (page) => {
      await page.evaluate(() => document.querySelectorAll('.house-card')[0]?.click());
      await new Promise((r) => setTimeout(r, 400));
      await page.evaluate(() => {
        [...document.querySelectorAll('.sheet button')].find((b) => b.textContent.includes("Cancel this household's order"))?.click();
      });
    },
  });

  await browser.close();
  server.close();

  console.log(JSON.stringify({ shots, errors }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
