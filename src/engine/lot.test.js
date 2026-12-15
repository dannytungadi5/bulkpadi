import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLot, reduceLot, tierAt, resetLot } from './lot.js';
import { LOTS } from './seed.js';

const T = '2026-12-15T10:00:00.000Z';

function freshLot() {
  const base = LOTS.find((l) => l.id === 'rice');
  return resetLot(JSON.parse(JSON.stringify(base)));
}

function order(lot, memberId, qty, capPerUnit) {
  return reduceLot(lot, { type: 'order', memberId, qty, capPerUnit }, T);
}

test('price per bag falls as the lot fills', () => {
  let lot = freshLot();
  assert.equal(computeLot(lot).unitPrice, 62000);

  lot = order(lot, 'amaka', 2).lot;
  assert.equal(computeLot(lot).unitPrice, 62000);

  lot = order(lot, 'tunde', 2).lot;
  assert.equal(computeLot(lot).unitPrice, 58500);

  lot = order(lot, 'ngozi', 2).lot;
  lot = order(lot, 'bola', 2).lot;
  const d = computeLot(lot);
  assert.equal(d.totalQty, 8);
  assert.equal(d.unitPrice, 55000);
  assert.ok(d.savingsTotal > 0);
});

test('tier lookup picks the highest tier reached', () => {
  const tiers = [
    { qty: 1, price: 62000 },
    { qty: 4, price: 58500 },
    { qty: 8, price: 55000 },
  ];
  assert.equal(tierAt(tiers, 0).price, 62000);
  assert.equal(tierAt(tiers, 3).price, 62000);
  assert.equal(tierAt(tiers, 4).price, 58500);
  assert.equal(tierAt(tiers, 9).price, 55000);
});

test('cancelling before lock is free and moves the price back up', () => {
  let lot = freshLot();
  lot = order(lot, 'amaka', 2).lot;
  lot = order(lot, 'tunde', 2).lot;
  lot = order(lot, 'ngozi', 2).lot;
  lot = order(lot, 'bola', 2).lot;
  assert.equal(computeLot(lot).unitPrice, 55000);

  const res = reduceLot(lot, { type: 'cancel', memberId: 'bola' }, T);
  assert.equal(res.error, undefined);
  const d = computeLot(res.lot);
  assert.equal(d.totalQty, 6);
  assert.equal(d.unitPrice, 58500);
  assert.equal(d.cancelled.length, 1);
  assert.equal(d.cancelled[0].id, 'bola');
});

test('a full lot does not lock while one household price cap is unmet', () => {
  let lot = freshLot();
  lot = order(lot, 'amaka', 2).lot;
  lot = order(lot, 'tunde', 2).lot;
  lot = order(lot, 'ngozi', 2).lot;
  lot = order(lot, 'bola', 2).lot;

  const d = computeLot(lot);
  assert.equal(d.totalQty, 8, 'target is full');
  assert.equal(d.targetReached, true);
  assert.equal(d.unitPrice, 55000);
  assert.equal(d.capBreaches.length, 1);
  assert.equal(d.capBreaches[0].id, 'ngozi');
  assert.equal(d.canLock, false);
  assert.equal(d.locked, false);
  assert.equal(lot.lock, null, 'auto-lock must refuse');

  const forced = reduceLot(lot, { type: 'lock' }, T);
  assert.ok(forced.error, 'explicit lock must be refused too');
  assert.equal(forced.lot.lock, null);
});

test('lot refuses to lock while the target is short', () => {
  let lot = freshLot();
  lot = order(lot, 'amaka', 2).lot;
  const d = computeLot(lot);
  assert.equal(d.shortfall, 6);
  assert.equal(d.canLock, false);
  const res = reduceLot(lot, { type: 'lock' }, T);
  assert.match(res.error, /more bags/);
});

test('lot locks when the target is full and every cap is met, then bills split', () => {
  let lot = freshLot();
  lot = order(lot, 'amaka', 2).lot;
  lot = order(lot, 'tunde', 2).lot;
  lot = order(lot, 'ngozi', 2).lot;
  lot = order(lot, 'bola', 2).lot;
  lot = reduceLot(lot, { type: 'cancel', memberId: 'bola' }, T).lot;
  lot = order(lot, 'chidi', 2).lot;
  lot = order(lot, 'yemi', 2).lot;

  const d = computeLot(lot);
  assert.equal(d.totalQty, 10);
  assert.equal(d.unitPrice, 52500);
  assert.equal(d.locked, true, 'auto-lock fires at 10 bags');
  assert.equal(lot.bills.length, 5);
  assert.equal(d.savingsTotal, 95000);

  const billSum = lot.bills.reduce((s, b) => s + b.amount, 0);
  assert.equal(billSum, 525000);
  assert.equal(billSum, lot.lock.total);
  for (const bill of lot.bills) {
    assert.equal(bill.amount, bill.qty * 52500);
    assert.equal(bill.status, 'unpaid');
  }
});

