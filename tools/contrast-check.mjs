// Contrast check. Walks every screen the app can show and measures every element
// that paints text, not a list of selectors and not only leaf nodes: the status
// pill holds a dot element and its label, so a leaf-only sweep never measured it.
// Backgrounds are composited through the whole chain, so a 16% tint is measured as
// the colour it actually is.
//
// Also measures a short list of named pairs that are not text (rules, marks).
// Exits non-zero if anything misses its floor.
import { serve, launch, openScreen, SCREENS, CONTRAST_FN } from './harness.mjs';

const withFn = (body) => new Function(`const f = ${CONTRAST_FN}; ${body}`);
const sweep = (page, body) => page.evaluate(withFn(body));

const NAMED = [
  ['board collecting', '.board-source'],
  ['board collecting', '.gate-foot'],
  ['board collecting', '.cap-chip'],
  ['board collecting', '.house-bags'],
  ['board collecting', '.progress-gap'],
  ['board locked', '.houses-head .btn-gold'],
  ['board locked', '.gate-locked p'],
  ['landing', '.hero-num.was'],
  ['landing', '.hero-pact-tag'],
  ['landing', '.hero-board-foot'],
  ['landing', '.foot-note'],
  ['group locked', '.bubble-time'],
];

const fails = [];
const report = (ok, line) => {
  if (!ok) fails.push(line);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${line}`);
};

const { port, close } = await serve();
const browser = await launch();
const byName = Object.fromEntries(SCREENS.map((s) => [s.name, s]));

let measured = 0;
let labels = 0;
let controlTexts = 0;
const contexts = new Set();
const seenContexts = new Set();

for (const screen of SCREENS) {
  const page = await openScreen(browser, port, screen);

  if (screen.name.includes('bad cap')) {
    const err = await page.evaluate(() => document.querySelector('.sheet .field-error')?.textContent || '');
    report(Boolean(err), `${screen.name}: the error state is really on (${JSON.stringify(err.slice(0, 40))})`);
  }

  const rows = await sweep(
    page,
    `return [...document.querySelectorAll('body *')]
      .filter((el) => el.getClientRects().length > 0)
      .filter((el) => !el.closest('svg'))
      // aria-hidden text is decorative, but if it is on screen a person still sees
      // it: the audit caught the hero arrow this way, so it is measured too
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      .map((el) => f(el))
      .filter((r) => r.text);`,
  );

  for (const r of rows) {
    measured += 1;
    if (r.isLabel) labels += 1;
    if (r.inControl) controlTexts += 1;
    contexts.add(r.context);
    const kind = r.isLabel ? 'label' : r.inControl ? 'control' : 'text';
    const key = `${r.context}|${r.cls}|${r.text}`;
    if (!seenContexts.has(key)) {
      seenContexts.add(key);
    }
    report(r.ratio >= r.min, `${screen.name} · ${kind} <${r.tag}${r.cls ? '.' + r.cls : ''}> "${r.text}" in ${r.context} ${r.ratio}:1 (min ${r.min}, ${r.size}px)`);
  }

  await page.close();
}

for (const [screenName, sel] of NAMED) {
  const page = await openScreen(browser, port, byName[screenName]);
  const r = await sweep(page, `const el = document.querySelector(${JSON.stringify(sel)}); return el ? f(el) : null;`);
  if (!r) report(false, `${screenName}: ${sel} not found`);
  else report(r.ratio >= r.min, `${screenName}: ${sel} ${r.ratio}:1 (min ${r.min}, ${r.size}px) — "${r.text}"`);
  await page.close();
}

await browser.close();
close();

console.log(
  `\nmeasured ${measured + NAMED.length + 1} pairs across ${SCREENS.length} screens: ` +
    `${measured} text elements in ${contexts.size} contexts (${labels} labels, ${controlTexts} inside buttons and links), ` +
    `${NAMED.length} named pairs, 1 error-state assertion`,
);
if (fails.length) {
  console.error(`\n${fails.length} FAILED`);
  process.exit(1);
}
console.log('\nall pairs pass');
