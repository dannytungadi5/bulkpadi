// Heading order check. Walks every screen the app can show and asserts two things
// that a person navigating by headings depends on: exactly one h1, and no level
// skipped on the way down. Run after any change to a page's structure.
//
//   node tools/headings-check.mjs
import { serve, launch, openScreen, SCREENS } from './harness.mjs';

const { port, close } = await serve();
const browser = await launch();

const fails = [];
let checked = 0;
let headings = 0;

for (const screen of SCREENS) {
  const page = await openScreen(browser, port, screen);
  const levels = await page.evaluate(() =>
    [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
      .filter((el) => el.getClientRects().length > 0 && !el.closest('[aria-hidden="true"]'))
      .map((el) => ({ level: Number(el.tagName[1]), text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) })),
  );
  checked += 1;
  headings += levels.length;

  const h1s = levels.filter((h) => h.level === 1);
  const problems = [];
  if (h1s.length !== 1) problems.push(`${h1s.length} h1 elements`);
  for (let i = 1; i < levels.length; i += 1) {
    const jump = levels[i].level - levels[i - 1].level;
    if (jump > 1) problems.push(`h${levels[i - 1].level} -> h${levels[i].level} before "${levels[i].text}"`);
  }
  const outline = levels.map((h) => `h${h.level}`).join(' ');
  if (problems.length) fails.push(`${screen.name}: ${problems.join('; ')}`);
  console.log(`${problems.length ? 'FAIL' : 'PASS'} ${screen.name}: ${outline}${problems.length ? ` — ${problems.join('; ')}` : ''}`);
  await page.close();
}

await browser.close();
close();

console.log(`\nchecked ${checked} screens, ${headings} headings`);
if (fails.length) {
  console.error(`\n${fails.length} FAILED`);
  process.exit(1);
}
console.log('every screen has one h1 and no skipped heading level');
