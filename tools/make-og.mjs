// Renders the 1200x630 share card used by the OG and Twitter meta tags.
// Run after changing the brand copy: node tools/make-og.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = fileURLToPath(new URL('../', import.meta.url));
const publicDir = path.join(root, 'public');
const types = { '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

let page_html = '';
const server = http.createServer((req, res) => {
  if (req.url === '/__og') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(page_html);
    return;
  }
  const file = path.join(publicDir, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(publicDir) || !fs.existsSync(file)) {
    res.writeHead(404);
    res.end('no');
    return;
  }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const html = `<!doctype html>
<html><head><meta charset="utf-8" />
<link rel="stylesheet" href="/fonts/fonts.css" />
<style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; overflow: hidden;
    background: radial-gradient(120% 90% at 50% -20%, #1F6E4E 0%, #07211A 62%);
    font-family: 'Instrument Sans', system-ui, sans-serif; color: #FFF6E3;
    display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 40px; padding: 56px 64px;
    position: relative;
  }
  body::after {
    content: ''; position: absolute; inset: 0;
    background: repeating-linear-gradient(122deg, rgba(255,246,227,.05) 0 1px, transparent 1px 11px);
  }
  .col { position: relative; z-index: 1; min-width: 0; }
  .brand { display: flex; align-items: center; gap: 12px; margin-bottom: 34px; }
  .brand svg { width: 46px; height: 46px; }
  .brand span { font-family: 'Bricolage Grotesque'; font-weight: 800; font-size: 34px; letter-spacing: -0.04em; }
  .brand b { color: #F6B325; }
  h1 { font-family: 'Bricolage Grotesque'; font-weight: 800; font-size: 58px; line-height: 0.95; letter-spacing: -0.04em; }
  h1 em { font-style: normal; color: #F6B325; display: block; }
  p { font-size: 20px; line-height: 1.45; color: rgba(255,246,227,.86); margin-top: 20px; max-width: 30ch; }
  .card {
    align-self: center; margin-right: 10px; min-width: 0; background: #FFF6E3; color: #0A1F18; border-radius: 26px; padding: 26px;
    box-shadow: 10px 10px 0 rgba(246,179,37,.9); border: 2px solid #05170F;
  }
  .eyebrow { font-size: 12px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: rgba(10,31,24,.62); }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 14px; }
  .num { font-family: 'Bricolage Grotesque'; font-weight: 800; letter-spacing: -0.04em; font-size: 34px; }
  .was { color: rgba(10,31,24,.4); text-decoration: line-through; }
  .now { color: #10402F; }
  .label { font-size: 11px; font-weight: 600; letter-spacing: .07em; text-transform: uppercase; color: rgba(10,31,24,.62); }
  .cap { margin-top: 20px; border-left: 4px solid #E0552F; background: rgba(224,85,47,.1); padding: 10px 12px; border-radius: 0 10px 10px 0; font-size: 14px; line-height: 1.45; }
  .cap b { font-weight: 700; }
</style></head>
<body>
  <div class="col">
    <div class="brand">
      <svg viewBox="0 0 512 512" fill="#FFF6E3"><g transform="translate(67.6 76.4) scale(0.736)"><rect x="42" y="64" width="428" height="54"/><path d="M42 200q0-16 16-16h30.2L108 198l19.8-14H158q16 0 16 16v208q0 16-16 16H58q-16 0-16-16Z"/><path d="M190 134q0-16 16-16h30.2L256 132l19.8-14H306q16 0 16 16v274q0 16-16 16H206q-16 0-16-16Z"/><path d="M338 200q0-16 16-16h30.2L404 198l19.8-14H454q16 0 16 16v208q0 16-16 16H354q-16 0-16-16Z"/></g></svg>
      <span>Bulk<b>Padi</b></span>
    </div>
    <h1>Set your cap.<em>The lot can't lock above it.</em></h1>
    <p>Every household names the highest price per bag it will accept. The agent fills the lot and refuses to lock it while one cap would be broken.</p>
  </div>
  <div class="col">
    <div class="card">
      <div class="eyebrow">Rice · 50 kg bag</div>
      <div class="row">
        <div><div class="label">Alone at retail</div><div class="num was">₦62,000</div></div>
        <div style="font-size:26px;color:#DF9A0B">→</div>
        <div><div class="label">Ten bags together</div><div class="num now">₦52,500</div></div>
      </div>
      <div class="cap"><b>Cap ₦54,000.</b> At 8 bags the lot reached ₦55,000, so the gate held it open. Nobody paid over their cap.</div>
    </div>
  </div>
</body></html>`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'],
});
page_html = html;
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${port}/__og`, { waitUntil: 'networkidle0' });
await page.evaluate(() => document.fonts.ready);
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: path.join(publicDir, 'og.png') });
await browser.close();
server.close();
console.log('wrote public/og.png');
