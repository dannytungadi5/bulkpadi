// Tests that go through the store reducer, not just the engine. K1 lived in the
// gap between them: the engine returned a bare lot and the reducer stored undefined.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInitial, isValidLot, parseStored, reduce, sanitize, serialize } from './store-core.js';
import { computeLot, deepestPrice } from '../engine/lot.js';

const AT = '2026-12-15T10:00:00.000Z';
const act = (state, action, lotId = 'rice') => reduce(state, { type: 'act', action, at: AT, lotId });

function renderable(state) {
  for (const id of Object.keys(state.lots)) {
    const d = computeLot(state.lots[id]);
    assert.equal(typeof d.unitPrice, 'number', `lot ${id} has no price`);
    assert.ok(Array.isArray(d.households));
  }
}

test('the app state always renders, whatever action is applied', () => {
  let state = buildInitial();
  const actions = [
    { type: 'autolock', value: false },
    { type: 'autolock', value: true },
    { type: 'order', memberId: 'amaka', qty: 2 },
    { type: 'cap', memberId: 'tunde', capPerUnit: 57000 },
    { type: 'cancel', memberId: 'amaka' },
    { type: 'lock' },
    { type: 'pay', memberId: 'amaka' },
    { type: 'remind' },
  ];
  for (const action of actions) {
    state = act(state, action);
    assert.ok(state.lots.rice, `lot disappeared after ${action.type}`);
    renderable(state);
  }
});

test('auto-lock toggle keeps a real lot in state (regression: blank screen)', () => {
  let state = buildInitial();
  state = act(state, { type: 'autolock', value: false });
  assert.equal(state.lots.rice.autoLock, false);
  assert.equal(state.notice, null, 'a valid action must not raise an error notice');
  assert.equal(computeLot(state.lots.rice).totalQty, 0);

  state = act(state, { type: 'autolock', value: true });
  assert.equal(state.lots.rice.autoLock, true);
  renderable(state);
});

test('with auto-lock off, a full lot waits for the button instead of locking', () => {
  let state = buildInitial();
  state = act(state, { type: 'autolock', value: false });
  for (const [memberId, qty] of [['amaka', 2], ['tunde', 2], ['ngozi', 2], ['chidi', 2], ['yemi', 2]]) {
    state = act(state, { type: 'order', memberId, qty });
  }
  assert.equal(state.lots.rice.lock, null, 'manual mode must not auto-lock');
  const d = computeLot(state.lots.rice);
  assert.equal(d.canLock, true);
  state = act(state, { type: 'lock' });
  assert.ok(state.lots.rice.lock, 'explicit lock still works');
  assert.equal(state.lots.rice.bills.length, 5);
});

test('orders, payments and reminders go through the store and stay consistent', () => {
  let state = buildInitial();
  for (const [memberId, qty] of [['amaka', 2], ['tunde', 2], ['ngozi', 2], ['chidi', 2], ['yemi', 2]]) {
    state = act(state, { type: 'order', memberId, qty });
  }
  const lot = state.lots.rice;
  assert.equal(lot.lock.qty, 10);
  assert.equal(lot.bills.reduce((sum, b) => sum + b.amount, 0), lot.lock.total);

  state = act(state, { type: 'pay', memberId: 'amaka', method: 'card' });
  assert.equal(computeLot(state.lots.rice).paidCount, 1);
  state = act(state, { type: 'remind' });
  const unpaid = state.lots.rice.bills.filter((b) => b.status === 'unpaid');
  assert.equal(unpaid.length, 4);
  assert.ok(unpaid.every((b) => b.remindedAt));
});

test('a cap under the deepest price the lot can reach is refused, not promised', () => {
  let state = buildInitial();
  const floor = deepestPrice(state.lots.rice.tiers);
  const before = state.lots.rice;
  state = act(state, { type: 'order', memberId: 'amaka', qty: 2, capPerUnit: floor - 1000 });
  assert.equal(state.lots.rice, before, 'the order must not be applied');
  assert.match(state.notice.text, /can never be met/);
  assert.match(state.notice.text, new RegExp(floor.toLocaleString('en-NG').replace(/,/g, ',')));

  const capRes = act(buildInitial(), { type: 'cap', memberId: 'amaka', capPerUnit: floor - 1 });
  assert.match(capRes.notice.text, /can never be met/);
});

test('an empty or zero cap is refused instead of being clamped', () => {
  let state = buildInitial();
  state = act(state, { type: 'order', memberId: 'amaka', qty: 1, capPerUnit: 0 });
  assert.match(state.notice.text, /Enter a price cap/);
  assert.equal(state.lots.rice.members.find((m) => m.id === 'amaka').qty, 0);

  const nan = act(buildInitial(), { type: 'order', memberId: 'amaka', qty: 1, capPerUnit: Number.NaN });
  assert.match(nan.notice.text, /Enter a price cap/);
});

