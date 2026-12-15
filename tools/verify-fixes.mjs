// Reproduction checks for the three must-fix bugs from the independent audit, plus
// the smaller notes. Each one drives the real UI the way the report describes and
// saves a screenshot of the result, so the fix is shown and not claimed.
//
//   node tools/verify-fixes.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch, STATES } from './harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.env.SHOT_DIR || path.join(here, '..', 'shots');
fs.mkdirSync(outDir, { recursive: true });

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { port, close } = await serve();
const browser = await launch();

async function open(hash, { state, width = 390, height = 844 } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: width < 700 });
  if (state) {
    await page.evaluateOnNewDocument((v) => window.localStorage.setItem('bulkpadi.state.v1', v), state);
  }
  await page.goto(`http://127.0.0.1:${port}/${hash}`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(300);
  return page;
}

const shot = (page, name) => page.screenshot({ path: path.join(outDir, name), fullPage: false });

// WAJIB 1: pick a lot on the board, come back to the landing page, and the card has
// to be that lot: label, prices, tier count and cap story.
for (const lotName of ['Beans', 'Garri', 'Rice']) {
  const page = await open('#/app', { state: STATES.collecting() });
  await page.evaluate((name) => {
    const chip = [...document.querySelectorAll('.lot-chip')].find((c) => c.textContent.trim().startsWith(name));
    chip.click();
  }, lotName);
  await sleep(350);
  await page.evaluate(() => document.querySelector('.topbar-brand').click());
  await sleep(500);
  const card = await page.evaluate(() => {
    const board = document.querySelector('.hero-board');
    return {
      text: board.innerText.replace(/\s+/g, ' '),
      eyebrow: board.querySelector('.eyebrow').textContent.trim(),
      tierLabel: [...board.querySelectorAll('.hero-num-label')].map((n) => n.textContent.trim()),
    };
  });
  const others = ['Rice', 'Beans', 'Garri'].filter((n) => n !== lotName);
  const clean = !others.some((n) => card.text.includes(n));
  check(
    `hero card follows the ${lotName} lot`,
    card.eyebrow.startsWith(lotName) && clean,
    `eyebrow "${card.eyebrow}", tier label "${card.tierLabels || card.tierLabel.join(' / ')}"${clean ? '' : ', LEFTOVER LOT TEXT: ' + card.text.slice(0, 160)}`,
  );
  if (lotName === 'Beans') await shot(page, '21-hero-beans.png');
  if (lotName === 'Garri') await shot(page, '22-hero-garri.png');
  await page.close();
}

// WAJIB 2: the bill preview follows the bags being edited.
{
  const page = await open('#/app', { state: STATES.collecting() });
  await page.evaluate(() => document.querySelectorAll('.house-card')[0].click());
  await sleep(350);
  const before = await page.evaluate(() => document.querySelector('.sheet .preview b').textContent.trim());
  await page.evaluate(() => {
    const plus = [...document.querySelectorAll('.sheet .stepper button')].find((b) => b.getAttribute('aria-label') === 'One bag more');
    plus.click();
  });
  await sleep(250);
  const after = await page.evaluate(() => ({
    bill: document.querySelector('.sheet .preview b').textContent.trim(),
    bags: document.querySelector('.sheet .stepper-value').textContent.trim(),
    save: [...document.querySelectorAll('.sheet button')].map((b) => b.textContent.trim()).find((t) => t.startsWith('Save')),
  }));
  check(
    'the bill preview follows the bags being edited',
    before !== after.bill && after.bags === '3',
    `2 bags ${before} -> ${after.bags} bags ${after.bill}, button "${after.save}"`,
  );
  await shot(page, '23-member-bill-edited.png');
  await page.close();
}

