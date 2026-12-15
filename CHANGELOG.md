# Changelog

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
