import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../store.jsx';
import { Sheet, naira } from './bits.jsx';

export function AddOrderSheet({ open, onClose, presetMemberId }) {
  const { lot, derived: d, act } = useApp();
  const roster = useMemo(() => lot.members, [lot.members]);
  const [memberId, setMemberId] = useState(presetMemberId || 'amaka');
  const [bags, setBags] = useState(1);
  const [cap, setCap] = useState(roster[0]?.capPerUnit || 0);

  useEffect(() => {
    if (!open) return;
    const member = roster.find((m) => m.id === (presetMemberId || memberId)) || roster[0];
    setMemberId(member.id);
    setBags(member.qty > 0 ? member.qty : 1);
    setCap(member.capPerUnit);
  }, [open, presetMemberId, roster]);

  const member = roster.find((m) => m.id === memberId) || roster[0];
  const bill = bags * d.unitPrice;
  const savings = bags * (d.retailUnitPrice - d.unitPrice);
  const capTooLow = cap > 0 && cap < d.unitPrice;

  function submit() {
    act({ type: 'order', memberId, qty: bags, capPerUnit: cap });
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} kicker="New order" title={`Add to the ${lot.name.toLowerCase()} lot`}>
      <p className="sheet-lead">
        Orders are real: every bag moves the price for everyone, and a household's cap is the line BulkPadi will not
        cross when it locks the lot.
      </p>

      <label className="field">
        <span className="field-label">Household</span>
        <div className="chips">
          {roster.map((m) => (
            <button
              key={m.id}
              className={`chip ${m.id === memberId ? 'on' : ''}`}
              onClick={() => {
                setMemberId(m.id);
                setBags(m.qty > 0 ? m.qty : 1);
                setCap(m.capPerUnit);
              }}
            >
              {m.name}
              {m.qty > 0 && <em>{m.qty}</em>}
            </button>
          ))}
        </div>
      </label>

      <div className="field">
        <span className="field-label">Bags</span>
        <div className="stepper">
          <button onClick={() => setBags((b) => Math.max(1, b - 1))} aria-label="One bag fewer">
            −
          </button>
          <span className="stepper-value">{bags}</span>
          <button onClick={() => setBags((b) => Math.min(4, b + 1))} aria-label="One bag more">
            +
          </button>
        </div>
      </div>

      <label className="field">
        <span className="field-label">Price cap per bag</span>
        <div className="cap-input">
          <span>₦</span>
          <input
            type="number"
            inputMode="numeric"
            step="500"
            min="1000"
            value={cap}
            onChange={(e) => setCap(Math.max(0, Number(e.target.value) || 0))}
          />
        </div>
        <span className="field-hint">
          {member.name} will not be part of a locked lot priced above {naira(cap)} a bag.
        </span>
      </label>

      <div className="preview">
        <div>
          <span>Bill at today's price</span>
          <b>{naira(bill)}</b>
        </div>
        <div>
          <span>Saved vs retail</span>
          <b className="good">{naira(savings)}</b>
        </div>
      </div>

      {capTooLow && (
        <p className="warn">
          That cap sits under the current {naira(d.unitPrice)} a bag. The order still counts toward the lot, but the lot
          cannot lock until the price steps down to {naira(cap)} or below.
        </p>
      )}

      <button className="btn btn-primary btn-block" onClick={submit}>
        Add {bags} {bags === 1 ? 'bag' : 'bags'} for {member.name}
      </button>
    </Sheet>
  );
}

export function MemberSheet({ memberId, onClose, onPay }) {
  const { lot, derived: d, act } = useApp();
  const member = lot.members.find((m) => m.id === memberId);
  const live = d.households.find((h) => h.id === memberId);
  const bill = lot.bills.find((b) => b.memberId === memberId);
  const [bags, setBags] = useState(member?.qty || 1);
  const [cap, setCap] = useState(member?.capPerUnit || 0);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    setBags(member?.qty || 1);
    setCap(member?.capPerUnit || 0);
    setConfirmCancel(false);
  }, [memberId, member?.qty, member?.capPerUnit]);

  if (!member) return null;
  const locked = Boolean(lot.lock);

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
              <button onClick={() => setBags((b) => Math.min(4, b + 1))} aria-label="One bag more">
                +
              </button>
            </div>
          </div>
          <label className="field">
            <span className="field-label">Price cap per bag</span>
            <div className="cap-input">
              <span>₦</span>
              <input
                type="number"
                inputMode="numeric"
                step="500"
                value={cap}
                onChange={(e) => setCap(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </label>
          <div className="preview">
            <div>
              <span>Bill now</span>
              <b>{live ? naira(live.bill) : naira(bags * d.unitPrice)}</b>
            </div>
            <div>
              <span>Saved</span>
              <b className="good">{live ? naira(live.savings) : naira(bags * (d.retailUnitPrice - d.unitPrice))}</b>
            </div>
          </div>
          <button
            className="btn btn-primary btn-block"
            onClick={() => {
              act({ type: 'order', memberId: member.id, qty: bags, capPerUnit: cap });
              onClose();
            }}
          >
            Save {bags} {bags === 1 ? 'bag' : 'bags'}
          </button>

          {member.qty > 0 && (
            <div className="danger-zone">
              {!confirmCancel ? (
                <button className="link-btn danger" onClick={() => setConfirmCancel(true)}>
                  Cancel this household's order
                </button>
              ) : (
                <div className="confirm-card">
                  <p>
                    <b>Cancel {member.name}'s {member.qty} {member.qty === 1 ? 'bag' : 'bags'}?</b> The lot gets smaller
                    and the price per bag can go back up. Cancelling is free until the lot locks.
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
            <button className={`method ${method === 'transfer' ? 'on' : ''}`} onClick={() => setMethod('transfer')}>
              <b>Bank transfer</b>
              <small>Send to the supplier's account</small>
            </button>
            <button className={`method ${method === 'card' ? 'on' : ''}`} onClick={() => setMethod('card')}>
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