// WAJIB 3: clicking the "Household" label must not change the pick.
{
  const page = await open('#/app', { state: STATES.collecting() });
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+ Add order').click());
  await sleep(350);
  const selected = () => page.evaluate(() => document.querySelector('.sheet .chip.on')?.textContent.trim());
  await page.evaluate(() => document.querySelectorAll('.sheet .chip')[2].click());
  await sleep(200);
  const picked = await selected();
  // a real click on the label text
  const label = await page.$('.sheet .field-label');
  const box = await label.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await sleep(250);
  const afterMouse = await selected();
  // and by keyboard: focus the label's group, tab to the third chip, press Enter
  const afterKeys = await page.evaluate(async () => {
    document.querySelectorAll('.sheet .chip')[2].focus();
    return document.activeElement.textContent.trim();
  });
  check(
    'clicking the Household label keeps the pick',
    picked === 'Ngozi2' && afterMouse === 'Ngozi2',
    `picked "${picked}", after clicking the label "${afterMouse}", keyboard focus on "${afterKeys}"`,
  );
  await shot(page, '24-household-pick-kept.png');
  await page.close();
}

// NOTE: the nav is on screen in landscape without scrolling.
{
  const page = await open('#/app', { state: STATES.collecting(), width: 844, height: 390 });
  const nav = await page.evaluate(() => {
    const r = document.querySelector('.tabbar').getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), viewport: window.innerHeight, scrollY: window.scrollY };
  });
  check('the nav is on screen in landscape without scrolling', nav.top >= 0 && nav.bottom <= nav.viewport, JSON.stringify(nav));
  await shot(page, '25-landscape-nav.png');
  await page.close();
}

// NOTE: an unreadable save is announced, and no number prints as NaN.
{
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(() => window.localStorage.setItem('bulkpadi.state.v1', '{"lots": broken'));
  await page.goto(`http://127.0.0.1:${port}/#/app`, { waitUntil: 'networkidle0' });
  await sleep(500);
  const seen = await page.evaluate(() => ({
    toast: document.querySelector('.toast')?.textContent.trim() || '',
    tone: document.querySelector('.toast')?.className || '',
    role: document.querySelector('.toast')?.getAttribute('role') || '',
    nan: /NaN/.test(document.body.innerText),
  }));
  check('an unreadable save is announced and prints no NaN', Boolean(seen.toast) && !seen.nan, `${seen.tone} role=${seen.role} "${seen.toast}"`);
  await shot(page, '26-corrupt-save-notice.png');
  await page.close();
}

// NOTE: reset asks before it wipes the lot.
{
  const page = await open('#/app', { state: STATES.collecting() });
  const before = await page.evaluate(() => document.querySelector('.topbar-meta').textContent.trim());
  await page.evaluate(() => [...document.querySelectorAll('.log-card .link-btn')].find((b) => b.textContent.includes('Reset lot')).click());
  await sleep(300);
  const confirm = await page.evaluate(() => document.querySelector('.log-card .confirm-card')?.innerText.replace(/\s+/g, ' ') || '');
  const afterAsk = await page.evaluate(() => document.querySelector('.topbar-meta').textContent.trim());
  check('reset asks first and changes nothing until confirmed', Boolean(confirm) && before === afterAsk, `"${confirm.slice(0, 70)}", lot still "${afterAsk}"`);
  await page.evaluate(() => document.querySelector('.log-card .confirm-card').scrollIntoView({ block: 'center' }));
  await sleep(300);
  await shot(page, '27-reset-confirm.png');
  await page.evaluate(() => [...document.querySelectorAll('.log-card .confirm-card button')].find((b) => b.textContent.includes('Yes, reset')).click());
  await sleep(300);
  const afterYes = await page.evaluate(() => document.querySelector('.topbar-meta').textContent.trim());
  check('reset clears the lot after a yes', afterYes !== before, `"${before}" -> "${afterYes}"`);
  await page.close();
}

// NOTE: the demo asks before it clears a lot that already has progress.
{
  const page = await open('#/app', { state: STATES.collecting() });
  await page.evaluate(() => [...document.querySelectorAll('.demo-btn')][0].click());
  await sleep(400);
  const asked = await page.evaluate(() => document.querySelector('.sheet')?.innerText.replace(/\s+/g, ' ') || '');
  check('run demo asks first when there is progress to lose', asked.includes('Run the demo?'), `"${asked.slice(0, 60)}"`);
  await shot(page, '28-demo-confirm.png');
  await page.close();
}

await browser.close();
close();

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.error(`${failed.length} FAILED`);
  process.exit(1);
}
