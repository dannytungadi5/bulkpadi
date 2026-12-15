// Touch-target check. Measures every control on every screen the app can show,
// at mobile and desktop widths, and fails on anything under 44x44. Text links
// inside a sentence are exempt and counted separately, because the changelog says
// so out loud: buttons and controls are 44px, text links follow their text size.
import { serve, launch, openScreen, SCREENS } from './harness.mjs';

const measure = () => {
  const TEXT_LINK = 'p a, li a, small a, .foot-note a, .source-list a, .board-source a, .gate-foot a';
  const nodes = [...document.querySelectorAll('button, a[href], input, select, textarea, [role="button"], label.auto-lock')];
  const seen = new Set();
  const rows = [];
  for (const el of nodes) {
    if (seen.has(el)) continue;
    seen.add(el);
    if (el.type === 'hidden') continue;
    // a checkbox or radio inside a label is tapped through the label, which is
    // measured in its own right
    if ((el.type === 'checkbox' || el.type === 'radio') && el.closest('label')) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const isTextLink =
      el.matches('a[href]') &&
      !el.classList.contains('btn') &&
      !el.classList.contains('link-btn') &&
      !el.classList.contains('brand') &&
      el.matches(TEXT_LINK);
    const label = (el.getAttribute('aria-label') || el.textContent || el.value || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 34);
    const host = el.closest('section, .sheet, .nav, .tabbar, header');
    rows.push({
      tag: el.tagName.toLowerCase(),
      cls: String(el.className || '').split(' ').filter(Boolean).slice(0, 2).join('.'),
      label,
      w: Math.round(rect.width),
      h: Math.round(rect.height),
      textLink: isTextLink,
      host: host ? '.' + String(host.className).split(' ').filter(Boolean).join('.') : 'page',
    });
  }
  return rows;
};

const VIEWPORTS = [
  { width: 390, height: 844, tag: 'mobile 390x844' },
  { width: 1280, height: 900, tag: 'desktop 1280x900' },
];

const fails = [];
const { port, close } = await serve();
const browser = await launch();

let controls = 0;
let textLinks = 0;
const exempt = [];

for (const vp of VIEWPORTS) {
  for (const screen of SCREENS) {
    const page = await openScreen(browser, port, screen, vp);
    const rows = await page.evaluate(measure);
    for (const r of rows) {
      const where = `${vp.tag} · ${screen.name} · ${r.tag}${r.cls ? '.' + r.cls : ''} "${r.label}" in ${r.host}`;
      if (r.textLink) {
        textLinks += 1;
        exempt.push(`${where} ${r.w}x${r.h}`);
        continue;
      }
      controls += 1;
      if (r.h < 44 || r.w < 44) {
        fails.push(`${where} is ${r.w}x${r.h}`);
        console.log(`FAIL ${where} ${r.w}x${r.h}`);
      }
    }
    await page.close();
  }
}

await browser.close();
close();

console.log(`\nmeasured ${controls} controls across ${SCREENS.length} screens x ${VIEWPORTS.length} viewports; ${fails.length} under 44x44`);
console.log(`exempt as text links inside a sentence: ${textLinks}`);
for (const e of exempt) console.log(`  exempt ${e}`);
if (fails.length) {
  console.error(`\n${fails.length} FAILED`);
  process.exit(1);
}
console.log('\nall controls at least 44x44');