test('a saved state with the wrong shape falls back to a clean lot instead of crashing', () => {
  const junk = { lots: { rice: { members: 'oops' } }, activeLotId: 'rice' };
  const { state, recovered } = sanitize(junk);
  assert.equal(recovered, true);
  assert.equal(state.lots.rice.members.length, 6);
  assert.equal(computeLot(state.lots.rice).totalQty, 0);

  for (const bad of [null, 'nonsense', 42, {}, { lots: 'no' }, { lots: { rice: { members: [], tiers: [] } } }]) {
    const res = sanitize(bad);
    assert.ok(res.state.lots.rice, 'a lot always exists');
    assert.equal(computeLot(res.state.lots.rice).totalQty, 0);
  }
});

test('a good saved state survives the round trip', () => {
  let state = buildInitial();
  state = act(state, { type: 'order', memberId: 'amaka', qty: 3, capPerUnit: 59000 });
  const stored = serialize(state);
  const { state: reloaded, recovered } = parseStored(stored);
  assert.equal(recovered, false);
  assert.equal(reloaded.lots.rice.members.find((m) => m.id === 'amaka').qty, 3);
  assert.equal(computeLot(reloaded.lots.rice).unitPrice, 62000);
});

test('sanitize repairs duplicate or missing activity IDs without changing event content or order', () => {
  const state = buildInitial();
  state.lots.rice.activity = [
    { id: 'rice-a9', type: 'order', text: 'first event', at: '2026-12-15T10:00:00.000Z' },
    { id: 'rice-a9', type: 'price', text: 'second event', at: '2026-12-15T10:00:01.000Z' },
    { id: 'rice-a11', type: 'lock', text: 'third event', at: '2026-12-15T10:00:02.000Z' },
    { type: 'pay', text: 'fourth event', at: '2026-12-15T10:00:03.000Z' },
  ];

  const { state: repaired } = sanitize({ lots: state.lots, activeLotId: 'rice' });
  const activity = repaired.lots.rice.activity;
  assert.equal(new Set(activity.map((entry) => entry.id)).size, activity.length);
  assert.deepEqual(activity.map((entry) => entry.text), ['first event', 'second event', 'third event', 'fourth event']);
  assert.deepEqual(activity.map((entry) => entry.at), state.lots.rice.activity.map((entry) => entry.at));
  assert.ok(activity.every((entry) => typeof entry.id === 'string' && entry.id.length > 0));
});

test('a saved-state repair is safe when storage refuses the write', () => {
  const state = buildInitial();
  state.lots.rice.activity = [
    { id: 'rice-a1', type: 'order', text: 'first', at: AT },
    { id: 'rice-a1', type: 'price', text: 'second', at: AT },
  ];
  const { state: repaired } = sanitize({ lots: state.lots, activeLotId: 'rice' });
  assert.equal(repaired.lots.rice.activity.length, 2);
  assert.equal(new Set(repaired.lots.rice.activity.map((entry) => entry.id)).size, 2);
  assert.deepEqual(repaired.lots.rice.activity.map((entry) => entry.text), ['first', 'second']);
});

test('broken JSON is survivable', () => {
  const { state } = parseStored('{"lots": ');
  assert.equal(computeLot(state.lots.rice).totalQty, 0);
});

test('hydrate replaces the lots when another tab saved first', () => {
  let tabA = buildInitial();
  tabA = act(tabA, { type: 'order', memberId: 'amaka', qty: 2 });
  const payload = JSON.parse(serialize(tabA));

  let tabB = buildInitial();
  tabB = act(tabB, { type: 'order', memberId: 'tunde', qty: 2 });
  tabB = reduce(tabB, { type: 'hydrate', payload });
  assert.equal(tabB.lots.rice.members.find((m) => m.id === 'amaka').qty, 2, 'the other tab order is kept');
  assert.equal(tabB.lots.rice.members.find((m) => m.id === 'tunde').qty, 0, 'this tab stops showing a stale order');
  assert.match(tabB.notice.text, /Another tab/);
});

test('isValidLot accepts a real lot and rejects partial ones', () => {
  const lot = buildInitial().lots.rice;
  assert.equal(isValidLot(lot), true);
  assert.equal(isValidLot({ ...lot, members: [] }), false);
  assert.equal(isValidLot({ ...lot, tiers: [{ qty: 1, price: 'free' }] }), false);
  assert.equal(isValidLot({ ...lot, targetQty: 0 }), false);
  assert.equal(isValidLot({ ...lot, lock: { qty: 1 } }), false);
});

test('selecting a lot that does not exist leaves the app on the current lot', () => {
  const state = buildInitial();
  const next = reduce(state, { type: 'select', lotId: 'not-a-lot' });
  assert.equal(next.activeLotId, 'rice');
});
