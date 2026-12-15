import { useApp } from '../store.jsx';
import { clockTime, naira } from './bits.jsx';

export default function Bills({ onPay }) {
  const { lot, derived: d, act, setTab } = useApp();

  if (!d.locked) {
    return (
      <section className="card empty-card" data-surface="light">
        <h1 className="eyebrow">Bills</h1>
        <h2>Nothing to pay yet</h2>
        <p className="muted">
          Bills only exist after the lot locks. That is the promise: no household is asked for money while the lot is
          still short or a price cap is still broken.
        </p>
        <button className="btn btn-primary" onClick={() => setTab('board')}>
          Back to the lot board
        </button>
      </section>
    );
  }

  const collectedPct = d.groupTotal > 0 ? Math.min(1, d.paidTotal / d.groupTotal) : 0;

  return (
    <div className="bills-wrap">
      <section className="card bills-summary" data-surface="dark">
        <h1 className="eyebrow">Bills · {lot.name} lot</h1>
        <div className="summary-row">
          <div>
            <span className="summary-label">Total to collect</span>
            <span className="summary-value">{naira(lot.lock.total)}</span>
          </div>
          <div className="summary-right">
            <span className="summary-label">Settled</span>
            <span className="summary-value small">
              {d.paidCount}/{lot.bills.length}
            </span>
          </div>
        </div>
        <div className="bar bar-light">
          <span className="bar-fill bar-fill-mint" style={{ transform: `scaleX(${Math.max(0.02, collectedPct)})` }} />
        </div>
        <div className="summary-foot">
          <span>
            <b>{naira(d.paidTotal)}</b> collected
          </span>
          <span>
            <b>{naira(d.unpaidTotal)}</b> outstanding
          </span>
        </div>
      </section>

      <section className="card bills-list" data-surface="light">
        <div className="bills-list-head">
          <h2 className="eyebrow">Who owes what</h2>
          <button className="btn btn-ghost btn-sm" onClick={() => act({ type: 'remind' })} disabled={d.unpaidCount === 0}>
            {d.unpaidCount === 0 ? 'Everyone paid' : `Remind ${d.unpaidCount}`}
          </button>
        </div>
        <ul>
          {lot.bills.map((bill, i) => (
            <li key={bill.memberId} className={`bill-row ${bill.status}`} style={{ animationDelay: `${i * 70}ms` }}>
              <span className="avatar" style={{ '--hue': bill.hue }} aria-hidden="true">
                {bill.initials}
              </span>
              <span className="bill-who">
                <b>{bill.name}</b>
                <small>
                  {bill.qty} {bill.qty === 1 ? 'bag' : 'bags'} × {naira(bill.unitPrice)}
                  {bill.remindedAt && bill.status === 'unpaid' && <em className="reminded"> · reminded {clockTime(bill.remindedAt)}</em>}
                  {bill.status === 'paid' && (
                    <em className="paid-meta">
                      {' '}· {bill.method === 'card' ? 'card' : 'transfer'} · <span className="ref">{bill.reference}</span>
                    </em>
                  )}
                </small>
              </span>
              <span className="bill-right">
                <span className="bill-amount">{naira(bill.amount)}</span>
                {bill.status === 'paid' ? (
                  <span className="bill-chip paid">paid</span>
                ) : (
                  <button className="btn btn-gold btn-xs" onClick={() => onPay(bill.memberId)}>
                    Pay
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        <p className="bills-note">
          Demo checkout: paying here records the status in this app. No card is charged, no bank settles, and BulkPadi
          never holds a household's money.
        </p>
      </section>
    </div>
  );
}
