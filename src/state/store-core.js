// App state, kept out of React so it can be tested without a DOM.
// Everything here is pure: state in, state out. Storage and React live in store.jsx.
import { LOTS } from '../engine/seed.js';
import { reduceLot, resetLot } from '../engine/lot.js';

export const STORAGE_KEY = 'bulkpadi.state.v1';
export const clone = (value) => JSON.parse(JSON.stringify(value));

const num = (value) => typeof value === 'number' && Number.isFinite(value);

export function buildInitial() {
  const lots = {};
  for (const lot of LOTS) lots[lot.id] = resetLot(clone(lot));
  return { lots, activeLotId: 'rice', tab: 'board', notice: null, demoNote: null, running: false, recovered: false };
}

// A saved lot is only usable if the fields the engine reads are the right shape.
// Anything else gets thrown away instead of crashing the tree.
export function isValidLot(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (!Array.isArray(raw.members) || raw.members.length === 0) return false;
  if (!raw.members.every((m) => m && typeof m.id === 'string' && num(m.qty) && m.qty >= 0 && num(m.capPerUnit) && m.capPerUnit > 0)) return false;
  if (!Array.isArray(raw.tiers) || raw.tiers.length === 0) return false;
  if (!raw.tiers.every((t) => t && num(t.qty) && t.qty > 0 && num(t.price) && t.price > 0)) return false;
  if (!num(raw.targetQty) || raw.targetQty <= 0) return false;
  if (!num(raw.retailUnitPrice) || raw.retailUnitPrice <= 0) return false;
  if (raw.bills != null && !Array.isArray(raw.bills)) return false;
  if (raw.lock != null && (!num(raw.lock.unitPrice) || !num(raw.lock.qty))) return false;
  return true;
}

function normalizeActivityIds(lotId, activity) {
  const prefix = `${lotId}-a`;
  let max = 0;
  for (const entry of activity) {
    if (typeof entry?.id !== 'string' || !entry.id.startsWith(prefix)) continue;
    const suffix = entry.id.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) continue;
    const number = Number(suffix);
    if (Number.isSafeInteger(number)) max = Math.max(max, number);
  }

  const seen = new Set();
  let changed = false;
  const normalized = activity.map((entry) => {
    const id = typeof entry?.id === 'string' ? entry.id : '';
    if (id && !seen.has(id)) {
      seen.add(id);
      return entry;
    }

    changed = true;
    let nextId;
    do {
      max += 1;
      nextId = `${prefix}${max}`;
    } while (seen.has(nextId));
    seen.add(nextId);
    return { ...entry, id: nextId };
  });
  return changed ? normalized : activity;
}

// Takes whatever was in storage and returns something the app can always render.
export function sanitize(raw) {
  const fresh = buildInitial();
  if (!raw || typeof raw !== 'object' || !raw.lots || typeof raw.lots !== 'object') {
    return { state: { ...fresh, recovered: Boolean(raw) }, recovered: Boolean(raw) };
  }

  let recovered = false;
  const lots = {};
  for (const base of LOTS) {
    const baseLot = resetLot(clone(base));
    const saved = raw.lots[base.id];
    if (saved && isValidLot(saved)) {
      lots[base.id] = {
        ...baseLot,
        ...saved,
        members: saved.members.map((m) => ({ ...m })),
        bills: Array.isArray(saved.bills) ? saved.bills.map((b) => ({ ...b })) : [],
        activity: normalizeActivityIds(base.id, Array.isArray(saved.activity) ? saved.activity : []),
        group: Array.isArray(saved.group) ? saved.group : [],
      };
    } else {
      if (saved !== undefined) recovered = true;
      lots[base.id] = baseLot;
    }
  }

  const activeLotId = typeof raw.activeLotId === 'string' && lots[raw.activeLotId] ? raw.activeLotId : 'rice';
  return { state: { ...fresh, lots, activeLotId, recovered }, recovered };
}

export function parseStored(text) {
  if (!text) return { state: buildInitial(), recovered: false };
  try {
    return sanitize(JSON.parse(text));
  } catch {
    // the save could not be read at all: start clean and say so, rather than
    // pretending the demo was empty
    return { state: { ...buildInitial(), recovered: true }, recovered: true };
  }
}

// The part of the state that is worth syncing between tabs. savedAt is deliberately
// left out: a new timestamp is not a change, and treating it as one made two tabs
// ping-pong writes and false "another tab changed this" notices.
export function contentKey(state) {
  return JSON.stringify({ lots: state.lots, activeLotId: state.activeLotId });
}

export function serialize(state) {
  return JSON.stringify({ lots: state.lots, activeLotId: state.activeLotId, savedAt: Date.now() });
}

const notice = (tone, text) => ({ id: `${Date.now()}-${Math.random()}`, tone, text });

export function reduce(state, action) {
  switch (action.type) {
    case 'act': {
      const lotId = action.lotId || state.activeLotId;
      const lot = state.lots[lotId];
      if (!lot) return state;
      const result = reduceLot(lot, action.action, action.at);
      if (!result || result.error || !result.lot) {
        return { ...state, notice: notice('warn', result?.error || 'That change was not applied.') };
      }
      return { ...state, lots: { ...state.lots, [lotId]: result.lot }, notice: null };
    }
    case 'select':
      return state.lots[action.lotId] ? { ...state, activeLotId: action.lotId } : state;
    case 'tab':
      return { ...state, tab: action.tab };
    case 'reset': {
      const lot = state.lots[action.lotId];
      if (!lot) return state;
      return {
        ...state,
        lots: { ...state.lots, [action.lotId]: resetLot(lot) },
        notice: notice('info', 'Demo lot reset. Nothing owed, nothing locked.'),
        demoNote: null,
      };
    }
    case 'hydrate': {
      const { state: next, recovered } = sanitize(action.payload);
      if (contentKey(next) === contentKey(state)) return state;
      return {
        ...state,
        lots: next.lots,
        activeLotId: next.activeLotId,
        recovered: state.recovered || recovered,
        notice: notice('info', action.text || 'Another tab changed this lot, so this tab reloaded it.'),
      };
    }
    case 'notice':
      return { ...state, notice: action.notice };
    case 'clearNotice':
      return { ...state, notice: null };
    case 'demoNote':
      return { ...state, demoNote: action.text };
    case 'running':
      return { ...state, running: action.value };
    case 'dismissRecovered':
      return { ...state, recovered: false };
    default:
      return state;
  }
}
