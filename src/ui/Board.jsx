import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store.jsx';
import { BagProgress, CountUp, PriceLadder, StatusPill, clockTime, naira, pct, useFlashOnChange } from './bits.jsx';

// On a wide screen the price pact sits in the right column, so the panel that carries
// the promise is on the first screen instead of under the fold.
function useWideLayout() {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia(query).matches));
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = (event) => setWide(event.matches);
    setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
}

function GateRow({ ok, label, detail }) {
  return (
    <li className={`gate-row ${ok ? 'ok' : 'bad'}`}>
      <span className="gate-mark" aria-hidden="true">
        {ok ? (
          <svg viewBox="0 0 24 24" width="15" height="15">
            <path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="15" height="15">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <span className="gate-text">
        <b>{label}</b>
        <small>{detail}</small>
      </span>
      <span className="sr-only">{ok ? 'met' : 'not met'}</span>
    </li>
  );
}

function HouseholdCard({ h, locked, onClick }) {
  return (
    <button
      className={`house-card ${h.capOk ? '' : 'at-risk'}`}
      onClick={onClick}
      aria-label={`${h.name}, ${h.qty} ${h.qty === 1 ? 'bag' : 'bags'}, bill ${naira(h.bill)}, cap ${naira(h.capPerUnit)}${h.capOk ? ', cap respected' : ', cap broken'}`}
    >
      <span className="avatar" style={{ '--hue': h.hue }} aria-hidden="true">
        {h.initials}
      </span>
      <span className="house-name">{h.name}</span>
      <span className="house-bags">
        {h.qty} {h.qty === 1 ? 'bag' : 'bags'}
      </span>
      <span className="house-bill">{naira(h.bill)}</span>
      <span className="house-save">saves {naira(h.savings)}</span>
      <span className={`cap-chip ${h.capOk ? 'ok' : 'bad'}`}>
        cap {naira(h.capPerUnit)} {h.capOk ? '✓' : '✕'}
      </span>
      {locked && <span className="house-locked">bill sent</span>}
    </button>
  );
}

const ACTIVITY_ICON = {
  order: '＋',
  cancel: '↩',
  price: '↓',
  lock: '🔒',
  pay: '✓',
  remind: '!',
  cap: '⌃',
};

export default function Board({ onAddOrder, onOpenMember, onRunDemo }) {
  const { state, lot, derived: d, act, select, reset, runDemo } = useApp();
  const priceRef = useFlashOnChange(d.unitPrice);
  const wide = useWideLayout();
  const [confirmReset, setConfirmReset] = useState(false);
  const [opening, setOpening] = useState(false);
  const wasLocked = useRef(d.locked);

  // the reveal is decoration: it never blocks a control, and it removes itself
  useEffect(() => {
    if (d.locked && !wasLocked.current) {
      setOpening(true);
      const t = setTimeout(() => setOpening(false), 600);
      wasLocked.current = d.locked;
      return () => clearTimeout(t);
    }
    wasLocked.current = d.locked;
    return undefined;
  }, [d.locked]);

  const capBlocked = d.capBreaches.length > 0;
  // the household the gate is waiting on: the lowest cap breaks first
  const blocker = capBlocked ? [...d.capBreaches].sort((a, b) => a.cap - b.cap)[0] : null;
  const gateTargetDetail = d.targetReached
    ? `${d.totalQty} of ${d.targetQty} bags in the lot`
    : `${d.totalQty} of ${d.targetQty} bags, ${d.shortfall} more needed`;
  const gateCapDetail = capBlocked
    ? d.capBreaches.map((b) => `${b.name} caps at ${naira(b.cap)}`).join(', ') + ` — lot is at ${naira(d.unitPrice)}`
    : d.households.length === 0
      ? 'No orders yet, so no cap is at risk'
      : `All ${d.households.length} households accept ${naira(d.unitPrice)} a bag`;

  const gate = (
        <section className={`card gate-card ${opening ? 'opening' : ''}`} data-surface="light">
          <div className="gate-head">
            <p className="eyebrow">Price pact</p>
            {d.locked ? (
              <span className="gate-state locked">locked</span>
            ) : (
              <label className="auto-lock">
                <input
                  type="checkbox"
                  checked={lot.autoLock !== false}
                  onChange={(e) => act({ type: 'autolock', value: e.target.checked })}
                />
                <span>Agent auto-lock</span>
              </label>
            )}
          </div>
          <ul className="gate-list">
            <GateRow ok={!capBlocked} label="Every household's cap respected" detail={gateCapDetail} />
            <GateRow ok={d.targetReached} label="Target full" detail={gateTargetDetail} />
          </ul>
          {d.locked ? (
            <div className="gate-locked" data-surface="dark">
              <div>
                <span className="eyebrow">Locked</span>
                <p>
                  <b>{lot.lock.qty} bags</b> at <b>{naira(lot.lock.unitPrice)}</b> · {naira(lot.lock.total)} total
                </p>
              </div>
              <div className="gate-locked-save">
                <span>{naira(lot.lock.savings)}</span>
                <small>saved vs retail</small>
              </div>
            </div>
          ) : capBlocked ? (
            <div className="gate-block">
              <button className="btn btn-primary btn-block" onClick={() => onOpenMember({ id: blocker.id })}>
                Raise {blocker.name}'s cap ({naira(blocker.cap)})
              </button>
              <p className="gate-foot">
                {d.capBreaches.length > 1
                  ? `${d.capBreaches.length} households sit under the price. ${blocker.name} has the lowest cap, so start there: the gate opens once every cap fits.`
                  : `${blocker.name} caps at ${naira(blocker.cap)} and the lot is at ${naira(d.unitPrice)}. Raise the cap and the gate can lock.`}
              </p>
            </div>
          ) : (
            <button className="btn btn-primary btn-block" disabled={!d.canLock} onClick={() => act({ type: 'lock' })}>
              {d.canLock ? 'Lock lot & split bills' : 'Waiting for the target'}
            </button>
          )}
          {!d.locked && (
            <p className="gate-foot">
              A cap is a promise to a household. While one is broken the agent keeps collecting instead of locking, and
              nobody is charged above the price they named.
            </p>
          )}
        </section>
  );

  return (
    <div className="board-grid">
      <div className="col-main">
        <section className="card board-card" data-surface="light">
          <div className="board-head">
            <div>
              <p className="eyebrow">Lot board</p>
              <h1 className="board-title">
                {lot.name} <span>{lot.detail}</span>
              </h1>
            </div>
            <StatusPill d={d} />
          </div>

          <div className="lot-switch" role="group" aria-label="Demo lots">
            {Object.values(state.lots).map((l) => (
              <button
                key={l.id}
                aria-pressed={l.id === lot.id}
                className={`lot-chip ${l.id === lot.id ? 'on' : ''}`}
                onClick={() => select(l.id)}
              >
                {l.name}
                {l.lock && <span className="chip-dot" aria-label="locked" />}
              </button>
            ))}
          </div>

          <div className="price-hero">
            <div className="price-main">
              <span className="price-label">{d.locked ? 'Final price per bag' : `Per ${lot.unit}, right now`}</span>
              <span className="price-value" ref={priceRef}>
                <CountUp value={d.unitPrice} />
              </span>
              <span className="price-was">
                alone it costs <s>{naira(d.retailUnitPrice)}</s>
                {d.unitPrice < d.retailUnitPrice && (
                  <>
                    {' '}
                    · each household keeps <b>{naira(d.retailUnitPrice - d.unitPrice)}</b> a bag
                  </>
                )}
              </span>
            </div>
            <div className={`price-badge ${d.totalQty > 0 && d.unitPrice < d.retailUnitPrice ? 'live' : ''}`}>
              <span>{d.totalQty > 0 ? pct(1 - d.unitPrice / d.retailUnitPrice) : '—'}</span>
              <small>{d.totalQty > 0 ? 'off retail' : 'no saving yet'}</small>
            </div>
          </div>

          <BagProgress d={d} />

          <div className="ladder-wrap">
            <p className="eyebrow">Price steps</p>
            <PriceLadder tiers={lot.tiers} qty={d.totalQty} unitPrice={d.unitPrice} locked={d.locked} />
            {!d.locked && d.next && d.next.price < d.unitPrice && (
              <p className="nudge">
                <b>{d.bagsToNextTier}</b> more {d.bagsToNextTier === 1 ? 'bag drops' : 'bags drop'} every bag to{' '}
                <b>{naira(d.next.price)}</b>
              </p>
            )}
            {!d.locked && !d.next && d.totalQty > 0 && (
              <p className="nudge">Deepest price step reached. Every extra bag is pure saving.</p>
            )}
          </div>

          <p className="board-source">
            Wholesale steps are illustrative, not a supplier quote.{' '}
            <a href="#/sources">Sources and how the saving is counted</a>
          </p>
        </section>

        {!wide && gate}

        {d.locked && (
          <section className="card summary-card" data-surface="dark">
            <p className="eyebrow">Lot summary</p>
            <h2>
              {lot.name} · {lot.detail}
            </h2>
            <div className="summary-stats">
              <div>
                <span>Bags in the lot</span>
                <b>{lot.lock.qty}</b>
              </div>
              <div>
                <span>Alone at retail</span>
                <b className="strike">{naira(lot.lock.retailTotal)}</b>
              </div>
              <div>
                <span>Paid together</span>
                <b>{naira(lot.lock.total)}</b>
              </div>
              <div>
                <span>Group saving</span>
                <b className="good">
                  {naira(lot.lock.savings)} <em>{pct(1 - lot.lock.unitPrice / lot.retailUnitPrice)}</em>
                </b>
              </div>
            </div>
            <div className="summary-pay">
              <span>
                <b>{d.paidCount}</b> of {lot.bills.length} households settled
              </span>
              <span>
                <b>{naira(d.unpaidTotal)}</b> still open
              </span>
            </div>
          </section>
        )}
      </div>

      <div className="col-side">
        {wide && gate}
        <section className="card houses-card" data-surface="dark">
          <div className="houses-head">
            <div>
              <p className="eyebrow">Households</p>
              <h2>
                {d.householdCount} in · {d.totalQty} {d.totalQty === 1 ? 'bag' : 'bags'}
              </h2>
            </div>
            <button
              className="btn btn-gold btn-sm"
              onClick={onAddOrder}
              disabled={d.locked}
              aria-label={d.locked ? 'Lot is locked, no more orders' : 'Add an order'}
            >
              {d.locked ? 'Lot locked' : '+ Add order'}
            </button>
          </div>

          {d.householdCount === 0 ? (
            <div className="empty">
              <p>No orders yet. Each order moves the board: more bags, lower price.</p>
              <div className="empty-actions">
                <button className="btn btn-ghost btn-sm" onClick={onAddOrder}>
                  Add the first order
                </button>
                <button className="btn btn-ghost btn-sm" onClick={runDemo} disabled={state.running}>
                  {state.running ? 'Demo running…' : 'Run the demo'}
                </button>
              </div>
            </div>
          ) : (
            <div className="house-grid">
              {d.households.map((h) => (
                <HouseholdCard key={h.id} h={h} locked={d.locked} onClick={() => onOpenMember(h)} />
              ))}
            </div>
          )}

          {(d.cancelled.length > 0 || d.idle.length > 0) && (
            <div className="house-rest">
              {d.cancelled.map((m) => (
                <button key={m.id} className="rest-chip out" onClick={() => onOpenMember(m)}>
                  {m.name} · pulled out
                </button>
              ))}
              {d.idle.map((m) => (
                <button key={m.id} className="rest-chip" onClick={() => onOpenMember(m)}>
                  {m.name} · not ordered
                </button>
              ))}
            </div>
          )}

          <div className="savings-strip">
            <span className="savings-strip-label">Group saving so far</span>
            <span className="savings-strip-value">
              <CountUp value={d.savingsTotal} />
            </span>
            <span className="savings-strip-sub">
              {d.groupTotal > 0 ? `${pct(d.savingsPct)} off ${naira(d.retailTotal)} at retail` : 'Add an order to start the saving'}
            </span>
          </div>
        </section>

        <section className="card log-card" data-surface="dark">
          <div className="log-head">
            <p className="eyebrow">Agent log</p>
            <button className="link-btn" onClick={() => setConfirmReset(true)}>
              Reset lot
            </button>
          </div>
          {confirmReset && (
            <div className="confirm-card">
              <p>
                <b>Reset the {lot.name.toLowerCase()} lot?</b> Orders, the lock and the bills go back to empty. This
                cannot be undone.
              </p>
              <div className="confirm-actions">
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    setConfirmReset(false);
                    reset(lot.id);
                  }}
                >
                  Yes, reset
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setConfirmReset(false)}>
                  No, keep it
                </button>
              </div>
            </div>
          )}
          {lot.activity.length === 0 ? (
            <p className="log-empty">The agent records every order, price step, cancel and lock here.</p>
          ) : (
            <ol className="log-list">
              {lot.activity.slice(0, 6).map((entry) => (
                <li key={entry.id} data-log-id={entry.id} className={`log-item ${entry.type}`}>
                  <span className="log-icon" aria-hidden="true">
                    {ACTIVITY_ICON[entry.type] || '•'}
                  </span>
                  <span className="log-text">{entry.text}</span>
                  <span className="log-time">{clockTime(entry.at)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
