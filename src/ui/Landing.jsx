import { useApp } from '../store.jsx';
import { Logo, naira, pct } from './bits.jsx';

const SOURCES = [
  {
    label: 'Rice, beans and garri 50 kg prices, Nigerian markets, Nov–Dec 2026',
    href: 'https://www.legit.ng/business-economy/industry/1745209-rice-prices-surge-christmas-nigerian-dealers-raise-rates-50kg-bag-hits-n110000/',
  },
  {
    label: 'Median 50 kg rice price across 13 markets',
    href: 'https://arketdata.com/prices/nigerian-rice',
  },
  {
    label: 'Market checks on staples in Abuja and Lugbe, November 2026',
    href: 'https://thecabal.ng/food-prices-defy-inflation-relief-as-yuletide-2027-elections-approach/',
  },
];

export default function Landing({ onEnter }) {
  const { state, derived: d, lot } = useApp();
  const retail = lot.retailUnitPrice;
  const best = lot.tiers[lot.tiers.length - 1].price;

  return (
    <main className="landing">
      <header className="landing-nav">
        <Logo size={34} withWord />
        <button className="btn btn-gold btn-sm" onClick={onEnter}>
          Open the demo
        </button>
      </header>

      <section className="hero">
        <div className="hero-copy">
        <p className="hero-kicker">
          <span className="hero-dot" aria-hidden="true" /> Group buying agent · demo build
        </p>
        <h1>
          One bag costs too much.
          <br />
          <span className="hl">Ten bags don't.</span>
        </h1>
        <p className="hero-sub">
          BulkPadi is a group-buying agent for one street of households. Neighbours order what they need, the agent
          fills a wholesale lot, and it locks the lot only when the target is full and every household's price cap is
          met. Then it splits the bills and chases the payments.
        </p>
        <div className="hero-actions">
          <button className="btn btn-primary btn-lg" onClick={onEnter}>
            Open the live lot board
          </button>
          <a className="btn btn-ghost btn-lg" href="#how">
            How the lock gate works
          </a>
        </div>
        </div>

        <div className="hero-board" aria-label="Sample price movement">
          <div className="hero-board-top">
            <span className="eyebrow">Rice · 50 kg bag</span>
            <span className="pill pill-open">
              <span className="pill-dot" /> live board
            </span>
          </div>
          <div className="hero-numbers">
            <div>
              <span className="hero-num-label">Alone at retail</span>
              <span className="hero-num was">{naira(retail)}</span>
            </div>
            <span className="hero-arrow" aria-hidden="true">
              →
            </span>
            <div>
              <span className="hero-num-label">Ten households together</span>
              <span className="hero-num now">{naira(best)}</span>
            </div>
          </div>
          <div className="hero-steps" aria-hidden="true">
            {lot.tiers.map((tier, i) => (
              <span key={tier.qty} className="hero-step" style={{ '--i': i }}>
                <b>{tier.qty}</b>
                <small>{naira(tier.price)}</small>
              </span>
            ))}
          </div>
          <p className="hero-board-foot">
            {pct(1 - best / retail)} off retail per bag · {naira((retail - best) * 10)} kept by a ten-bag lot
          </p>
        </div>
      </section>

      <section className="problem">
        <p className="eyebrow">The problem</p>
        <h2>A small family pays the most expensive price in the market.</h2>
        <div className="problem-grid">
          <article>
            <span className="problem-num">1 bag</span>
            <p>
              A household buys what it can carry: one 50 kg bag at the retail counter, where every naira of transport
              and margin lands on that single bag.
            </p>
          </article>
          <article>
            <span className="problem-num">1 lot</span>
            <p>
              Wholesale prices only move at lot size. A pallet, a lorry, ten bags. The discount exists, but one family
              cannot reach it and cannot store it.
            </p>
          </article>
          <article>
            <span className="problem-num">the group</span>
            <p>
              The obvious fix, buying together, dies in the group chat: someone has to collect orders, argue with a
              supplier, split the bill and chase the ones who have not paid.
            </p>
          </article>
        </div>
      </section>

      <section className="how" id="how">
        <p className="eyebrow">How it works</p>
        <h2>The agent does the part people give up on.</h2>
        <ol className="how-list">
          <li>
            <span className="how-num">01</span>
            <div>
              <h3>Neighbours order</h3>
              <p>Each household adds bags to the open lot and sets the highest price per bag it will accept.</p>
            </div>
          </li>
          <li>
            <span className="how-num">02</span>
            <div>
              <h3>The board moves</h3>
              <p>Every order raises the quantity and drops the price per bag. Savings per household update in front of you.</p>
            </div>
          </li>
          <li>
            <span className="how-num">03</span>
            <div>
              <h3>The lock gate decides</h3>
              <p>
                The lot locks only when the target is full <em>and</em> every cap is respected. If a cap is broken, the
                agent keeps collecting instead of quietly locking.
              </p>
            </div>
          </li>
          <li>
            <span className="how-num">04</span>
            <div>
              <h3>Bills split, payments tracked</h3>
              <p>Each household gets its share, pays through the checkout, and the group can see who has settled.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="honest">
        <div className="honest-col real">
          <p className="eyebrow">What is real in this build</p>
          <ul>
            <li>Lot engine: orders, tiered price per bag, cancellations, lock gate, split bills, payment status.</li>
            <li>A working checkout that records payment state in the app.</li>
            <li>Price caps per household that can block a lock even when the target is full.</li>
            <li>An agent log and a group feed driven by the same events.</li>
          </ul>
        </div>
        <div className="honest-col sim">
          <p className="eyebrow">What is simulated, and labelled</p>
          <ul>
            <li>The group view is a simulation inside the app, not WhatsApp and not a chat bot.</li>
            <li>Wholesale steps are illustrative, not a supplier quote. Retail benchmarks come from public Nigerian market reporting.</li>
            <li>The checkout is a demo: no card is charged, no bank settles, and BulkPadi holds no money.</li>
            <li>Households are fictional demo data.</li>
          </ul>
        </div>
      </section>

      <section className="closing">
        <h2>Neighbours buy together. BulkPadi does the running.</h2>
        <p>
          Open the board, add an order, watch the price fall, then try to lock a lot while one household's cap is
          still broken.
        </p>
        <button className="btn btn-gold btn-lg" onClick={onEnter}>
          Try the demo lot
        </button>
        <p className="closing-fine">
          {state.lots.rice.lock ? 'This demo lot is currently locked.' : 'The demo lot starts empty and takes about a minute to fill.'}
        </p>
      </section>

      <footer className="landing-foot">
        <div>
          <Logo size={26} withWord />
          <p className="foot-note">
            BulkPadi · demo build for a hackathon. Prices illustrative, group simulated, checkout not connected to a
            bank.
          </p>
        </div>
        <div className="foot-sources">
          <p className="eyebrow">Retail price sources</p>
          <ul>
            {SOURCES.map((s) => (
              <li key={s.href}>
                <a href={s.href} target="_blank" rel="noreferrer noopener">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </footer>
    </main>
  );
}
