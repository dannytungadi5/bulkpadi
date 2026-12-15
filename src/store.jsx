import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { LOTS, DEMO_SCRIPT } from './engine/seed.js';
import { computeLot, reduceLot, resetLot } from './engine/lot.js';

const STORAGE_KEY = 'bulkpadi.state.v1';
const clone = (value) => JSON.parse(JSON.stringify(value));
const nowISO = () => new Date().toISOString();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const AppCtx = createContext(null);

export function useApp() {
  const value = useContext(AppCtx);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}

function buildInitial() {
  const lots = {};
  for (const lot of LOTS) lots[lot.id] = resetLot(clone(lot));
  return { lots, activeLotId: 'rice', tab: 'board', notice: null, demoNote: null, running: false };
}

function load() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitial();
    const saved = JSON.parse(raw);
    if (!saved || !saved.lots) return buildInitial();
    const lots = {};
    for (const lot of LOTS) {
      const base = resetLot(clone(lot));
      const prior = saved.lots[lot.id];
      lots[lot.id] = prior ? { ...base, ...prior, members: prior.members || base.members } : base;
    }
    return { ...buildInitial(), lots, activeLotId: saved.activeLotId || 'rice' };
  } catch {
    return buildInitial();
  }
}

function reducer(state, action) {
  switch (action.type) {
    case 'act': {
      const lotId = action.lotId || state.activeLotId;
      const lot = state.lots[lotId];
      if (!lot) return state;
      const result = reduceLot(lot, action.action, action.at || nowISO());
      if (result.error) {
        return { ...state, notice: { id: `${Date.now()}-${Math.random()}`, tone: 'warn', text: result.error } };
      }
      return { ...state, lots: { ...state.lots, [lotId]: result.lot }, notice: null };
    }
    case 'select':
      return { ...state, activeLotId: action.lotId };
    case 'tab':
      return { ...state, tab: action.tab };
    case 'reset': {
      const lot = state.lots[action.lotId];
      if (!lot) return state;
      return {
        ...state,
        lots: { ...state.lots, [action.lotId]: resetLot(lot) },
        notice: { id: `${Date.now()}-r`, tone: 'info', text: 'Demo lot reset. Nothing owed, nothing locked.' },
        demoNote: null,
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
    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  const timers = useRef([]);
  const cancelled = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ lots: state.lots, activeLotId: state.activeLotId }),
      );
    } catch {
      /* private mode: the demo still runs, it just will not survive a reload */
    }
  }, [state.lots, state.activeLotId]);

  useEffect(() => {
    if (!state.notice) return undefined;
    const t = setTimeout(() => dispatch({ type: 'clearNotice' }), 4200);
    return () => clearTimeout(t);
  }, [state.notice]);

  useEffect(
    () => () => {
      cancelled.current = true;
      timers.current.forEach((t) => clearTimeout(t));
    },
    [],
  );

  const act = useCallback((action, lotId) => dispatch({ type: 'act', action, at: nowISO(), lotId }), []);
  const select = useCallback((lotId) => dispatch({ type: 'select', lotId }), []);
  const setTab = useCallback((tab) => dispatch({ type: 'tab', tab }), []);
  const reset = useCallback((lotId) => dispatch({ type: 'reset', lotId }), []);

  const runDemo = useCallback(async () => {
    cancelled.current = false;
    dispatch({ type: 'running', value: true });
    dispatch({ type: 'select', lotId: 'rice' });
    dispatch({ type: 'tab', tab: 'board' });
    dispatch({ type: 'reset', lotId: 'rice' });
    await sleep(650);
    for (const step of DEMO_SCRIPT) {
      if (cancelled.current) break;
      dispatch({ type: 'demoNote', text: step.note });
      if (step.cancel) {
        dispatch({ type: 'act', action: { type: 'cancel', memberId: step.cancel }, at: nowISO(), lotId: 'rice' });
      } else {
        dispatch({
          type: 'act',
          action: { type: 'order', memberId: step.memberId, qty: step.qty },
          at: nowISO(),
          lotId: 'rice',
        });
      }
      await sleep(1750);
      if (cancelled.current) break;
    }
    dispatch({ type: 'demoNote', text: 'Lot locked and bills split. Switch to Bills to watch the payment column move.' });
    dispatch({ type: 'running', value: false });
  }, []);

  const lot = state.lots[state.activeLotId];
  const derived = useMemo(() => computeLot(lot), [lot]);

  const value = useMemo(
    () => ({ state, lot, derived, act, select, setTab, reset, runDemo, dispatch }),
    [state, lot, derived, act, select, setTab, reset, runDemo],
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
