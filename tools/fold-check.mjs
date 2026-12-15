// Measures where the Price pact panel lands in the first screen, at the sizes that matter.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { LOTS } from '../src/engine/seed.js';
import { reduceLot, resetLot } from '../src/engine/lot.js';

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

const lots = {};
for (const l of LOTS) lots[l.id] = resetLot(JSON.parse(JSON.stringify(l)));
const now = new Date().toISOString();
let cur = lots.rice;
for (const [m, q] of [['amaka', 2], ['tunde', 2], ['ngozi', 2], ['bola', 2]]) {
  cur = reduceLot(cur, { type: 'order', memberId: m, qty: q }, now).lot;
}
lots.rice = cur;
const payload = JSON.stringify({ lots, activeLotId: 'rice' });

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const outDir = process.env.SHOT_DIR || path.join(fileURLToPath(new URL('../shots/', import.meta.url)));

for (const [w, h] of [[1280, 900], [1280, 800], [1440, 900], [390, 844]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: w < 700 ? 2 : 1, isMobile: w < 700 });
  await page.evaluateOnNewDocument((s) => localStorage.setItem('bulkpadi.state.v1', s), payload);
  await page.goto(`http://127.0.0.1:${port}/#/app`, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 350));
  const info = await page.evaluate(() => {
    const gate = document.querySelector('.gate-card')?.getBoundingClientRect();
    const cta = document.querySelector('.gate-card .btn')?.getBoundingClientRect();
    return {
      gateTop: Math.round(gate?.top ?? -1),
      gateBottom: Math.round(gate?.bottom ?? -1),
      ctaBottom: Math.round(cta?.bottom ?? -1),
      viewport: window.innerHeight,
      docHeight: document.documentElement.scrollHeight,
      hOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  console.log(`${w}x${h}`, JSON.stringify(info), info.ctaBottom <= info.viewport ? 'PACT VISIBLE' : 'BELOW FOLD');
  if (w !== 390) await page.screenshot({ path: path.join(outDir, `fold-${w}x${h}.png`) });
  await page.close();
}

await browser.close();
server.close();
