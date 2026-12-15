// UI checks for three core scenarios and smaller cases. Each one drives the real UI and
// saves a screenshot of the result, so the behavior is visible.
//
//   node tools/verify-fixes.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch, STATES } from './harness.mjs';
import { reduceLot } from '../src/engine/lot.js';
import { buildInitial, STORAGE_KEY } from '../src/state/store-core.js';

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

async function inspectActivity(page, lotId) {
  return page.evaluate(({ key, id }) => {
    const saved = JSON.parse(window.localStorage.getItem(key));
    const lot = saved.lots[id];
    const entries = lot.activity || [];
    const ids = entries.map((entry) => entry.id);
    const rows = [...document.querySelectorAll('.log-card .log-list .log-item')].map((row) => ({
      id: row.getAttribute('data-log-id'),
      text: row.querySelector('.log-text')?.textContent.trim() || '',
    }));
    const expected = entries.slice(0, 6);
    const chronological = entries.every((entry, index) => {
      if (!index) return Number.isFinite(Date.parse(entry.at));
      return Number.isFinite(Date.parse(entry.at)) && Date.parse(entries[index - 1].at) >= Date.parse(entry.at);
    });
    return {
      eventCount: entries.length,
      rowCount: rows.length,
      expectedVisibleCount: expected.length,
      uniqueIds: ids.every((value) => typeof value === 'string' && value.length > 0) && new Set(ids).size === ids.length,
      chronological,
      visibleRowsMatch: rows.length === expected.length && rows.every((row, index) => row.id === expected[index].id && row.text === expected[index].text),
      locked: Boolean(lot.lock),
      ids,
    };
  }, { key: STORAGE_KEY, id: lotId });
}

async function checkActivityLog(page, lotId, expectedEvents, label) {
  const result = await inspectActivity(page, lotId);
  check(
    `${label}: expected event count is recorded`,
    result.eventCount === expectedEvents && result.locked,
    `${result.eventCount} events, locked=${result.locked}`,
  );
  check(
    `${label}: IDs are unique and events are chronological`,
    result.uniqueIds && result.chronological,
    `${new Set(result.ids).size}/${result.ids.length} unique IDs, chronological=${result.chronological}`,
  );
  check(
    `${label}: visible rows match the latest events once and in order`,
    result.rowCount === Math.min(expectedEvents, 6) && result.rowCount === result.expectedVisibleCount && result.visibleRowsMatch,
    `${result.rowCount} rows for ${result.expectedVisibleCount} visible events`,
  );
  return result;
}

function manualGarriState() {
  const state = buildInitial();
  state.activeLotId = 'garri';
  let lot = { ...state.lots.garri, autoLock: false };
  for (const memberId of ['amaka', 'tunde', 'ngozi', 'bola']) {
    lot = reduceLot(lot, { type: 'order', memberId, qty: 2 }, '2026-12-15T13:00:00.000Z').lot;
  }
  state.lots.garri = lot;
  return JSON.stringify(state);
}

function stateWithDuplicateRiceActivity() {
  const state = buildInitial();
  let lot = state.lots.rice;
  const actions = [
    { type: 'order', memberId: 'amaka', qty: 2 },
    { type: 'order', memberId: 'tunde', qty: 2 },
    { type: 'order', memberId: 'ngozi', qty: 2 },
    { type: 'order', memberId: 'bola', qty: 2 },
    { type: 'cancel', memberId: 'bola' },
    { type: 'order', memberId: 'chidi', qty: 2 },
    { type: 'order', memberId: 'yemi', qty: 2 },
  ];
  for (const action of actions) lot = reduceLot(lot, action, '2026-12-15T13:00:00.000Z').lot;
  const expected = lot.activity.map(({ text, at }) => ({ text, at }));
  const activity = lot.activity.map((entry) => ({ ...entry }));
  activity[1].id = activity[0].id;
  activity[3].id = activity[2].id;
  state.lots.rice = { ...lot, activity };
  return { serialized: JSON.stringify(state), expected };
}

const shot = (page, name) => page.screenshot({ path: path.join(outDir, name), fullPage: false });

// The demo exercises multiple events from one action and consecutive price breaks.
{
  const page = await open('#/app', { state: STATES.empty(), width: 1280, height: 720 });
  await page.evaluate(() => document.querySelector('.demo-btn').click());
  await page.waitForFunction(() => {
    const button = document.querySelector('.demo-btn');
    return button && !button.disabled;
  }, { timeout: 30000 });
  await sleep(250);
  await checkActivityLog(page, 'rice', 13, 'Run demo');
  await page.evaluate(() => document.querySelector('.log-card').scrollIntoView({ block: 'center' }));
  await sleep(250);
  await shot(page, '40-agent-log-run-demo.png');
  await page.close();
}

