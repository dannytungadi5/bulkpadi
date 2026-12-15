# Changelog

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
