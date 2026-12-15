// Motion check. Measures the three motions the way a person would experience them:
// samples the real rendered text frame by frame, reads the durations the browser
// actually applied, and repeats everything with prefers-reduced-motion on.
//
//   node tools/motion-check.mjs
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

async function open({ state, width = 390, height = 844, reduce = false }) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: width < 700 });
  if (reduce) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument((v) => window.localStorage.setItem('bulkpadi.state.v1', v), state);
  await page.goto(`http://127.0.0.1:${port}/#/app`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(400);
  return page;
}

const startSampling = (page, sel) =>
  page.evaluate((selector) => {
    const el = document.querySelector(selector);
    window.__samples = [];
    const tick = () => {
      if (window.__stopSampling) return;
      window.__samples.push([Math.round(performance.now()), el.textContent.trim()]);
      requestAnimationFrame(tick);
    };
    tick();
  }, sel);

const readSamples = (page) => page.evaluate(() => { window.__stopSampling = true; return window.__samples; });

// one order through the sheet, which moves the price
async function addOrder(page, bags = 1) {
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+ Add order').click());
  await sleep(320);
  for (let i = 1; i < bags; i += 1) {
    await page.evaluate(() => [...document.querySelectorAll('.sheet .stepper button')].find((b) => b.getAttribute('aria-label') === 'One bag more').click());
    await sleep(80);
  }
  await page.evaluate(() => [...document.querySelectorAll('.sheet .btn-primary')].find((b) => b.textContent.trim().startsWith('Add')).click());
  await sleep(120);
}

// ---------------- MOTION 1: the price counts to its new value ----------------
{
  const page = await open({ state: STATES.empty() });
  const before = await page.evaluate(() => document.querySelector('.price-value').textContent.trim());
  // timing is measured in a clean pass: screenshots stall the renderer and would
  // stretch the animation they are meant to record
  await startSampling(page, '.price-value');
  await addOrder(page, 4);
  await sleep(600);
  const samples = await readSamples(page);
  const after = await page.evaluate(() => document.querySelector('.price-value').textContent.trim());

  const values = [...new Set(samples.map((s) => s[1]))];
  const between = values.filter((v) => v !== before && v !== after);
  const nums = samples.map((s) => Number(s[1].replace(/[^\d]/g, '')));
  const firstChange = samples.findIndex((s) => s[1] !== before);
  // the first frame that shows the final value: later samples are just the value sitting there
  const land = samples.findIndex((s, i) => i >= firstChange && s[1] === after);
  const duration = samples[land][0] - samples[firstChange][0];
  const monotone = nums.slice(firstChange, land + 1).every((n, i, arr) => i === 0 || n <= arr[i - 1]);
  check(
    'the price counts down and lands on the real number',
    before !== after && between.length >= 2 && monotone && samples[land][1] === after && duration >= 250 && duration <= 400,
    `${before} -> ${after}, ${between.length} in-between values, measured ${duration}ms`,
  );
  // a second pass for the frames themselves
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(400);
  await page.screenshot({ path: path.join(outDir, '40-motion1-before.png') });
  await addOrder(page, 4);
  await sleep(90);
  await page.screenshot({ path: path.join(outDir, '41-motion1-mid.png') });
  await sleep(500);
  await page.screenshot({ path: path.join(outDir, '42-motion1-after.png') });
  await page.close();
}

// ---------------- MOTION 2: the bar moves by transform only ----------------
{
  const page = await open({ state: STATES.empty() });
  const probe = await page.evaluate(() => {
    const fill = document.querySelector('.bar-fill');
    return { width: getComputedStyle(fill).width, transform: getComputedStyle(fill).transform, transition: getComputedStyle(fill).transitionProperty };
  });
  const sampling = page.evaluate(() => {
    const fill = document.querySelector('.bar-fill');
    window.__bar = [];
    const tick = () => {
      if (window.__stopBar) return;
      const cs = getComputedStyle(fill);
      window.__bar.push([cs.width, cs.transform]);
      requestAnimationFrame(tick);
    };
    tick();
  });
  await addOrder(page, 2);
  await sleep(500);
  const frames = await page.evaluate(() => { window.__stopBar = true; return window.__bar; });
  await sampling;
  const widths = [...new Set(frames.map((f) => f[0]))];
  const transforms = [...new Set(frames.map((f) => f[1]))];
  check(
    'the progress bar fills with transform and never changes its width',
    widths.length === 1 && transforms.length > 2 && probe.transition.includes('transform'),
    `width values ${JSON.stringify(widths)}, ${transforms.length} distinct transforms, transition on ${probe.transition}`,
  );
  await page.screenshot({ path: path.join(outDir, '43-motion2-bar.png') });
  await page.close();
}

