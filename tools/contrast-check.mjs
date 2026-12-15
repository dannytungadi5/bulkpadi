// Contrast check. Three sweeps over every screen the app can show:
//   1. every .eyebrow label, in whatever context it appears;
//   2. every visible button, link and labelled control, since a button whose ink
//      matches its surface is invisible but still "there" in the DOM;
//   3. a short list of named non-interactive pairs the audits found weak.
// Exits non-zero if any pair misses its floor.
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

let eyebrows = 0;
let controls = 0;
const contexts = new Set();

for (const screen of SCREENS) {
  const page = await openScreen(browser, port, screen);

  if (screen.name.includes('bad cap')) {
    const err = await page.evaluate(() => document.querySelector('.sheet .field-error')?.textContent || '');
    report(Boolean(err), `${screen.name}: the error state is really on (${JSON.stringify(err.slice(0, 40))})`);
  }

  const labels = await sweep(
    page,
    `return [...document.querySelectorAll('.eyebrow')]
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => f(el));`,
  );
  for (const r of labels) {
    eyebrows += 1;
    contexts.add(r.context);
    report(r.ratio >= r.min, `eyebrow ${screen.name}: "${r.text}" in ${r.context} ${r.ratio}:1 (min ${r.min}, ${r.size}px)`);
  }

  const interactive = await sweep(
    page,
    `const sel = 'button, a[href], [role="button"], label.auto-lock, .tab, .link-btn';
    const seen = new Set();
    const out = [];
    // a control can paint several colours: the tab-add button draws its "+" on a
    // gold circle and its label on the dark bar, so measure the elements that
    // actually hold text, not just the button's own color
    const textEls = (root) => {
      const list = [];
      const walk = (node) => {
        const hasText = [...node.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
        if (hasText) list.push(node);
        for (const c of node.children) walk(c);
      };
      walk(root);
      return list;
    };
    for (const el of document.querySelectorAll(sel)) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (!el.getClientRects().length) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      if (!el.textContent.trim()) continue;
      for (const t of textEls(el)) {
        const r = f(t);
        if (r.text) out.push(r);
      }
    }
    return out;`,
  );
  for (const r of interactive) {
    controls += 1;
    report(r.ratio >= r.min, `control ${screen.name}: "${r.text}" in ${r.context} ${r.ratio}:1 (min ${r.min}, ${r.size}px)`);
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
  `\nchecked ${eyebrows + controls + NAMED.length + 1} pairs across ${SCREENS.length} screens: ` +
    `${eyebrows} eyebrow labels in ${contexts.size} contexts, ${controls} buttons and links, ${NAMED.length} named pairs, 1 error-state assertion`,
);
console.log([...contexts].sort().join('\n'));
if (fails.length) {
  console.error(`\n${fails.length} FAILED`);
  process.exit(1);
}
console.log('\nall pairs pass');
