# Changelog

## 0.3.1

The hero card quoted two discount bases at once: the headline named the lot target (11% off
retail for rice) while the foot still used the deepest tier (15%). The foot now uses the same
tier the headline does, so the card has one basis:

- rice: 11% off the ₦62,000 benchmark, ₦56,000 kept by an 8-bag lot
- beans: 12% off the ₦68,000 benchmark, ₦48,000 kept by a 6-bag lot
- garri: 13% off the ₦20,000 benchmark, ₦20,000 kept by an 8-bag lot

The comparison against the source median stays, and it also uses the target tier now, so the
page does not quote two median figures either. The sources section still names the deepest
price step explicitly when it talks about it.

`verify-fixes` now checks, for all three lots, that the foot's percentage equals the
headline's price against retail and that the bag count in the foot is the lot's target.

## 0.3.0

Three motions, and the hero card's hierarchy.

Motion, measured in the browser rather than planned:
- the price per bag and the group total count to their new value instead of jumping:
  264ms measured from the first changed frame to the frame that shows the real number,
  16 in-between values, and the last frame sets the exact figure, never an interpolation.
- the progress bar fills and empties with `transform: scaleX`, so its width never changes
  and nothing around it reflows: 21 distinct transforms, one width.
- after a lock the sealed block settles in and a gold line sweeps it (420ms), then the
  bills arrive 70ms apart. Both are decoration: the Bills tab is tappable mid-reveal, and
  a measured check proves it.
- with `prefers-reduced-motion: reduce` all three are instant: two distinct price values
  rendered (old and new), transitions and animations at 1e-06s.
- nothing shifts at 320x568, 390x844 or 844x390: the same button sits at the same pixel
  before and after the animation, no horizontal overflow.

Hero card:
- the headline names the lot target, not the deepest tier: "8 bags together · the lot
  target", from `targetQty`.
- the one dark step is the target step, wherever it sits in the row; the deepest tier is a
  normal step again. The target chip stays on it, now gold on forest at 10.03:1.
- if a lot's target is not one of its tiers, a target step is inserted at that quantity, so
  the marker can never go missing.

## 0.2.9

Two low findings from the review of 0.2.8.

- The plus button at four bags is disabled now, with `aria-disabled`, a dashed border and
  the sand disabled fill so it reads as off rather than faded. Pressing it does nothing, the
  minus still works from four bags, the button keeps its 44px target, and the "Four bags is
  the most one household can order in this demo" note stays.
- The hero card labels the tier row "Price per bag as the lot fills", and the step that
  matches the lot's target carries a "target" chip. The chip follows the lot: 8 bags for
  rice, 6 for beans. No number changed.

## 0.2.8

Audit round seven. Six findings, and one correction to what 0.2.6 claimed.

- Heading order: the board ran h1 then h2s only after this fix (it was h1 then h3 twice), and
  the group feed ran h1, h3, h2. Both are in order now. The 0.2.6 line "headings run in order"
  was wrong for those two screens. `tools/headings-check.mjs` now asserts one h1 and no
  skipped level on every screen: 21 screens, 66 headings.
- The household chips report their state with `aria-pressed`, like the lot chips already did,
  so a screen reader can tell which household is picked.
- The hero arrow was 2.23:1. It is 5.52:1 now, same size and position. The contrast sweep
  now also measures aria-hidden text, which is how that arrow was missed: 2036 text
  elements instead of 1853.
- The blocked gate is no longer a dead button. It reads "Raise Ngozi's cap (₦54,000)" and
  opens that household's card; when more than one cap blocks the lot it names the lowest
  and says how many are under the price. From the blocked board, two taps and one new cap
  value lock the lot.
- The member card says so before you save: "Saving this locks the lot. Every cap fits at
  ₦55,000 a bag", and the button becomes "Save and lock at ₦55,000". If auto-lock is off it
  says the lot can lock and points at the board instead.
- The four-bag ceiling explains itself in both order sheets.
- "an 8-bag lot", and an empty lot shows a dash and "no saving yet" instead of "0% off retail".
- The #/sources deep link lands at the top of the window: 0px at 390x844 and 20px at
  1280x900, where the document runs out of scroll before the last 20px.

## 0.2.7

The nav dock in landscape, from the review of 0.2.6.

- the dock is solid now. At 96% opacity on a short landscape screen the board's price line
  showed through it, which read as a mess over the numbers the demo is about.
- the scroll area keeps 104px of padding at the bottom in landscape, so the last card can
  always be brought fully above the dock. Scrolled to the bottom, the agent log ends 28px
  above it.
- the dock keeps its size, its 44px targets and its position: nothing else moved.

## 0.2.6

The approved icon, and the three UX bugs the independent audit found.

Icon:
- `favicon.svg` is the approved mark, cream on the forest rounded square. A favicon has no
  colour context, so the mark is hardcoded instead of `currentColor`.
