// BulkPadi lot engine.
// Pure functions: given a lot and an action, return a new lot. No UI, no storage,
// no network. The whole demo rests on the rules in this file:
//   - price per bag is set by the quantity tier the lot has reached
//   - a lot can only be locked when the target is full AND every household's
//     price cap is respected
//   - cancelling is free until the lot is locked

const MAX_BAGS_PER_HOUSEHOLD = 4;

export function deepestPrice(tiers) {
  return tiers.reduce((low, tier) => (tier.price < low ? tier.price : low), tiers[0].price);
}

// A cap under the deepest price the lot can ever reach is a dead end: the lot
// could fill for ever and the gate would still refuse. Say so instead of
// promising a price that will never exist.
function capError(lot, capPerUnit) {
  if (!Number.isFinite(capPerUnit) || capPerUnit <= 0) {
    return 'Enter a price cap in naira.';
  }
  const floor = deepestPrice(lot.tiers);
  if (capPerUnit < floor) {
    return `A cap of ${money(capPerUnit)} can never be met: the lowest price this lot can reach is ${money(floor)} per bag.`;
  }
  return null;
}

export function tierAt(tiers, qty) {
  let found = tiers[0];
  for (const tier of tiers) {
    if (qty >= tier.qty) found = tier;
  }
  return found;
}

export function nextTierAfter(tiers, qty) {
  return tiers.find((tier) => qty < tier.qty) || null;
}

export function computeLot(lot) {
  const joined = lot.members.filter((m) => m.qty > 0 && m.status !== 'cancelled');
  const totalQty = joined.reduce((sum, m) => sum + m.qty, 0);

  const locked = Boolean(lot.lock);
  const unitPrice = locked ? lot.lock.unitPrice : tierAt(lot.tiers, totalQty).price;
  const next = locked ? null : lot.tiers.find((t) => t.qty > totalQty && t.price < unitPrice) || null;
  const shortfall = Math.max(0, lot.targetQty - totalQty);

  const households = joined.map((member) => {
    const bill = member.qty * unitPrice;
    const retail = member.qty * lot.retailUnitPrice;
    const savings = retail - bill;
    return {
      id: member.id,
      name: member.name,
      initials: member.initials,
      hue: member.hue,
      qty: member.qty,
      capPerUnit: member.capPerUnit,
      bill,
      retail,
      savings,
      savingsPct: retail > 0 ? savings / retail : 0,
      capOk: unitPrice <= member.capPerUnit,
      capOver: Math.max(0, unitPrice - member.capPerUnit),
    };
  });

  const capBreaches = households
    .filter((h) => !h.capOk)
    .map((h) => ({ id: h.id, name: h.name, cap: h.capPerUnit, price: unitPrice, over: h.capOver }));

  const groupTotal = totalQty * unitPrice;
  const retailTotal = totalQty * lot.retailUnitPrice;
  const savingsTotal = retailTotal - groupTotal;
  const bills = lot.bills || [];
  const paidTotal = bills.filter((b) => b.status === 'paid').reduce((sum, b) => sum + b.amount, 0);
  const unpaidBills = bills.filter((b) => b.status === 'unpaid');

  const targetReached = totalQty >= lot.targetQty && totalQty > 0;
  const canLock = !locked && targetReached && capBreaches.length === 0;

  return {
    totalQty,
    targetQty: lot.targetQty,
    unitPrice,
    retailUnitPrice: lot.retailUnitPrice,
    next,
    shortfall,
    bagsToNextTier: next ? next.qty - totalQty : 0,
    progress: Math.min(1, lot.targetQty ? totalQty / lot.targetQty : 0),
    targetReached,
    households,
    capBreaches,
    canLock,
    locked,
    groupTotal,
    retailTotal,
    savingsTotal,
    savingsPct: retailTotal > 0 ? savingsTotal / retailTotal : 0,
    bills,
    paidTotal,
    unpaidTotal: groupTotal - paidTotal,
    unpaidCount: unpaidBills.length,
    paidCount: bills.length - unpaidBills.length,
    householdCount: joined.length,
    cancelled: lot.members.filter((m) => m.status === 'cancelled'),
    idle: lot.members.filter((m) => m.qty === 0 && m.status !== 'cancelled'),
  };
}

function nextActivityId(lot) {
  const prefix = `${lot.id}-a`;
  let max = 0;
  for (const entry of lot.activity || []) {
    if (typeof entry?.id !== 'string' || !entry.id.startsWith(prefix)) continue;
    const suffix = entry.id.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) continue;
    const number = Number(suffix);
    if (Number.isSafeInteger(number)) max = Math.max(max, number);
  }
  return `${prefix}${max + 1}`;
}

function logActivity(lot, type, text, at) {
  return [{ id: nextActivityId(lot), type, text, at }, ...(lot.activity || [])].slice(0, 60);
}

