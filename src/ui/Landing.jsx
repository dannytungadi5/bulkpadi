import { useEffect } from 'react';
import { useApp } from '../store.jsx';
import { Logo, naira, pct } from './bits.jsx';

// The hero card is a live sample of the lot the demo is on, so every number and
// every name in it comes from that lot: switching to beans or garri on the board
// and coming back here shows beans or garri, not rice.
function capStory(lot) {
  const tightest = [...lot.members].sort((a, b) => a.capPerUnit - b.capPerUnit)[0];
  const atTarget = lot.tiers.filter((t) => t.qty >= lot.targetQty).sort((a, b) => a.qty - b.qty)[0] || lot.tiers[lot.tiers.length - 1];
  if (atTarget && atTarget.price > tightest.capPerUnit) {
    return (
      <>
        {tightest.name}'s cap is <b>{naira(tightest.capPerUnit)}</b> a bag. At {atTarget.qty} bags the lot reached{' '}
        {naira(atTarget.price)}, so the gate held it open. Nobody paid a naira over their cap.
      </>
    );
  }
  return (
    <>
      Every household's cap sits above <b>{naira(atTarget.price)}</b> a bag, so the gate opens as soon as the lot is
      full. If one cap dropped under the price, the gate would hold instead.
    </>
  );
}

