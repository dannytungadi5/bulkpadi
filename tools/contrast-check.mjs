import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { LOTS } from '../src/engine/seed.js';
import { reduceLot, resetLot } from '../src/engine/lot.js';

const lots = {};
for (const l of LOTS) lots[l.id] = resetLot(JSON.parse(JSON.stringify(l)));
let cur = lots.rice;
const now = new Date().toISOString();
for (const [m, q] of [['amaka', 2], ['tunde', 2], ['ngozi', 2], ['bola', 2]]) cur = reduceLot(cur, { type: 'order', memberId: m, qty: q }, now).lot;
const mid = JSON.stringify({ lots: { ...lots, rice: cur }, activeLotId: 'rice' });
const lockedLots = { ...lots, rice: resetLot(JSON.parse(JSON.stringify(LOTS.find((l) => l.id === 'rice')))) };
let locked = lockedLots.rice;
for (const [m, q] of [['amaka', 2], ['tunde', 2], ['ngozi', 2], ['chi' + 'di', 2], ['yemi', 2]]) locked = reduceLot(locked, { type: 'order', memberId: m, qty: q }, now).lot;
const lockedState = JSON.stringify({ lots: { ...lockedLots, rice: locked }, activeLotId: 'rice' });
const seeded = mid;

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let f = path.join(dist, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });

const targets = [
  ['#/app', '.log-card .eyebrow'],
  ['#/app', '.board-source'],
  ['#/app', '.gate-foot'],
  ['#/app', '.cap-chip'],
  ['#/app', '.house-bags'],
  ['#/app', '.progress-gap'],
  ['#/', '.hero-num.was'],
  ['#/', '.hero-pact-tag'],
  ['#/app', '.bubble-time'],
  ['#/app', '.gate-card .eyebrow'],
  ['#/app', '.auto-lock'],
  ['#/app', '.houses-head .btn-gold', 'locked'],
  ['#/', '.hero-board .eyebrow'],
  ['#/', '.hero-board-foot'],
  ['#/', '.foot-note'],
];

for (const [hash, sel, variant] of targets) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  if (hash === '#/app') await page.evaluateOnNewDocument((v) => localStorage.setItem('bulkpadi.state.v1', v), variant === 'locked' ? lockedState : seeded);
  await page.goto(`http://127.0.0.1:${port}/${hash}`, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 250));
  if (sel.includes('bubble')) {
    await page.evaluate(() => [...document.querySelectorAll('.tab')].find((b) => b.textContent.includes('Group'))?.click());
    await new Promise((r) => setTimeout(r, 300));
  }
  const result = await page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const parts = m[1].split(',').map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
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
    const fg = parse(getComputedStyle(el).color);
    const bg = bgOf(el);
    const blend = (f, b) => ({ r: f.a * f.r + (1 - f.a) * b.r, g: f.a * f.g + (1 - f.a) * b.g, b: f.a * f.b + (1 - f.a) * b.b });
    const mix = blend(fg, bg);
    const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
    const l1 = lum(mix), l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const size = parseFloat(getComputedStyle(el).fontSize);
    const bold = Number(getComputedStyle(el).fontWeight) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    return { ratio: Number(ratio.toFixed(2)), size, large, text: el.textContent.trim().slice(0, 24) };
  }, sel);
  if (!result) { console.log(`${sel}: not found`); await page.close(); continue; }
  const min = result.large ? 3 : 4.5;
  console.log(`${result.ratio >= min ? 'PASS' : 'FAIL'} ${sel} (${result.size}px${result.large ? ', large' : ''}) ${result.ratio}:1 min ${min} — "${result.text}"`);
  await page.close();
}
await browser.close();
server.close();
