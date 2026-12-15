# Changelog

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