function logGroup(lot, from, text, at, tone = 'neutral') {
  return [...(lot.group || []), { id: `${lot.id}-g${(lot.group || []).length + 1}`, from, text, at, tone }];
}

function stamp(lot, at, changes) {
  return { ...lot, ...changes, seq: (lot.seq || 0) + 1, updatedAt: at };
}

function money(n) {
  return `₦${Math.round(n).toLocaleString('en-NG')}`;
}

function applyLock(lot, at) {
  const d = computeLot(lot);
  const bills = d.households.map((h) => ({
    memberId: h.id,
    name: h.name,
    initials: h.initials,
    hue: h.hue,
    qty: h.qty,
    unitPrice: d.unitPrice,
    amount: h.bill,
    retail: h.retail,
    savings: h.savings,
    status: 'unpaid',
    paidAt: null,
    method: null,
    reference: null,
    remindedAt: null,
  }));

  const lock = {
    qty: d.totalQty,
    unitPrice: d.unitPrice,
    total: d.groupTotal,
    retailTotal: d.retailTotal,
    savings: d.savingsTotal,
    at,
    households: d.householdCount,
  };

  return stamp(lot, at, {
    lock,
    bills,
    activity: logActivity(
      lot,
      'lock',
      `Lot locked at ${d.totalQty} bags, ${money(d.unitPrice)} per bag. Bills sent to ${d.householdCount} households.`,
      at,
    ),
    group: logGroup(
      lot,
      'BulkPadi',
      `Lot locked. ${d.totalQty} bags at ${money(d.unitPrice)} each. Bills are out — ${d.householdCount} households, ${money(d.groupTotal)} total.`,
      at,
      'lock',
    ),
  });
}

