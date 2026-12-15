// Renders the site icons from public/favicon.svg and the approved app icon.
//   node tools/make-icons.mjs
// Produces public/favicon-32.png, public/favicon-16.png and public/apple-touch-icon.png.
// The SVG is rasterised once at 512 by Chrome, then downsampled with Lanczos, which
// keeps the bar edges clean at 16px instead of letting the browser guess.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, '..', 'public');
const svg = fs.readFileSync(path.join(publicDir, 'favicon.svg'), 'utf8');
// the approved app icon, kept in the repo so the build does not depend on a machine path
const appIcon = process.env.APP_ICON || path.join(here, '..', 'assets', 'appicon-source.png');

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb'],
});
const page = await browser.newPage();
await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`, { waitUntil: 'load' });
await page.evaluate(() => document.querySelector('svg').setAttribute('width', '512'));
await page.evaluate(() => document.querySelector('svg').setAttribute('height', '512'));
const big = path.join(publicDir, 'favicon-512.png');
await page.screenshot({ path: big, omitBackground: true });
await browser.close();

const py = `
from PIL import Image
big = Image.open(${JSON.stringify(big)}).convert('RGBA')
for size in (32, 16):
    out = big.resize((size, size), Image.LANCZOS)
    out.save(${JSON.stringify(publicDir)} + f'/favicon-{size}.png')
touch = Image.open(${JSON.stringify(appIcon)}).convert('RGBA').resize((180, 180), Image.LANCZOS)
touch.save(${JSON.stringify(publicDir)} + '/apple-touch-icon.png')
print('icons written')
`;
console.log(execFileSync('python3', ['-c', py], { encoding: 'utf8' }).trim());
fs.rmSync(big);
for (const f of ['favicon-32.png', 'favicon-16.png', 'apple-touch-icon.png']) {
  const p = path.join(publicDir, f);
  console.log(f, fs.statSync(p).size, 'bytes');
}
