// Contrast check. Two halves:
//   1. a sweep of EVERY .eyebrow on EVERY screen the app can show, so a label
//      colour can never regress quietly in a context nobody listed;
//   2. a short list of named non-eyebrow pairs that the audits found weak.
// Exits non-zero if any pair misses its floor.
import { serve, launch, openScreen, SCREENS, CONTRAST_FN } from './harness.mjs';

const contrast = (page, sel) => page.evaluate(new Function('sel', `const f = ${CONTRAST_FN}; const el = document.querySelector(sel); return el ? f(el) : null;`), sel);

const NAMED = [
  ['board collecting', '.board-source'],
  ['board collecting', '.gate-foot'],
  ['board collecting', '.auto-lock'],
  ['board collecting', '.cap-chip'],
  ['board collecting', '.house-bags'],
  ['board collecting', '.progress-gap'],
  ['board locked', '.houses-head .btn-gold'],
  ['board locked', '.gate-locked p'],
  ['landing', '.hero-num.was'],
  ['landing', '.hero-pact-tag'],
  ['landing', '.hero-board-foot'],
  ['landing', '.foot-note'],
  ['group', '.bubble-time'],
];

const fails = [];
const report = (ok, line) => {
  if (!ok) fails.push(line);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${line}`);
};

const { port, close } = await serve();
const browser = await launch();
const byName = Object.fromEntries(SCREENS.map((s) => [s.name, s]));

// 1. every eyebrow, everywhere
let eyebrowCount = 0;
const eyebrowContexts = new Set();
for (const screen of SCREENS) {
  const page = await openScreen(browser, port, screen);
  if (screen.name.includes('bad cap')) {
    const err = await page.evaluate(() => document.querySelector('.sheet .field-error')?.textContent || '');
    report(Boolean(err), `order sheet with a bad cap: the error state is really on (${JSON.stringify(err.slice(0, 40))})`);
  }
  const found = await page.evaluate(
    new Function(`const f = ${CONTRAST_FN};
      return [...document.querySelectorAll('.eyebrow')]
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => f(el));`),
  );
  for (const r of found) {
    eyebrowCount += 1;
    eyebrowContexts.add(r.context);
    report(r.ratio >= r.min, `eyebrow ${screen.name}: "${r.text}" in ${r.context} ${r.ratio}:1 (min ${r.min}, ${r.size}px)`);
  }
  await page.close();
}

// 2. the named pairs the audits found
for (const [screenName, sel] of NAMED) {
  const page = await openScreen(browser, port, byName[screenName]);
  const r = await contrast(page, sel);
  if (!r) {
    report(false, `${screenName}: ${sel} not found`);
  } else {
    report(r.ratio >= r.min, `${screenName}: ${sel} ${r.ratio}:1 (min ${r.min}, ${r.size}px) — "${r.text}"`);
  }
  await page.close();
}

await browser.close();
close();

const pairs = eyebrowCount + NAMED.length + 1;
console.log(`\nchecked ${pairs} pairs: ${eyebrowCount} eyebrow instances across ${SCREENS.length} screens and ${eyebrowContexts.size} label contexts, plus ${NAMED.length} named pairs`);
console.log([...eyebrowContexts].sort().join('\n'));
if (fails.length) {
  console.error(`\n${fails.length} FAILED`);
  process.exit(1);
}
console.log('\nall pairs pass');