- `favicon-32.png` and `favicon-16.png` are rendered from the same SVG at 512 and
  downsampled, so the bar stays clean at 16px. `apple-touch-icon.png` is 180px.
- the header logo is the same mark inline with `fill="currentColor"`, so it takes the ink of
  the surface it sits on; the logo box and the gap to the wordmark are unchanged.
- `og.png` is re-rendered with the new mark.

The landing hero card was hardcoded to rice. It now reads the lot the demo is on: label,
retail price, the tier count in "N bags together", the price steps, the cap story and the
savings line. Each lot also carries its own sources, so the sources section cites the
benchmark actually used. Picking beans or garri on the board and coming back shows beans or
garri, with no leftover rice text.

The bill preview now follows the bags being edited. It is computed by the engine against the
lot as it would be after saving, so the number on screen is the number that gets saved.

The household picker is a labelled group, not a label wrapping buttons: clicking the
"Household" text used to re-select the first household through the label's click
forwarding, which could file an order under the wrong name.

Smaller, from the same audit:
- in a short landscape window the nav is fixed and slimmer instead of sitting at the end of
  the page, so it is reachable without scrolling past the board
- "Reset lot" and "Run demo" ask before they clear a lot, and the demo only asks when there
  is something to lose
- an unreadable saved state now says so instead of silently starting fresh, and `naira()`
  and `pct()` print a dash rather than NaN
- the household card's accessible name uses "1 bag" for one bag
- Bills and Group have an h1, headings run in order, the active price tier carries
  `aria-current="step"`, and a warning toast stays 11 seconds instead of 5 and can be
  dismissed by tapping it

Checks: 1858 contrast pairs across 21 screens, 716 controls at two widths, 23 unit tests,
20 smoke checks, and 10 reproduction checks that drive the three audit bugs.

## 0.2.5

Sixth audit round. The status pill on the first screen was unreadable, and the reason it
survived five rounds was in the check itself.

- "Collecting" was 2.04:1: gold ink on the gold tint. It is 7.38:1 now, and the same
  class carries "live board" on the landing hero. "Cap blocks lock" (5.13:1) and "Locked"
  (6.34:1) were already fine.
- The warning toast moved to `--clay-deep`, since white on `--clay` was 3.81:1.
- The contrast sweep was measuring leaves and controls, so an element that holds a dot
  plus its own text, like the pill, was never measured. It now measures every element
  with a direct text node, and it composites backgrounds through the whole chain so a
  16% tint is measured as the colour it is. That is 1650 text elements across 19 screens
  in 21 contexts, plus 12 named pairs.
- `.toast`, `.demo-note-bar` and the group bubbles now declare a surface like every other
  container, so content added inside them later inherits the right ink.

## 0.2.4

Fifth audit round. Two buttons were invisible in the household sheet, and the reason was
the same shape of mistake as the previous rounds: a colour exception tied to one
container, so a container that looked the same did not get it.

- "Cancel this household's order" was 1.0:1 in the member sheet and "No, keep it" was
  1.1:1 in the cancel card. Both are readable now. `.btn-ghost` took cream ink for dark
  surfaces, and the only exception was `.card`, which a sheet is not.
- The fix is not another exception. Colour that depends on the background now comes from
  surface variables: a container declares `data-surface="light"` or `data-surface="dark"`
  once, everything inside inherits it, and a dark block nested in a light card
  re-declares it for its own subtree. There is no list of containers to keep in step and
  nothing wins by being later in the file. Buttons, ghost buttons, links, icon buttons and
  labels all read from it.
- "Yes, cancel" was white on `--clay` at 3.81:1; it is `--clay-deep` at 5.57:1.
- The sweep also found the household initials at 3.01:1 (purple avatar, 11.5px bold) and
  4.49:1 (red). The avatar background is lighter now, and the worst hue in the seed
  measures 4.90:1.
- The checks cover 19 screens now, including a board with a broken cap, bills with
  nothing to pay, bills all paid, a member sheet with an order, the cancel dialog and the
  three checkout phases. `contrast-check` measures 735 pairs: 96 labels in 17 contexts,
  626 buttons and links, 12 named pairs. `targets-check` measures 630 controls at
  390x844 and 1280x900, none under 44x44.

## 0.2.3

Fourth audit round. The last two rounds kept leaving a colour or a size rule that lost
to an older rule with the same specificity, so this round also removes the place where
that could happen.

- The "LOCKED" label inside the dark block of the price pact had gone to 1.13:1: the
  rule added for the card header in 0.2.2 came later in the file and won. Every label
  colour now lives in one list at the top of the stylesheet, each rule scoped to the
  container that holds the label, so no two rules compete for the same element. The
  label is gold on the dark block again, 7.97:1.