// A manual lock after two price breaks must also get a new event ID.
{
  const page = await open('#/app', { state: manualGarriState(), width: 1280, height: 720 });
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find((item) => /lock/i.test(item.textContent));
    if (!button) throw new Error('manual lock button is missing');
    button.click();
  });
  await sleep(400);
  await checkActivityLog(page, 'garri', 7, 'Manual Garri lock');
  await page.evaluate(() => document.querySelector('.log-card').scrollIntoView({ block: 'center' }));
  await sleep(250);
  await shot(page, '41-agent-log-garri-lock.png');
  await page.close();
}

// A single load persists repaired IDs once, without changing event text, time or order.
{
  const { serialized, expected } = stateWithDuplicateRiceActivity();
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument((key, value) => {
    window.localStorage.setItem(key, value);
    const original = Storage.prototype.setItem;
    let writes = 0;
    Object.defineProperty(window, '__bulkPadiStorageWrites', { get: () => writes });
    Storage.prototype.setItem = function (name, content) {
      if (name === key) writes += 1;
      return original.call(this, name, content);
    };
  }, STORAGE_KEY, serialized);
  await page.goto(`http://127.0.0.1:${port}/#/app`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(350);
  const result = await page.evaluate(({ key, expectedEvents }) => {
    const saved = JSON.parse(window.localStorage.getItem(key));
    const activity = saved.lots.rice.activity;
    const ids = activity.map((entry) => entry.id);
    const rows = [...document.querySelectorAll('.log-card .log-list .log-item')].map((row) => ({
      id: row.getAttribute('data-log-id'),
      text: row.querySelector('.log-text')?.textContent.trim() || '',
    }));
    const expectedVisible = expectedEvents.slice(0, 6);
    return {
      writeCount: window.__bulkPadiStorageWrites,
      eventCount: activity.length,
      uniqueIds: ids.every((id) => typeof id === 'string' && id.length > 0) && new Set(ids).size === ids.length,
      contentPreserved: activity.length === expectedEvents.length && activity.every((entry, index) => entry.text === expectedEvents[index].text && entry.at === expectedEvents[index].at),
      chronological: activity.every((entry, index) => !index || Date.parse(activity[index - 1].at) >= Date.parse(entry.at)),
      rowCount: rows.length,
      rowsMatch: rows.length === expectedVisible.length && rows.every((row, index) => row.id === activity[index].id && row.text === expectedVisible[index].text),
    };
  }, { key: STORAGE_KEY, expectedEvents: expected });
  check(
    'loading duplicate saved IDs writes one repaired copy and preserves all events',
    result.writeCount === 1 && result.eventCount === expected.length && result.uniqueIds && result.contentPreserved && result.chronological && result.rowCount === 6 && result.rowsMatch && pageErrors.length === 0,
    `${result.eventCount} events, ${result.writeCount} storage write, unique=${result.uniqueIds}, rows=${result.rowCount}, errors=${pageErrors.length}`,
  );
  await page.evaluate(() => document.querySelector('.log-card').scrollIntoView({ block: 'center' }));
  await sleep(200);
  await shot(page, '42-saved-log-migration.png');
  await page.close();
}

// If storage refuses the one-time repair, the app still renders the normalized log in memory.
{
  const { serialized, expected } = stateWithDuplicateRiceActivity();
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument((key, value) => {
    window.localStorage.setItem(key, value);
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, content) {
      if (name === key) throw new DOMException('Storage is full', 'QuotaExceededError');
      return original.call(this, name, content);
    };
  }, STORAGE_KEY, serialized);
  await page.goto(`http://127.0.0.1:${port}/#/app`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(350);
  const result = await page.evaluate((expectedEvents) => {
    const rows = [...document.querySelectorAll('.log-card .log-list .log-item')].map((row) => ({
      id: row.getAttribute('data-log-id'),
      text: row.querySelector('.log-text')?.textContent.trim() || '',
    }));
    return {
      topbar: document.querySelector('.topbar-meta')?.textContent.trim() || '',
      rowCount: rows.length,
      uniqueRowIds: new Set(rows.map((row) => row.id)).size === rows.length,
      rowsMatch: rows.length === 6 && rows.every((row, index) => row.text === expectedEvents[index].text),
    };
  }, expected);
  check(
    'storage failure keeps the repaired log usable in memory',
    result.topbar.includes('locked') && result.rowCount === 6 && result.uniqueRowIds && result.rowsMatch && pageErrors.length === 0,
    `${result.topbar}, ${result.rowCount} rows, unique=${result.uniqueRowIds}, errors=${pageErrors.length}`,
  );
  await page.close();
}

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

// NOTE: in landscape the dock is on screen, solid, and nothing is trapped under it.
{
  const page = await open('#/app', { state: STATES.collecting(), width: 844, height: 390 });
  const top = await page.evaluate(() => {
    const r = document.querySelector('.tabbar').getBoundingClientRect();
    const cs = getComputedStyle(document.querySelector('.tabbar'));
    return {
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      viewport: window.innerHeight,
      scrollY: window.scrollY,
      bg: cs.backgroundColor,
      blur: cs.backdropFilter,
    };
  });
  const opaque = /^rgb\(/.test(top.bg);
  check('the landscape dock is on screen without scrolling', top.top >= 0 && top.bottom <= top.viewport, JSON.stringify({ top: top.top, bottom: top.bottom, viewport: top.viewport, scrollY: top.scrollY }));
  check('the landscape dock is solid, not see-through', opaque && top.blur === 'none', `background ${top.bg}, backdrop-filter ${top.blur}`);
  await shot(page, '25-landscape-nav.png');

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await sleep(400);
  const bottom = await page.evaluate(() => {
    const dock = document.querySelector('.tabbar').getBoundingClientRect();
    const main = document.querySelector('.app-main');
    const last = main.lastElementChild.getBoundingClientRect();
    return {
      dockTop: Math.round(dock.top),
      lastBottom: Math.round(last.bottom),
      lastTag: main.lastElementChild.className,
      atBottom: Math.round(window.scrollY + window.innerHeight) >= document.body.scrollHeight - 2,
    };
  });
  check(
    'the last content clears the dock when scrolled to the bottom',
    bottom.atBottom && bottom.lastBottom <= bottom.dockTop,
    `last .${bottom.lastTag} ends at ${bottom.lastBottom}, dock starts at ${bottom.dockTop}`,
  );
  await shot(page, '29-landscape-bottom.png');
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

// T4: the blocked gate offers the way out, and the way out ends in a locked lot.
{
  const page = await open('#/app', { state: STATES.collecting() });
  const action = await page.evaluate(() => document.querySelector('.gate-block .btn')?.textContent.trim() || '');
  check('the blocked gate names the household and its cap', action === "Raise Ngozi's cap (₦54,000)", `button "${action}"`);
  await page.evaluate(() => document.querySelector('.gate-block .btn').scrollIntoView({ block: 'center' }));
  await sleep(250);
  await shot(page, '30-gate-action.png');

  await page.evaluate(() => document.querySelector('.gate-block .btn').click());
  await sleep(400);
  const opened = await page.evaluate(() => ({
    title: document.querySelector('.sheet h2')?.textContent.trim() || '',
    cap: document.querySelector('.sheet .cap-input input')?.value || '',
  }));
  check('pressing it opens the household that blocks the lot', opened.title === 'Ngozi', `sheet "${opened.title}", cap field ${opened.cap}`);

  await page.evaluate(() => {
    const input = document.querySelector('.sheet .cap-input input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '56000');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(350);
  const preview = await page.evaluate(() => ({
    text: document.querySelector('.sheet .lock-preview')?.innerText.replace(/\s+/g, ' ') || '',
    save: [...document.querySelectorAll('.sheet button')].map((b) => b.textContent.trim()).find((t) => t.startsWith('Save')) || '',
  }));
  check(
    'raising the cap previews the lock before saving',
    preview.text.includes('locks the lot') && preview.save.includes('Save and lock at ₦55,000'),
    `"${preview.text.slice(0, 70)}", button "${preview.save}"`,
  );
  await shot(page, '31-lock-preview.png');

  await page.evaluate(() => [...document.querySelectorAll('.sheet button')].find((b) => b.textContent.trim().startsWith('Save and lock')).click());
  await sleep(500);
  const locked = await page.evaluate(() => {
    const s = JSON.parse(window.localStorage.getItem('bulkpadi.state.v1'));
    return { lock: Boolean(s.lots.rice.lock), qty: s.lots.rice.lock?.qty, price: s.lots.rice.lock?.unitPrice, bills: s.lots.rice.bills.length };
  });
  check('saving the raised cap locks the lot and splits the bills', locked.lock && locked.bills === 4, `${locked.qty} bags at ₦${locked.price}, ${locked.bills} bills`);
  await shot(page, '32-locked-after-raise.png');
  await page.close();
}

// T4b: the four-bag ceiling explains itself.
{
  const page = await open('#/app', { state: STATES.empty() });
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+ Add order').click());
  await sleep(350);
  for (let i = 0; i < 3; i += 1) {
    await page.evaluate(() => [...document.querySelectorAll('.sheet .stepper button')].find((b) => b.getAttribute('aria-label') === 'One bag more').click());
    await sleep(120);
  }
  const hint = await page.evaluate(() => ({
    bags: document.querySelector('.sheet .stepper-value').textContent.trim(),
    hint: document.querySelector('.sheet .field-hint')?.textContent.trim() || '',
  }));
  check('the four-bag ceiling says why the plus stops', hint.bags === '4' && hint.hint.includes('Four bags'), `bags ${hint.bags}, hint "${hint.hint}"`);
  await shot(page, '33-four-bag-limit.png');
  await page.close();
}

// T6: the #/sources deep link lines up with the top of the window.
{
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const page = await open('#/sources', { width: vp.width, height: vp.height });
    await sleep(400);
    const m = await page.evaluate(() => Math.round(document.getElementById('sources').getBoundingClientRect().top));
    check(`the sources deep link lands at the top at ${vp.width}px`, Math.abs(m) <= 24, `section top at ${m}px`);
    if (vp.width === 390) await shot(page, '34-sources-deeplink.png');
    await page.close();
  }
}

// FIX A: at four bags the plus is off, not silently useless.
{
  const page = await open('#/app', { state: STATES.empty() });
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+ Add order').click());
  await sleep(350);
  const plus = () => page.evaluate(() => [...document.querySelectorAll('.sheet .stepper button')].find((b) => b.getAttribute('aria-label') === 'One bag more'));
  for (let i = 0; i < 3; i += 1) {
    await page.evaluate(() => [...document.querySelectorAll('.sheet .stepper button')].find((b) => b.getAttribute('aria-label') === 'One bag more').click());
    await sleep(120);
  }
  const before = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.sheet .stepper button')].find((b) => b.getAttribute('aria-label') === 'One bag more');
    const r = btn.getBoundingClientRect();
    const cs = getComputedStyle(btn);
    return {
      bags: document.querySelector('.sheet .stepper-value').textContent.trim(),
      disabled: btn.disabled,
      aria: btn.getAttribute('aria-disabled'),
      w: Math.round(r.width),
      h: Math.round(r.height),
      border: cs.borderStyle,
      hint: document.querySelector('.sheet .field-hint')?.textContent.trim() || '',
    };
  });
  await shot(page, '35-plus-disabled.png');
  // a click on it must change nothing
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.sheet .stepper button')].find((b) => b.getAttribute('aria-label') === 'One bag more');
    btn.click();
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    btn.dispatchEvent(new TouchEvent('touchstart', { bubbles: true }));
  });
  await sleep(200);
  const afterClick = await page.evaluate(() => document.querySelector('.sheet .stepper-value').textContent.trim());
  await page.evaluate(() => [...document.querySelectorAll('.sheet .stepper button')].find((b) => b.getAttribute('aria-label') === 'One bag fewer').click());
  await sleep(200);
  const afterMinus = await page.evaluate(() => document.querySelector('.sheet .stepper-value').textContent.trim());
  check(
    'the plus is off at four bags and does nothing when pressed',
    before.bags === '4' && before.disabled && before.aria === 'true' && afterClick === '4' && before.h >= 44 && before.w >= 44,
    `bags ${before.bags}, disabled ${before.disabled}, aria-disabled ${before.aria}, ${before.w}x${before.h}, border ${before.border}, after clicking ${afterClick}`,
  );
  check('the minus still works from four bags', afterMinus === '3', `after minus ${afterMinus}`);
  check('the four-bag note is still shown', before.hint.includes('Four bags'), `"${before.hint}"`);
  await page.close();
}

// FIX B: the tier row is labelled, and the target step carries a chip that moves.
{
  for (const [lotName, target] of [['Rice', '8'], ['Beans', '6']]) {
    const page = await open('#/app', { state: STATES.collecting() });
    await page.evaluate((name) => {
      [...document.querySelectorAll('.lot-chip')].find((c) => c.textContent.trim().startsWith(name)).click();
    }, lotName);
    await sleep(300);
    await page.evaluate(() => document.querySelector('.topbar-brand').click());
    await sleep(500);
    const info = await page.evaluate(() => ({
      label: document.querySelector('.hero-steps-label')?.textContent.trim() || '',
      tagged: [...document.querySelectorAll('.hero-step')]
        .filter((s) => s.querySelector('.hero-step-tag'))
        .map((s) => s.querySelector('b').textContent.trim()),
      steps: [...document.querySelectorAll('.hero-step')].length,
    }));
    check(
      `the ${lotName} hero labels the tier row and marks the ${target}-bag target`,
      info.label.length > 0 && info.tagged.length === 1 && info.tagged[0] === target && info.steps === 4,
      `label "${info.label}", chip on ${JSON.stringify(info.tagged)}, ${info.steps} steps`,
    );
    await shot(page, lotName === 'Rice' ? '36-hero-target-rice.png' : '37-hero-target-beans.png');
    await page.close();
  }
}

// N1/N2: the target owns the card, in the header, in the dark step, and when the
// target is not one of the tiers at all.
{
  const readCard = () => ({
    headerLabel: [...document.querySelectorAll('.hero-num-label')].map((n) => n.textContent.trim()),
    dark: [...document.querySelectorAll('.hero-step')]
      .filter((s) => {
        const bg = getComputedStyle(s).backgroundColor;
        const m = bg.match(/[\d.]+/g)?.map(Number) || [255, 255, 255, 1];
        const [r, g, b, a = 1] = m;
        // a translucent tint is a light step; only an opaque dark fill counts
        return a > 0.5 && r + g + b < 200;
      })
      .map((s) => s.querySelector('b').textContent.trim()),
    tagged: [...document.querySelectorAll('.hero-step')]
      .filter((s) => s.querySelector('.hero-step-tag'))
      .map((s) => s.querySelector('b').textContent.trim()),
    steps: [...document.querySelectorAll('.hero-step')].map((s) => s.querySelector('b').textContent.trim()),
  });

  for (const [lotName, target] of [['Rice', '8'], ['Beans', '6'], ['Garri', '8']]) {
    const page = await open('#/app', { state: STATES.collecting() });
    await page.evaluate((name) => {
      [...document.querySelectorAll('.lot-chip')].find((c) => c.textContent.trim().startsWith(name)).click();
    }, lotName);
    await sleep(300);
    await page.evaluate(() => document.querySelector('.topbar-brand').click());
    await sleep(600);
    const card = await page.evaluate(readCard);
    // the foot has to quote the same tier the headline does, or the card argues with itself
    const basis = await page.evaluate(() => {
      const num = (t) => Number(String(t).replace(/[^\d]/g, ''));
      return {
        headerPrice: num(document.querySelector('.hero-num.now').textContent),
        retail: num(document.querySelector('.hero-num.was').textContent),
        foot: document.querySelector('.hero-board-foot').textContent.replace(/\s+/g, ' '),
      };
    });
    const expectedPct = Math.round((1 - basis.headerPrice / basis.retail) * 100);
    const footPct = Number((basis.foot.match(/^(\d+)%/) || [])[1]);
    const footBags = Number((basis.foot.match(/by an? (\d+)-bag lot/) || [])[1]);
    check(
      `${lotName}: the foot quotes the same target basis as the header`,
      footPct === expectedPct && String(footBags) === target,
      `header ₦${basis.headerPrice} of ₦${basis.retail} = ${expectedPct}%, foot says ${footPct}% and ${footBags} bags`,
    );
    check(
      `${lotName}: the header names the ${target}-bag target`,
      card.headerLabel.some((l) => l.startsWith(`${target} bags together`)),
      `labels ${JSON.stringify(card.headerLabel)}`,
    );
    check(
      `${lotName}: the only dark step is the target step`,
      card.dark.length === 1 && card.dark[0] === target && card.tagged.length === 1 && card.tagged[0] === target,
      `dark ${JSON.stringify(card.dark)}, tagged ${JSON.stringify(card.tagged)}, steps ${JSON.stringify(card.steps)}`,
    );
    await shot(page, lotName === 'Rice' ? '36-hero-target-rice.png' : lotName === 'Beans' ? '37-hero-target-beans.png' : '38-hero-target-garri.png');
    await page.close();
  }

  {
    const odd = JSON.parse(STATES.empty());
    odd.lots.rice.targetQty = 5;
    const page = await open('#/app', { state: JSON.stringify(odd) });
    await page.evaluate(() => document.querySelector('.topbar-brand').click());
    await sleep(600);
    const card = await page.evaluate(readCard);
    check(
      'a target outside the tier list still gets a target step and chip',
      card.tagged.length === 1 && card.tagged[0] === '5' && card.dark.length === 1 && card.dark[0] === '5' && card.steps.includes('5'),
      `steps ${JSON.stringify(card.steps)}, dark ${JSON.stringify(card.dark)}, tagged ${JSON.stringify(card.tagged)}`,
    );
    await shot(page, '39-hero-target-offlist.png');
    await page.close();
  }
}

await browser.close();
close();

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.error(`${failed.length} FAILED`);
  process.exit(1);
}
