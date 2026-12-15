import { useEffect, useId, useMemo, useState } from 'react';
import { useApp } from '../store.jsx';
import { Sheet, naira } from './bits.jsx';
import { computeLot, deepestPrice } from '../engine/lot.js';

// What the bill will be if this order is saved, not what it is now: the same lot
// with this household's bags changed, priced by the engine.
function projectedBill(lot, memberId, bags) {
  const next = computeLot({
    ...lot,
    members: lot.members.map((m) => (m.id === memberId ? { ...m, qty: bags, status: 'active' } : m)),
  });
  return { bill: bags * next.unitPrice, saving: bags * (next.retailUnitPrice - next.unitPrice), unitPrice: next.unitPrice };
}

function capProblem(raw, floor) {
  const trimmed = String(raw).trim();
  const value = Number(trimmed);
  if (trimmed === '' || !Number.isFinite(value) || value <= 0) {
    return { error: 'Enter a price cap in naira.', value: null };
  }
  if (value < floor) {
    return {
      error: `That cap is below the lowest price this lot can reach. Raise it to ${naira(floor)} or more.`,
      value,
    };
  }
  return { error: null, value };
}

function CapField({ raw, setRaw, floor, name }) {
  const { error } = capProblem(raw, floor);
  return (
    <label className="field">
      <span className="field-label">Price cap per bag</span>
      <div className={`cap-input ${error ? 'has-error' : ''}`}>
        <span aria-hidden="true">₦</span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={raw}
          aria-invalid={Boolean(error)}
          aria-describedby="cap-help"
          onChange={(e) => setRaw(e.target.value.replace(/[^\d]/g, ''))}
        />
      </div>
      <span className="field-hint" id="cap-help">
        {name} will not be part of a locked lot priced above this. The lowest price this lot can reach is{' '}
        {naira(floor)} a bag.
      </span>
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

export function AddOrderSheet({ open, onClose, presetMemberId }) {
  const { lot, derived: d, act } = useApp();
  const roster = useMemo(() => lot.members, [lot.members]);
  const floor = useMemo(() => deepestPrice(lot.tiers), [lot.tiers]);
  const householdLabelId = useId();
  const [memberId, setMemberId] = useState(presetMemberId || 'amaka');
  const [bags, setBags] = useState(1);
  const [capRaw, setCapRaw] = useState('');

  useEffect(() => {
    if (!open) return;
    const member = roster.find((m) => m.id === (presetMemberId || memberId)) || roster[0];
    setMemberId(member.id);
    setBags(member.qty > 0 ? member.qty : 1);
    setCapRaw(String(member.capPerUnit));
  }, [open, presetMemberId, roster]);

  const member = roster.find((m) => m.id === memberId) || roster[0];
  const { error: capError, value: cap } = capProblem(capRaw, floor);
  const preview = projectedBill(lot, member.id, bags);
  const bill = preview.bill;
  const savings = preview.saving;

  function submit() {
    if (capError) return;
    act({ type: 'order', memberId, qty: bags, capPerUnit: cap });
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} kicker="New order" title={`Add to the ${lot.name.toLowerCase()} lot`}>
      <p className="sheet-lead">
        Orders are real: every bag moves the price for everyone, and a household's cap is the line BulkPadi will not
        cross when it locks the lot.
      </p>

      <div className="field">
        <span className="field-label" id={householdLabelId}>
          Household
        </span>
        <div className="chips" role="group" aria-labelledby={householdLabelId}>
          {roster.map((m) => (
            <button
              key={m.id}
              className={`chip ${m.id === memberId ? 'on' : ''}`}
              aria-pressed={m.id === memberId}
              onClick={() => {
                setMemberId(m.id);
                setBags(m.qty > 0 ? m.qty : 1);
                setCapRaw(String(m.capPerUnit));
              }}
            >
              {m.name}
              {m.qty > 0 && <em>{m.qty}</em>}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Bags</span>
        <div className="stepper">
          <button onClick={() => setBags((b) => Math.max(1, b - 1))} aria-label="One bag fewer">
            −
          </button>
          <span className="stepper-value" aria-live="off">
            {bags}
          </span>
          <button
            onClick={() => setBags((b) => Math.min(4, b + 1))}
            aria-label="One bag more"
            disabled={bags >= 4}
            aria-disabled={bags >= 4}
          >
            +
          </button>
        </div>
        {bags >= 4 && <span className="field-hint">Four bags is the most one household can order in this demo.</span>}
      </div>

      <CapField raw={capRaw} setRaw={setCapRaw} floor={floor} name={member.name} />

      <div className={`preview ${capError ? 'is-placeholder' : ''}`}>
        <div>
          <span>{capError ? 'Bill (needs a valid cap)' : 'Bill after saving'}</span>
          <b>{capError ? '—' : naira(bill)}</b>
        </div>
        <div>
          <span>{capError ? 'Saving (needs a valid cap)' : 'Saved vs retail'}</span>
          <b className="good">{capError ? '—' : naira(savings)}</b>
        </div>
      </div>

      <button className="btn btn-primary btn-block" onClick={submit} disabled={Boolean(capError)}>
        Add {bags} {bags === 1 ? 'bag' : 'bags'} for {member.name}
      </button>
    </Sheet>
  );
}

export function MemberSheet({ memberId, onClose, onPay }) {
  const { lot, derived: d, act } = useApp();
  const floor = useMemo(() => deepestPrice(lot.tiers), [lot.tiers]);
  const member = lot.members.find((m) => m.id === memberId);
  const live = d.households.find((h) => h.id === memberId);
  const bill = lot.bills.find((b) => b.memberId === memberId);
  const [bags, setBags] = useState(member?.qty || 1);
  const [capRaw, setCapRaw] = useState(String(member?.capPerUnit ?? ''));
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    setBags(member?.qty || 1);
    setCapRaw(String(member?.capPerUnit ?? ''));
    setConfirmCancel(false);
  }, [memberId, member?.qty, member?.capPerUnit]);

  if (!member) return null;
  const locked = Boolean(lot.lock);
  const { error: capError, value: cap } = capProblem(capRaw, floor);
  const memberPreview = projectedBill(lot, member.id, bags);
  const candidateLot = computeLot({
    ...lot,
    members: lot.members.map((m) =>
      m.id === member.id ? { ...m, qty: bags, capPerUnit: capError ? m.capPerUnit : cap, status: 'active' } : m,
    ),
  });
  const willLock = !lot.lock && candidateLot.canLock && lot.autoLock !== false;
  const readyToLock = !lot.lock && candidateLot.canLock && lot.autoLock === false;

  return (
    <Sheet open onClose={onClose} kicker="Household" title={member.name}>
      {locked && bill ? (
        <div className="member-locked">
          <div className="preview">
            <div>
              <span>Bags</span>
              <b>{bill.qty}</b>
            </div>
            <div>
              <span>Bill</span>
              <b>{naira(bill.amount)}</b>
            </div>
            <div>
              <span>Saved</span>
              <b className="good">{naira(bill.savings)}</b>
            </div>
          </div>
          <p className="muted">
            {bill.status === 'paid'
              ? `Paid by ${bill.method === 'card' ? 'card' : 'bank transfer'} · ${bill.reference}`
              : 'Still unpaid. The reminder is visible to the whole group.'}
          </p>
          {bill.status === 'unpaid' && (
            <button className="btn btn-primary btn-block" onClick={() => onPay(member.id)}>
              Open demo checkout
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="field">
            <span className="field-label">Bags</span>
            <div className="stepper">
              <button onClick={() => setBags((b) => Math.max(1, b - 1))} aria-label="One bag fewer">
                −
              </button>
              <span className="stepper-value">{bags}</span>
              <button
                onClick={() => setBags((b) => Math.min(4, b + 1))}
                aria-label="One bag more"
                disabled={bags >= 4}
                aria-disabled={bags >= 4}
              >
                +
              </button>
            </div>
            {bags >= 4 && (
              <span className="field-hint">Four bags is the most one household can order in this demo.</span>
            )}
          </div>

          <CapField raw={capRaw} setRaw={setCapRaw} floor={floor} name={member.name} />

          <div className={`preview ${capError ? 'is-placeholder' : ''}`}>
            <div>
              <span>{capError ? 'Bill (needs a valid cap)' : 'Bill after saving'}</span>
              <b>{capError ? '—' : naira(memberPreview.bill)}</b>
            </div>
            <div>
              <span>{capError ? 'Saving (needs a valid cap)' : 'Saved vs retail'}</span>
              <b className="good">{capError ? '—' : naira(memberPreview.saving)}</b>
            </div>
          </div>

          {willLock && (
            <div className="lock-preview">
              <b>Saving this locks the lot.</b> Every cap fits at {naira(candidateLot.unitPrice)} a bag, so the gate
              opens, the bills are split and the checkout is ready.
            </div>
          )}
          {readyToLock && (
            <div className="lock-preview">
              <b>The lot can lock.</b> Every cap fits at {naira(candidateLot.unitPrice)} a bag. Auto-lock is off, so use
              the lock button on the board.
            </div>
          )}

          <button
            className="btn btn-primary btn-block"
            disabled={Boolean(capError)}
            onClick={() => {
              if (capError) return;
              act({ type: 'order', memberId: member.id, qty: bags, capPerUnit: cap });
              onClose();
            }}
          >
            {willLock ? `Save and lock at ${naira(candidateLot.unitPrice)}` : `Save ${bags} ${bags === 1 ? 'bag' : 'bags'}`}
          </button>

          {member.qty > 0 && (
            <div className="danger-zone">
              {!confirmCancel ? (
                <button className="btn btn-ghost btn-sm btn-block" onClick={() => setConfirmCancel(true)}>
                  Cancel this household's order
                </button>
              ) : (
                <div className="confirm-card">
                  <p>
                    <b>
                      Cancel {member.name}'s {member.qty} {member.qty === 1 ? 'bag' : 'bags'}?
                    </b>{' '}
                    The lot gets smaller and the price per bag can go back up. Cancelling is free until the lot locks.
                  </p>
                  <div className="confirm-actions">
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => {
                        act({ type: 'cancel', memberId: member.id });
                        onClose();
                      }}
                    >
                      Yes, cancel
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setConfirmCancel(false)}>
                      No, keep it
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}

export function CheckoutSheet({ memberId, onClose }) {
  const { lot, derived: d, act } = useApp();
  const bill = lot.bills.find((b) => b.memberId === memberId);
  const [method, setMethod] = useState('transfer');
  const [phase, setPhase] = useState('form');

  useEffect(() => {
    if (phase !== 'processing') return undefined;
    const t = setTimeout(() => {
      act({ type: 'pay', memberId, method });
      setPhase('done');
    }, 1200);
    return () => clearTimeout(t);
  }, [phase, memberId, method, act]);

  if (!bill) return null;
  const current = lot.bills.find((b) => b.memberId === memberId) || bill;

  return (
    <Sheet open onClose={onClose} kicker="Demo checkout" title={phase === 'done' ? 'Payment recorded' : 'Pay your share'}>
      {phase === 'done' ? (
        <div className="paid-screen">
          <div className="paid-tick" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="34" height="34">
              <path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h3>{naira(current.amount)} marked as paid</h3>
          <p className="muted">
            {current.name} · {current.qty} {current.qty === 1 ? 'bag' : 'bags'} of {lot.name.toLowerCase()} · reference{' '}
            <b>{current.reference}</b>
          </p>
          <p className="demo-note">
            Demo only. No card was charged and no bank moved money. The lot board, the bill list and the group feed all
            show this payment because the status is real inside the app.
          </p>
          <div className="summary-foot">
            <span>
              <b>{d.paidCount}</b> of {lot.bills.length} paid
            </span>
            <span>
              <b>{naira(d.unpaidTotal)}</b> left
            </span>
          </div>
          <button className="btn btn-primary btn-block" onClick={onClose}>
            Done
          </button>
        </div>
      ) : (
        <>
          <div className="checkout-head">
            <span className="avatar" style={{ '--hue': current.hue }} aria-hidden="true">
              {current.initials}
            </span>
            <div>
              <p className="checkout-name">{current.name}</p>
              <p className="checkout-line">
                {current.qty} {current.qty === 1 ? 'bag' : 'bags'} × {naira(current.unitPrice)}
              </p>
            </div>
            <span className="checkout-amount">{naira(current.amount)}</span>
          </div>

          <div className="method-grid">
            <button className={`method ${method === 'transfer' ? 'on' : ''}`} onClick={() => setMethod('transfer')} aria-pressed={method === 'transfer'}>
              <b>Bank transfer</b>
              <small>Send to the supplier's account</small>
            </button>
            <button className={`method ${method === 'card' ? 'on' : ''}`} onClick={() => setMethod('card')} aria-pressed={method === 'card'}>
              <b>Card</b>
              <small>Pay from a debit card</small>
            </button>
          </div>

          {method === 'transfer' ? (
            <div className="transfer-box">
              <span className="eyebrow">Demo account</span>
              <p className="transfer-account">0000 0000 00</p>
              <p className="muted small">Placeholder details. Nothing is connected to a bank in this build.</p>
            </div>
          ) : (
            <div className="transfer-box">
              <span className="eyebrow">Card</span>
              <p className="transfer-account">···· ···· ···· 0000</p>
              <p className="muted small">Placeholder card. No card number is collected or stored.</p>
            </div>
          )}

          <button
            className="btn btn-primary btn-block btn-lg"
            onClick={() => setPhase('processing')}
            disabled={phase === 'processing'}
          >
            {phase === 'processing' ? 'Recording demo payment…' : `Pay ${naira(current.amount)}`}
          </button>
          <p className="demo-note">
            Demo checkout. Pressing pay records the payment status in this app; it does not charge anything. BulkPadi
            does not hold household money in this version.
          </p>
        </>
      )}
    </Sheet>
  );
}