- The "Pay" button on a bill row was still 40px because a bill-row rule overrode the
  shared size. Control sizes now live in one list too; the button is 44px.
- The sweep found four more targets under 44px that no audit had listed: the brand link
  home (30px), the agent auto-lock toggle (21px, checkbox 15px), the household chips in
  the order sheet (36px) and the cap field (27px). All are 44px now, the checkbox 20px.
- `tools/contrast-check.mjs` no longer checks a hand-written list of labels: it walks
  every `.eyebrow` on every screen and reports the count. 51 label instances across 9
  screens and 16 label contexts, plus 13 named pairs, all pass.
- `tools/targets-check.mjs` measures every control on those 9 screens at 390x844 and
  1280x900: 316 controls, none under 44x44. Text links inside a sentence are listed as
  exempt, which is what the changelog says they are.

## 0.2.2

Third audit round.

- The label on the landing hero board was cream on cream (1:1). It is 4.75:1 now. The
  same sweep found no other label outside a `.card` with that problem.
- "Price pact" and "Agent auto-lock" sat at 4.42:1 on the sand gate card; both are 7.23:1.
- The disabled "Lot locked" button was a 1.36:1 ghost. It now reads as a state at 7.62:1
  and is 44px tall.
- `btn-sm` raised to 44px, so "Open the demo", "+ Add order" and "Lot locked" meet the
  target too. The changelog now states the scope honestly: buttons and controls are 44px,
  text links follow their text size.
- `tools/contrast-check.mjs` covers these pairs (15 in total), so they cannot regress
  silently.

## 0.2.1

Second audit round.

- The price pact panel moves into the right column from 1024px up, so the panel that
  carries the promise is on the first screen: it sits at y=93-386 at 1280x900, 1280x800
  and 1440x900. On mobile it still flows under the board.
- The board's price note is one line with a link to the full explanation on the landing
  page; the long version stays on the landing page and in the README.
- Two tabs no longer chatter: state is written only when the content changes, savedAt is
  not treated as a change, and a hydrate with identical content raises no notice.
- The agent log label was dark on dark (1.1:1); it is now 9.05:1.
- Group timestamps, the struck-through hero price and the CAP badge are all above their
  contrast thresholds (4.75:1, 3.81:1 for large text, 6.51:1).
- Touch targets: lot chips, rest chips, small buttons and the sheet close button are
  44px. Text links keep their text size, so the claim here says buttons and controls.
- "2 more bags drop every bag", not "drops".
- The order sheet shows a dash instead of a bill and saving while the cap is invalid.

## 0.2.0

Audit fixes, no new features.

- Fixed a blank screen: the auto-lock toggle returned a bare lot instead of `{ lot }`,
  so the store saved `undefined`. The reducer now refuses a malformed result and there
  are tests that go through the store, not just the engine.
- A second tab no longer overwrites the first: the app listens for `storage` and reloads
  the lot with a notice instead of silently clobbering orders.
- A saved state with the wrong shape falls back to a clean lot and says so, instead of
  crashing the tree.
- A price cap under the deepest price the lot can reach is refused with a reason. The
  app no longer promises a price that can never happen, and an empty cap field is an
  error rather than a silent ₦1.
- Screen readers get a live region for price, lock and payment changes.
- Dialogs move focus in, keep Tab inside, and give focus back on close.
- Disclaimer and small text raised to at least 4.5:1 contrast; touch targets to 44px.
- Add-order is closed once the lot is locked.
- Fonts: one variable file per family instead of 9 duplicates, 330 KB to 100 KB.
- Title, description, Open Graph and Twitter card with a 1200x630 share image.
- The "1 more bag" nudge only shows a price that is actually lower.
- Landing says ten bags, not ten households.
- Savings now state their basis: 15% against the ₦62,000 benchmark, about 9.5% against
  the ₦58,000 source median.
- Version and `engines` aligned with the changelog.

## 0.1.1

- Positioning: the product is the price pact (every household's cap, enforced by the
  lock gate), not group buying. Landing headline, subhead, problem copy and the gate
  panel now lead with the cap.
- Gate panel renamed to Price pact, cap check first, and it says whose cap is blocking.

## 0.1.0

First public build.

- Lot engine: tiered price per bag, per-household price caps, free cancellation before
  lock, lock gate (target full and every cap respected), split bills, payment status,
  reminders.
- Lot board: bag progress, price steps, savings per household, lock gate panel, agent log.
- Bills view with a demo checkout that records payment state and issues a reference.
- Simulated group feed, labelled as a simulation, driven by the same events as the board.
- Landing page: problem first, honest limits, retail price sources.
- Unit tests for the engine and a browser smoke test that drives the real UI.
- Lot summary after lock: bags, retail, together price, group saving, settlement state.
- Three demo lots (rice, beans, garri) with public Nigerian retail benchmarks.
- Responsive checks at 390x844, 844x390 and 1280x900.
