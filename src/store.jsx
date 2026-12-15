import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { DEMO_SCRIPT } from './engine/seed.js';
import { computeLot } from './engine/lot.js';
import { STORAGE_KEY, buildInitial, contentKey, parseStored, reduce, serialize } from './state/store-core.js';

const nowISO = () => new Date().toISOString();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const AppCtx = createContext(null);

export function useApp() {
  const value = useContext(AppCtx);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}

function load() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const { state, recovered } = parseStored(stored);
    if (!recovered && stored) {
      try {
        const saved = JSON.parse(stored);
        if (contentKey(saved) !== contentKey(state)) {
          window.localStorage.setItem(STORAGE_KEY, serialize(state));
        }
      } catch {
        // Storage can reject a repair; the normalized state still works in memory.
      }
    }
    if (!recovered) return state;
    return {
      ...state,
      notice: {
        id: `${Date.now()}-rec`,
        tone: 'warn',
        text: 'Saved demo data could not be read, so the lot started fresh.',
      },
    };
  } catch {
    return buildInitial();
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reduce, undefined, load);
  const timers = useRef([]);
  const cancelled = useRef(false);
  const lastWritten = useRef(contentKey(state));
  const current = useRef(state);
  current.current = state;

  // Persist only when the content changed. savedAt alone is not a change, so a second
  // tab opening (which used to write immediately) no longer looks like an edit.
  useEffect(() => {
    try {
      const key = contentKey(state);
      if (key === lastWritten.current) return;
      lastWritten.current = key;
      window.localStorage.setItem(STORAGE_KEY, serialize(state));
    } catch {
      /* private mode or a full quota: the demo still runs, it just will not persist */
    }
  }, [state]);

  // T1: another tab changed the lot. Reload it here instead of silently
  // overwriting each other, and say so.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== STORAGE_KEY) return;
      if (!event.newValue) return;
      try {
        const payload = JSON.parse(event.newValue);
        if (contentKey(payload) === contentKey(current.current)) return;
        lastWritten.current = contentKey(payload);
        dispatch({ type: 'hydrate', payload });
      } catch {
        dispatch({ type: 'hydrate', payload: null, text: 'Another tab saved data this tab could not read, so it started fresh.' });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (!state.notice) return undefined;
    // an error needs longer than a confirmation, and either can be dismissed by tapping it
    const t = setTimeout(() => dispatch({ type: 'clearNotice' }), state.notice.tone === 'warn' ? 11000 : 6000);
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
    if (!cancelled.current) {
      dispatch({
        type: 'demoNote',
        text: 'That is the whole loop: orders, a price break, a cap the gate refused to cross, the lock, then bills.',
      });
    }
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