export function reduceLot(lot, action, at) {
  switch (action.type) {
    case 'order': {
      if (lot.lock) return { lot, error: 'This lot is already locked.' };
      const member = lot.members.find((m) => m.id === action.memberId);
      if (!member) return { lot, error: 'Unknown household.' };
      const qty = Math.max(0, Math.min(MAX_BAGS_PER_HOUSEHOLD, Math.round(action.qty)));
      if (qty === 0) return { lot, error: 'Pick at least one bag.' };
      if (action.capPerUnit != null) {
        const bad = capError(lot, action.capPerUnit);
        if (bad) return { lot, error: bad };
      }

      const before = computeLot(lot);
      const members = lot.members.map((m) =>
        m.id === member.id ? { ...m, qty, status: 'active' } : m,
      );
      const capPerUnit = action.capPerUnit != null ? Math.round(action.capPerUnit) : member.capPerUnit;
      const nextLot = { ...lot, members: members.map((m) => (m.id === member.id ? { ...m, capPerUnit } : m)) };

      const after = computeLot(nextLot);
      const isNew = member.qty === 0 || member.status === 'cancelled';
      const onlyCapMoved = member.qty === qty && member.capPerUnit !== capPerUnit;
      let next = stamp(lot, at, {
        members: nextLot.members,
        activity: logActivity(
          lot,
          'order',
          onlyCapMoved
            ? `${member.name} changed the price cap to ${money(capPerUnit)} a bag.`
            : `${member.name} ordered ${qty} ${qty === 1 ? 'bag' : 'bags'}${action.capPerUnit != null ? `, price cap ${money(capPerUnit)}` : ''}.`,
          at,
        ),
        group: logGroup(
          lot,
          member.name,
          isNew
            ? `${qty} ${qty === 1 ? 'bag' : 'bags'} for me please. My cap is ${money(capPerUnit)} a bag.`
            : `Change mine to ${qty} ${qty === 1 ? 'bag' : 'bags'}. Cap stays ${money(capPerUnit)}.`,
          at,
          'order',
        ),
      });

      if (after.unitPrice < before.unitPrice) {
        next = {
          ...next,
          activity: logActivity(
            next,
            'price',
            `Price break: ${after.totalQty} bags reached, ${money(after.unitPrice)} per bag.`,
            at,
          ),
          group: logGroup(
            next,
            'BulkPadi',
            `Price break! ${after.totalQty} bags together — now ${money(after.unitPrice)} per bag, down from ${money(before.unitPrice)}.`,
            at,
            'price',
          ),
        };
      }

      if (after.canLock && lot.autoLock !== false) {
        next = applyLock(next, at);
      }
      return { lot: next };
    }

    case 'cancel': {
      if (lot.lock) return { lot, error: 'Locked lots cannot be cancelled.' };
      const member = lot.members.find((m) => m.id === action.memberId);
      if (!member || member.qty === 0) return { lot, error: 'Nothing to cancel for this household.' };
      const before = computeLot(lot);
      const members = lot.members.map((m) =>
        m.id === member.id ? { ...m, qty: 0, status: 'cancelled' } : m,
      );
      const nextLot = { ...lot, members };
      const after = computeLot(nextLot);
      let next = stamp(lot, at, {
        members,
        activity: logActivity(
          lot,
          'cancel',
          `${member.name} pulled out before lock. ${after.shortfall} bags still needed.`,
          at,
        ),
        group: logGroup(
          lot,
          member.name,
          `Sorry, I have to pull out this time. Nothing owed, right?`,
          at,
          'cancel',
        ),
      });
      if (after.unitPrice > before.unitPrice) {
        next = {
          ...next,
          activity: logActivity(
            next,
            'price',
            `Lot dropped to ${after.totalQty} bags, price back to ${money(after.unitPrice)} per bag.`,
            at,
          ),
          group: logGroup(
            next,
            'BulkPadi',
            `Lot is back to ${after.totalQty} bags, so the price per bag is ${money(after.unitPrice)} again. ${after.shortfall} more to fill.`,
            at,
            'price',
          ),
        };
      }
      return { lot: next };
    }

    case 'cap': {
      if (lot.lock) return { lot, error: 'Locked lots keep the caps agreed at lock.' };
      const member = lot.members.find((m) => m.id === action.memberId);
      if (!member) return { lot, error: 'Unknown household.' };
      const bad = capError(lot, action.capPerUnit);
      if (bad) return { lot, error: bad };
      const capPerUnit = Math.round(action.capPerUnit);
      const members = lot.members.map((m) => (m.id === member.id ? { ...m, capPerUnit } : m));
      const after = computeLot({ ...lot, members });
      let next = stamp(lot, at, {
        members,
        activity: logActivity(lot, 'cap', `${member.name} set a price cap of ${money(capPerUnit)} per bag.`, at),
      });
      if (after.canLock && lot.autoLock !== false) next = applyLock(next, at);
      return { lot: next };
    }

    case 'lock': {
      if (lot.lock) return { lot, error: 'This lot is already locked.' };
      const d = computeLot(lot);
      if (d.shortfall > 0) {
        return { lot, error: `${d.shortfall} more ${d.shortfall === 1 ? 'bag' : 'bags'} needed before this lot can lock.` };
      }
      if (d.capBreaches.length > 0) {
        return {
          lot,
          error: `Price cap not met for ${d.capBreaches.map((b) => b.name).join(', ')} at ${money(d.unitPrice)} per bag.`,
        };
      }
      return { lot: applyLock(lot, at) };
    }

    case 'pay': {
      if (!lot.lock) return { lot, error: 'Bills only exist after the lot is locked.' };
      const bill = (lot.bills || []).find((b) => b.memberId === action.memberId);
      if (!bill) return { lot, error: 'No bill for this household.' };
      if (bill.status === 'paid') return { lot, error: 'Already paid.' };
      const reference = `BKP-${lot.id.toUpperCase()}-${String((lot.bills || []).filter((b) => b.status === 'paid').length + 1).padStart(3, '0')}`;
      const bills = lot.bills.map((b) =>
        b.memberId === action.memberId
          ? { ...b, status: 'paid', paidAt: at, method: action.method || 'demo', reference }
          : b,
      );
      const paidNow = bills.filter((b) => b.status === 'paid').length;
      return {
        lot: stamp(lot, at, {
          bills,
          activity: logActivity(lot, 'pay', `${bill.name} paid ${money(bill.amount)} (${action.method || 'demo'}).`, at),
          group: logGroup(
            lot,
            'BulkPadi',
            `${bill.name} has paid ${money(bill.amount)}. ${paidNow} of ${bills.length} households settled.`,
            at,
            'pay',
          ),
        }),
      };
    }

    case 'remind': {
      if (!lot.lock) return { lot, error: 'No bills to chase yet.' };
      const unpaid = (lot.bills || []).filter((b) => b.status === 'unpaid');
      if (unpaid.length === 0) return { lot, error: 'Everyone has paid.' };
      const bills = lot.bills.map((b) => (b.status === 'unpaid' ? { ...b, remindedAt: at } : b));
      return {
        lot: stamp(lot, at, {
          bills,
          activity: logActivity(lot, 'remind', `Payment reminder sent to ${unpaid.length} households.`, at),
          group: logGroup(
            lot,
            'BulkPadi',
            `Gentle reminder: ${unpaid.length} households still to pay. Nothing moves until everyone is settled — no one is left carrying the bag alone.`,
            at,
            'remind',
          ),
        }),
      };
    }

    case 'autolock': {
      return { lot: stamp(lot, at, { autoLock: Boolean(action.value) }) };
    }

    default:
      return { lot, error: `Unknown action ${action.type}.` };
  }
}

export function resetLot(lot) {
  return {
    ...lot,
    members: lot.members.map((m) => ({ ...m, qty: 0, status: 'active', capPerUnit: m.baseCap })),
    lock: null,
    bills: [],
    activity: [],
    group: [],
    seq: 0,
    updatedAt: null,
  };
}
