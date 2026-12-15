import { useEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './store.jsx';
import { Announcer, Logo, Sheet, naira } from './ui/bits.jsx';
import Board from './ui/Board.jsx';
import Bills from './ui/Bills.jsx';
import GroupFeed from './ui/GroupFeed.jsx';
import Landing from './ui/Landing.jsx';
import { AddOrderSheet, CheckoutSheet, MemberSheet } from './ui/Sheets.jsx';

function useRoute() {
  const read = () => (window.location.hash.startsWith('#/app') ? 'app' : 'home');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onHash = () => setRoute(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

const TABS = [
  { id: 'board', label: 'Lot board' },
  { id: 'bills', label: 'Bills' },
  { id: 'group', label: 'Group' },
];

function TabIcon({ id }) {
  if (id === 'board') {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9">
        <rect x="4" y="11" width="4.4" height="9" rx="1.6" />
        <rect x="9.8" y="7" width="4.4" height="13" rx="1.6" />
        <rect x="15.6" y="11" width="4.4" height="9" rx="1.6" />
      </svg>
    );
  }
  if (id === 'bills') {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z" />
        <path d="M9.5 9h5M9.5 13h5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9">
      <path d="M4 5.5h11a2 2 0 012 2v11H6a2 2 0 01-2-2z" />
      <path d="M17 9.5h2.5a.5.5 0 01.5.5v6a1.5 1.5 0 01-1.5 1.5H17" />
    </svg>
  );
}

function Shell() {
  const { state, lot, derived: d, setTab, reset, runDemo, dispatch } = useApp();
  const route = useRoute();
  const [addOpen, setAddOpen] = useState(false);
  const [memberId, setMemberId] = useState(null);
  const [payId, setPayId] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const [confirmDemo, setConfirmDemo] = useState(false);
  const seen = useRef({ price: d.unitPrice, qty: d.totalQty, locked: d.locked, paid: d.paidCount });

  // S2: announce the things that change money or the lock, for screen readers.
  useEffect(() => {
    const before = seen.current;
    const said = [];
    if (d.totalQty !== before.qty) said.push(`${d.totalQty} of ${d.targetQty} bags in the lot.`);
    if (d.unitPrice !== before.price) said.push(`Price is now ${naira(d.unitPrice)} per bag.`);
    if (d.locked && !before.locked) {
      said.push(`Lot locked at ${naira(d.unitPrice)} a bag. ${lot.bills.length} bills issued.`);
    }
    if (d.paidCount !== before.paid) {
      said.push(`${d.paidCount} of ${lot.bills.length} households have paid.`);
    }
    if (d.capBreaches.length > 0) {
      said.push(`Cap blocking the lock: ${d.capBreaches.map((b) => b.name).join(', ')}.`);
    }
    if (said.length > 0) setAnnouncement(said.join(' '));
    seen.current = { price: d.unitPrice, qty: d.totalQty, locked: d.locked, paid: d.paidCount };
  }, [d, lot]);

  useEffect(() => {
    if (route === 'app') window.scrollTo({ top: 0 });
  }, [route, state.tab]);

  const enter = () => {
    window.location.hash = '#/app';
  };

  const riceLot = state.lots.rice;
  const demoWouldClear = riceLot.members.some((m) => m.qty > 0) || Boolean(riceLot.lock);
  const startDemo = () => {
    if (demoWouldClear) setConfirmDemo(true);
    else runDemo();
  };

  if (route === 'home') {
    return <Landing onEnter={enter} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="topbar-brand" href="#/" aria-label="BulkPadi home">
            <Logo size={30} withWord />
          </a>
          <div className="topbar-mid">
            <span className="topbar-group">{lot.groupName}</span>
            <span className="topbar-meta">
              {d.locked ? `${d.householdCount} in · locked` : `${d.householdCount} in · ${d.totalQty}/${d.targetQty} bags`}
            </span>
          </div>
          <button className="btn btn-ghost btn-xs demo-btn" onClick={startDemo} disabled={state.running}>
            {state.running ? 'Running…' : 'Run demo'}
          </button>
        </div>
        {state.demoNote && (
          <div className="demo-note-bar" role="status" data-surface="light">
            <span className="demo-dot" aria-hidden="true" />
            <span>{state.demoNote}</span>
          </div>
        )}
      </header>

      <main className="app-main">
        {state.tab === 'board' && (
          <Board
            onAddOrder={() => setAddOpen(true)}
            onOpenMember={(m) => setMemberId(m.id)}
            onRunDemo={runDemo}
          />
        )}
        {state.tab === 'bills' && <Bills onPay={(id) => setPayId(id)} />}
        {state.tab === 'group' && <GroupFeed />}
      </main>

      <nav className="tabbar" aria-label="Sections">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className={`tab ${state.tab === tab.id ? 'on' : ''}`}
            onClick={() => setTab(tab.id)}
            aria-current={state.tab === tab.id ? 'page' : undefined}
          >
            <TabIcon id={tab.id} />
            <span>{tab.label}</span>
          </button>
        ))}
        <button
          className="tab tab-add"
          onClick={() => setAddOpen(true)}
          disabled={d.locked}
          aria-label={d.locked ? 'Lot is locked, no more orders' : 'Add an order'}
        >
          <span className="tab-add-mark" aria-hidden="true">
            +
          </span>
          <span>{d.locked ? 'Locked' : 'Order'}</span>
        </button>
      </nav>

      <AddOrderSheet open={addOpen} onClose={() => setAddOpen(false)} />
      {memberId && <MemberSheet memberId={memberId} onClose={() => setMemberId(null)} onPay={(id) => { setMemberId(null); setPayId(id); }} />}
      {payId && <CheckoutSheet memberId={payId} onClose={() => setPayId(null)} />}

      <Announcer message={announcement} />

      {state.notice && (
        <div
          className={`toast ${state.notice.tone}`}
          role={state.notice.tone === 'warn' ? 'alert' : 'status'}
          data-surface="light"
          onClick={() => dispatch({ type: 'clearNotice' })}
        >
          {state.notice.text}
        </div>
      )}

      {confirmDemo && (
        <Sheet open onClose={() => setConfirmDemo(false)} kicker="Run demo" title="Run the demo?">
          <p className="sheet-lead">
            The demo starts from an empty rice lot and fills it one order at a time. Anything already added to the rice
            lot is cleared first, and that cannot be undone.
          </p>
          <div className="confirm-actions">
            <button
              className="btn btn-danger btn-sm"
              onClick={() => {
                setConfirmDemo(false);
                runDemo();
              }}
            >
              Yes, run the demo
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setConfirmDemo(false)}>
              No, keep what I have
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