// ---------------- MOTION 3: the gate reveal, and the bills after it ----------------
{
  const page = await open({ state: STATES.collecting() });
  // the board here is cap-blocked at the target: raise the cap, then lock
  await page.evaluate(() => document.querySelector('.gate-block .btn').click());
  await sleep(350);
  await page.evaluate(() => {
    const input = document.querySelector('.sheet .cap-input input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '56000');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(250);
  await page.screenshot({ path: path.join(outDir, '44-motion3-before.png') });
  await page.evaluate(() => [...document.querySelectorAll('.sheet button')].find((b) => b.textContent.trim().startsWith('Save and lock')).click());
  await sleep(140);
  await page.screenshot({ path: path.join(outDir, '45-motion3-mid.png') });
  const during = await page.evaluate(() => {
    const card = document.querySelector('.gate-card');
    const sealed = document.querySelector('.gate-locked');
    const anim = sealed?.getAnimations?.() || [];
    const billTab = [...document.querySelectorAll('.tab')].find((b) => b.textContent.includes('Bills'));
    const rect = billTab.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return {
      opening: card.classList.contains('opening'),
      durations: anim.map((a) => Math.round(a.effect.getTiming().duration)),
      tabReachable: hit === billTab || billTab.contains(hit),
    };
  });
  check(
    'the gate reveals for under 600ms and never blocks the next tap',
    during.opening && during.durations.length > 0 && Math.max(...during.durations) <= 600 && during.tabReachable,
    `opening ${during.opening}, animations ${JSON.stringify(during.durations)}ms, Bills tab tappable mid-reveal ${during.tabReachable}`,
  );
  // and the bills arrive in order
  await page.evaluate(() => [...document.querySelectorAll('.tab')].find((b) => b.textContent.includes('Bills')).click());
  await sleep(120);
  await page.screenshot({ path: path.join(outDir, '46-motion3-bills.png') });
  const bills = await page.evaluate(() =>
    [...document.querySelectorAll('.bill-row')].slice(0, 3).map((r) => {
      const raw = getComputedStyle(r).animationDelay;
      const n = parseFloat(raw);
      return Math.round(raw.endsWith('ms') ? n : n * 1000);
    }),
  );
  check('the bills arrive in order', bills.length === 3 && bills[1] > bills[0] && bills[2] > bills[1], `delays ${JSON.stringify(bills)}ms`);
  await sleep(600);
  await page.screenshot({ path: path.join(outDir, '47-motion3-after.png') });
  await page.close();
}

// ---------------- prefers-reduced-motion: everything is instant ----------------
{
  const page = await open({ state: STATES.empty(), reduce: true });
  const before = await page.evaluate(() => document.querySelector('.price-value').textContent.trim());
  await startSampling(page, '.price-value');
  await addOrder(page, 4);
  await sleep(450);
  await page.screenshot({ path: path.join(outDir, '48-reduced-motion.png') });
  const samples = await readSamples(page);
  const after = await page.evaluate(() => document.querySelector('.price-value').textContent.trim());
  const values = [...new Set(samples.map((s) => s[1]))];
  const motion = await page.evaluate(() => {
    const fill = document.querySelector('.bar-fill');
    const cs = getComputedStyle(fill);
    return { transition: cs.transitionDuration, animation: getComputedStyle(document.querySelector('.bill-row') || document.body).animationDuration };
  });
  check(
    'with reduced motion the price jumps straight to its value',
    before !== after && values.length === 2,
    `${before} -> ${after}, ${values.length} distinct values rendered (old and new only)`,
  );
  check(
    'with reduced motion transitions and animations are switched off',
    parseFloat(motion.transition) < 0.01 && parseFloat(motion.animation) < 0.01,
    `transition ${motion.transition}, animation ${motion.animation}`,
  );
  await page.close();
}

// ---------------- other widths, and no layout shift ----------------
for (const vp of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
  const page = await open({ state: STATES.empty(), width: vp.width, height: vp.height });
  await addOrder(page, 4);
  const start = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+ Add order');
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), scrollW: document.documentElement.scrollWidth, inner: window.innerWidth };
  });
  await sleep(600);
  const during = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+ Add order');
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), scrollW: document.documentElement.scrollWidth, inner: window.innerWidth };
  });
  check(
    `at ${vp.width}x${vp.height} nothing shifts and nothing overflows`,
    start.x === during.x && start.y === during.y && start.h >= 44 && during.scrollW <= during.inner + 1,
    `button ${start.x},${start.y} ${start.w}x${start.h} -> ${during.x},${during.y} ${during.w}x${during.h}, scrollWidth ${during.scrollW} vs ${during.inner}`,
  );
  await page.screenshot({ path: path.join(outDir, `49-motion-${vp.width}.png`) });
  await page.close();
}

await browser.close();
close();

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} motion checks passed`);
if (failed.length) {
  console.error(`${failed.length} FAILED`);
  process.exit(1);
}