test('agent activity IDs stay unique across price breaks, follow-up actions, and auto-lock', () => {
  let lot = freshLot();
  for (const [type, memberId, qty] of [
    ['order', 'amaka', 2],
    ['order', 'tunde', 2],
    ['order', 'ngozi', 2],
    ['order', 'bola', 2],
    ['cancel', 'bola'],
    ['order', 'chidi', 2],
    ['order', 'yemi', 2],
  ]) {
    lot = reduceLot(lot, { type, memberId, qty }, T).lot;
  }

  const ids = lot.activity.map((entry) => entry.id);
  assert.equal(lot.activity.length, 13);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(lot.lock, 'the final order still auto-locks');
});

test('payment status changes and totals follow', () => {
  let lot = freshLot();
  lot = order(lot, 'amaka', 2).lot;
  lot = order(lot, 'tunde', 2).lot;
  lot = order(lot, 'ngozi', 2).lot;
  lot = order(lot, 'chidi', 2).lot;
  lot = order(lot, 'yemi', 2).lot;
  assert.equal(lot.lock.qty, 10);

  const paid = reduceLot(lot, { type: 'pay', memberId: 'amaka', method: 'card' }, T).lot;
  const d = computeLot(paid);
  assert.equal(d.paidCount, 1);
  assert.equal(d.unpaidCount, 4);
  assert.equal(d.paidTotal, 105000);
  assert.equal(d.unpaidTotal, 420000);
  assert.equal(paid.bills.find((b) => b.memberId === 'amaka').reference, 'BKP-RICE-001');

  const again = reduceLot(paid, { type: 'pay', memberId: 'amaka' }, T);
  assert.match(again.error, /Already paid/);
});

test('reminders reach only unpaid households', () => {
  let lot = freshLot();
  for (const id of ['amaka', 'tunde', 'ngozi', 'chidi', 'yemi']) lot = order(lot, id, 2).lot;
  lot = reduceLot(lot, { type: 'pay', memberId: 'tunde', method: 'transfer' }, T).lot;
  const reminded = reduceLot(lot, { type: 'remind' }, T).lot;
  const unpaid = reminded.bills.filter((b) => b.status === 'unpaid');
  assert.equal(unpaid.length, 4);
  assert.ok(unpaid.every((b) => b.remindedAt));
  assert.equal(reminded.bills.find((b) => b.memberId === 'tunde').remindedAt, null);
});

test('nothing changes after lock: no new orders, no cancels, no cap edits', () => {
  let lot = freshLot();
  for (const id of ['amaka', 'tunde', 'ngozi', 'chidi', 'yemi']) lot = order(lot, id, 2).lot;
  assert.ok(lot.lock);
  assert.ok(reduceLot(lot, { type: 'order', memberId: 'bola', qty: 2 }, T).error);
  assert.ok(reduceLot(lot, { type: 'cancel', memberId: 'amaka' }, T).error);
  assert.ok(reduceLot(lot, { type: 'cap', memberId: 'amaka', capPerUnit: 90000 }, T).error);
});

test('per-household savings cards add up to the lot saving', () => {
  let lot = freshLot();
  for (const id of ['amaka', 'tunde', 'ngozi', 'chidi', 'yemi']) lot = order(lot, id, 2).lot;
  const d = computeLot(lot);
  const cardSavings = d.households.reduce((s, h) => s + h.savings, 0);
  assert.equal(cardSavings, d.savingsTotal);
  assert.equal(d.savingsTotal, d.retailTotal - d.groupTotal);
  for (const h of d.households) {
    assert.equal(h.bill, h.qty * d.unitPrice);
    assert.equal(h.savings, h.qty * (d.retailUnitPrice - d.unitPrice));
  }
});

test('scripted demo produces the beats shown in the video', () => {
  let lot = freshLot();
  const snapshots = [];
  const script = [
    ['order', 'amaka', 2],
    ['order', 'tunde', 2],
    ['order', 'ngozi', 2],
    ['order', 'bola', 2],
    ['cancel', 'bola'],
    ['order', 'chidi', 2],
    ['order', 'yemi', 2],
  ];
  for (const [type, memberId, qty] of script) {
    lot = reduceLot(lot, { type, memberId, qty }, T).lot;
    const d = computeLot(lot);
    snapshots.push({ qty: d.totalQty, price: d.unitPrice, locked: d.locked });
  }
  assert.deepEqual(snapshots.map((s) => s.qty), [2, 4, 6, 8, 6, 8, 10]);
  assert.deepEqual(snapshots.map((s) => s.price), [62000, 58500, 58500, 55000, 58500, 55000, 52500]);
  assert.deepEqual(snapshots.map((s) => s.locked), [false, false, false, false, false, false, true]);
});