export default function Landing({ onEnter }) {
  const { state, lot } = useApp();
  const retail = lot.retailUnitPrice;
  const bestTier = lot.tiers[lot.tiers.length - 1];
  const best = bestTier.price;
  // The row is built around the lot's target: if the target is not one of the tiers,
  // a target step is inserted at that quantity so the marker can never go missing.
  const steps = (() => {
    const list = lot.tiers.map((t) => ({ ...t, isTarget: t.qty === lot.targetQty }));
    if (list.some((t) => t.isTarget)) return list;
    const priceAtTarget = [...lot.tiers].filter((t) => t.qty <= lot.targetQty).pop()?.price ?? lot.tiers[0].price;
    const step = { qty: lot.targetQty, price: priceAtTarget, isTarget: true, derived: true };
    const at = list.findIndex((t) => t.qty > lot.targetQty);
    if (at === -1) list.push(step);
    else list.splice(at, 0, step);
    return list;
  })();
  // the headline is the target, not the deepest step: the deepest step is a price the
  // lot only reaches if it keeps growing past the target
  const targetPrice = [...lot.tiers].filter((t) => t.qty <= lot.targetQty).pop()?.price ?? lot.tiers[0].price;

  // #/sources arrives as a route, so scroll to the section it names.
  useEffect(() => {
    if (window.location.hash !== '#/sources') return;
    const el = document.getElementById('sources');
    if (!el) return;
    // align the section with the top of the window instead of letting the browser
    // park it wherever the section's own padding lands
    const top = window.scrollY + el.getBoundingClientRect().top;
    window.scrollTo({ top: Math.max(0, top) });
  }, []);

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
            <span className="hero-dot" aria-hidden="true" /> Price pact agent · demo build
          </p>
          <h1>
            Set your cap.
            <br />
            <span className="hl">The lot can't lock above it.</span>
          </h1>
          <p className="hero-sub">
            BulkPadi is a buying agent for one street of households. Every household names the most it will pay per bag.
            The agent fills the lot, and it refuses to lock while a single household would go over its cap. When every
            cap fits, it splits the bills and tracks who has paid.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary btn-lg" onClick={onEnter}>
              Open the live lot board
            </button>
            <a className="btn btn-ghost btn-lg" href="#how">
              How the price pact works
            </a>
          </div>
        </div>

        <div
          className="hero-board"
          data-surface="light"
          aria-label={`Sample price movement and a price cap for the ${lot.name} lot`}
        >
          <div className="hero-board-top">
            <span className="eyebrow">
              {lot.name} · {lot.detail}
            </span>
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
              <span className="hero-num-label">{lot.targetQty} bags together · the lot target</span>
              <span className="hero-num now">{naira(targetPrice)}</span>
            </div>
          </div>
          <span className="hero-steps-label" id="hero-steps-label">
            Price per bag as the lot fills
          </span>
          <div className="hero-steps" role="group" aria-labelledby="hero-steps-label">
            {steps.map((tier, i) => (
              <span key={`${tier.qty}-${i}`} className={`hero-step ${tier.isTarget ? 'is-target' : ''}`} style={{ '--i': i }}>
                <b>{tier.qty}</b>
                <small>{naira(tier.price)}</small>
                {tier.isTarget && <em className="hero-step-tag">target</em>}
              </span>
            ))}
          </div>
          <div className="hero-pact">
            <span className="hero-pact-tag">Cap</span>
            <span className="hero-pact-body">{capStory(lot)}</span>
          </div>
          <p className="hero-board-foot">
            {/* the foot uses the same basis as the headline: the target tier, not the deepest one */}
            {pct(1 - targetPrice / retail)} off the {naira(retail)} retail benchmark ·{' '}
            {naira((retail - targetPrice) * lot.targetQty)} kept by{' '}
            {/^(8|11|18)/.test(String(lot.targetQty)) ? 'an' : 'a'} {lot.targetQty}-bag lot. Against the{' '}
            {naira(lot.retailMedian)} source median the same lot is about {pct(1 - targetPrice / lot.retailMedian)} cheaper.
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
            <span className="problem-num">no promise</span>
            <p>
              Even when neighbours agree to buy together, nothing holds the line. The household that said "not above
              {' '}{naira(54000)}" ends up paying whatever the lot lands on, because whoever runs the order needs it to
              close.
            </p>
          </article>
        </div>
      </section>

      <section className="how" id="how">
        <p className="eyebrow">How it works</p>
        <h2>The agent enforces the pact, not the group chat.</h2>
        <ol className="how-list">
          <li>
            <span className="how-num">01</span>
            <div>
              <h3>Every household names a cap</h3>
              <p>The highest price per bag that household will accept. That number is the promise the agent holds.</p>
            </div>
          </li>
          <li>
            <span className="how-num">02</span>
            <div>
              <h3>Orders fill the lot</h3>
              <p>Every order raises the quantity and steps the price per bag down. Savings per household update in front of you.</p>
            </div>
          </li>
          <li>
            <span className="how-num">03</span>
            <div>
              <h3>The gate refuses</h3>
              <p>
                If one cap would be broken, the lot stays open. The board names whose cap is blocking and by how much,
                instead of locking quietly and hoping nobody notices.
              </p>
            </div>
          </li>
          <li>
            <span className="how-num">04</span>
            <div>
              <h3>Lock, split, chase</h3>
              <p>Only when the target is full and every cap fits: bills split by bags, payment status visible to the group, reminders to whoever is open.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="honest">
        <div className="honest-col real">
          <p className="eyebrow">What is real in this build</p>
          <ul>
            <li>The lock gate: a full lot still refuses to lock while one household's cap is broken.</li>
            <li>Lot engine: orders, tiered price per bag, cancellations before lock, split bills, payment status.</li>
            <li>A working checkout that records payment state in the app.</li>
            <li>An agent log and a group feed driven by the same events.</li>
            <li>
              Savings are always measured against the {naira(retail)} retail benchmark, and the page says so. Against
              the {naira(lot.retailMedian)} median of the same public price data the lot is about{' '}
              {pct(1 - targetPrice / lot.retailMedian)} cheaper, and that number is shown too.
            </li>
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
        <h2>Set your cap. BulkPadi holds the line.</h2>
        <p>
          Open the board, add an order, put a cap under the current price, and watch the gate refuse to lock the lot.
        </p>
        <button className="btn btn-gold btn-lg" onClick={onEnter}>
          Try the demo lot
        </button>
        <p className="closing-fine">
          {lot.lock
            ? `This ${lot.name.toLowerCase()} lot is currently locked.`
            : `The ${lot.name.toLowerCase()} lot starts empty and takes about a minute to fill.`}
        </p>
      </section>

      <section className="sources" id="sources">
        <p className="eyebrow">Sources and how the saving is counted</p>
        <h2>Where these numbers come from</h2>
        <p>
          The retail benchmark for the {lot.name.toLowerCase()} lot is {naira(retail)} for a {lot.detail}, from{' '}
          {lot.retailSource}. The median used for the same bag is {naira(lot.retailMedian)}: {lot.retailMedianNote}.
          {lot.retailRange
            ? ` Individual markets ranged from ${naira(lot.retailRange.min)} to ${naira(lot.retailRange.max)}.`
            : ''}
        </p>
        <p>
          Savings are measured against the {naira(retail)} benchmark: the deepest price step of this lot is{' '}
          {pct(1 - best / retail)} below it. Against the {naira(lot.retailMedian)} median the same lot is about{' '}
          {pct(1 - best / lot.retailMedian)} cheaper. Both numbers are on the board. Neither is inflated to look
          better, and the choice of benchmark is stated rather than hidden.
        </p>
        <p>
          Wholesale steps are illustrative discounts applied to those benchmarks, not a supplier quote. Each lot uses
          the same method with its own benchmark and its own sources.
        </p>
        <ul className="source-list">
          {lot.sources.map((s) => (
            <li key={s.href}>
              <a href={s.href} target="_blank" rel="noreferrer noopener">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <footer className="landing-foot">
        <Logo size={26} withWord />
        <p className="foot-note">
          BulkPadi · demo build for a hackathon. Prices illustrative, group simulated, checkout not connected to a
          bank.
        </p>
      </footer>
    </main>
  );
}
