import { useEffect, useRef } from 'react';
import { useApp } from '../store.jsx';
import { clockTime, naira } from './bits.jsx';

export default function GroupFeed() {
  const { lot, derived: d, setTab } = useApp();
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [lot.group.length]);

  return (
    <div className="group-wrap">
      <div className="sim-banner" role="note">
        <span className="sim-tag">Simulation</span>
        <p>
          This group view is a demo surface inside BulkPadi. It is not WhatsApp and it is not a chat bot. The orders,
          price steps, cancels, lock and bills behind these messages are real state in this app.
        </p>
      </div>

      <section className="card group-card" data-surface="light">
        <div className="group-head">
          <div>
            <h1 className="eyebrow">Group feed</h1>
            <h3>{lot.groupName}</h3>
          </div>
          <span className="group-count">
            {lot.members.length} in the group
            {d.cancelled.length > 0 ? ` · ${d.cancelled.length} pulled out` : ''}
          </span>
        </div>

        <ol className="chat">
          {lot.group.length === 0 && (
            <li className="chat-empty">
              <p>No messages yet.</p>
              <button className="link-btn" onClick={() => setTab('board')}>
                Add an order on the lot board
              </button>
            </li>
          )}
          {lot.group.map((msg) => {
            const agent = msg.from === 'BulkPadi';
            return (
              <li key={msg.id} className={`chat-row ${agent ? 'agent' : 'member'} tone-${msg.tone}`}>
                <div className="bubble" data-surface={agent ? 'dark' : 'light'}>
                  <span className="bubble-from">{msg.from}</span>
                  <p>{msg.text}</p>
                  <span className="bubble-time">{clockTime(msg.at)}</span>
                </div>
              </li>
            );
          })}
          <li ref={endRef} />
        </ol>

        <div className="chat-input" aria-hidden="true">
          <span>Message the group…</span>
          <span className="chat-input-note">sending is off in the demo</span>
        </div>
      </section>

      {d.locked && (
        <section className="card group-summary" data-surface="dark">
          <h2 className="eyebrow">What the agent did</h2>
          <p>
            Filled the lot to <b>{lot.lock.qty} bags</b>, held the price at <b>{naira(lot.lock.unitPrice)}</b> a bag,
            refused to lock while {d.capBreaches.length > 0 ? 'a cap was broken' : 'the target was short'}, then split{' '}
            <b>{naira(lot.lock.total)}</b> across {lot.bills.length} households and started chasing payments.
          </p>
        </section>
      )}
    </div>
  );
}
