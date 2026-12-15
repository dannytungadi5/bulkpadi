import { useEffect, useRef, useState } from 'react';

const nf = new Intl.NumberFormat('en-NG');

export function naira(value) {
  const n = Number(value);
  // never print NaN at someone: a missing or broken number shows as a dash
  if (!Number.isFinite(n)) return '—';
  return `₦${nf.format(Math.round(n))}`;
}

export function pct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${Math.round(n * 100)}%`;
}

export function clockTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// MOTION 1. A money figure that walks to its new value instead of jumping.
// It always lands on the exact number: the last frame sets the real value, never an
// interpolated rounding. With prefers-reduced-motion it changes at once.
export function CountUp({ value, format = naira, duration = 300 }) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  const frame = useRef(0);

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = shownRef.current;
    if (reduce || from === value || !Number.isFinite(value)) {
      shownRef.current = value;
      setShown(value);
      return undefined;
    }
    const t0 = performance.now();
    const step = (now) => {
      // the first frame can carry a timestamp from before t0, so clamp the start too
      const t = Math.min(1, Math.max(0, (now - t0) / duration));
      if (t >= 1) {
        shownRef.current = value;
        setShown(value);
        return;
      }
      const eased = 1 - (1 - t) ** 3;
      const next = Math.round(from + (value - from) * eased);
      shownRef.current = next;
      setShown(next);
      frame.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [value, duration]);

  return format(shown);
}

export function Logo({ size = 32, withWord = false }) {
  return (
    <span className="brand" style={{ '--logo': `${size}px` }}>
      {/* the approved mark, no background plate: it takes the ink of whatever it sits in */}
      <svg viewBox="0 0 512 512" className="brand-mark" fill="currentColor" aria-hidden="true">
        <g transform="translate(67.6 76.4) scale(0.736)">
          <rect x="42" y="64" width="428" height="54" />
          <path d="M42 200q0-16 16-16h30.2L108 198l19.8-14H158q16 0 16 16v208q0 16-16 16H58q-16 0-16-16Z" />
          <path d="M190 134q0-16 16-16h30.2L256 132l19.8-14H306q16 0 16 16v274q0 16-16 16H206q-16 0-16-16Z" />
          <path d="M338 200q0-16 16-16h30.2L404 198l19.8-14H454q16 0 16 16v208q0 16-16 16H354q-16 0-16-16Z" />
        </g>
      </svg>
      {withWord && (
        <span className="brand-word">
          Bulk<span>Padi</span>
        </span>
      )}
    </span>
  );
}

export function StatusPill({ d }) {
  if (d.locked) {
    return (
      <span className="pill pill-locked">
        <Dot /> Locked
      </span>
    );
  }
  if (d.targetReached && d.capBreaches.length > 0) {
    return (
      <span className="pill pill-blocked">
        <Dot /> Cap blocks lock
      </span>
    );
  }
  return (
    <span className="pill pill-open">
      <Dot /> Collecting
    </span>
  );
}

function Dot() {
  return <span className="pill-dot" aria-hidden="true" />;
}

export function BagProgress({ d }) {
  const slots = Math.min(d.targetQty, 12);
  const filled = Math.min(d.totalQty, slots);
  const extra = Math.max(0, d.totalQty - slots);
  return (
    <div className="bag-progress">
      <div className="bag-row" aria-hidden="true">
        {Array.from({ length: slots }).map((_, i) => (
          <span key={i} className={`bag ${i < filled ? 'filled' : ''}`} style={{ '--i': i }} />
        ))}
      </div>
      <div className="progress-meta">
        <span className="progress-count">
          <b>{d.totalQty}</b> of {d.targetQty} {d.targetQty === 1 ? 'bag' : 'bags'}
          {extra > 0 && <em className="extra">+{extra} past target</em>}
        </span>
        <span className={`progress-gap ${d.shortfall === 0 ? 'is-full' : ''}`}>
          {d.shortfall === 0 ? 'Target full' : `${d.shortfall} to fill`}
        </span>
      </div>
      <div
        className="bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={d.targetQty}
        aria-valuenow={Math.min(d.totalQty, d.targetQty)}
        aria-label="Bags collected toward the lot target"
      >
        <span className="bar-fill" style={{ transform: `scaleX(${Math.max(0.02, d.progress)})` }} />
      </div>
    </div>
  );
}

export function PriceLadder({ tiers, qty, unitPrice }) {
  return (
    <ol className="ladder" aria-label="Price steps">
      {tiers.map((tier) => {
        const reached = qty >= tier.qty;
        const active = tier.price === unitPrice;
        return (
          <li
            key={tier.qty}
            className={`ladder-step ${reached ? 'reached' : ''} ${active ? 'active' : ''}`}
            aria-current={active ? 'step' : undefined}
          >
            <span className="ladder-qty">{tier.qty}</span>
            <span className="ladder-price">{naira(tier.price)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function useFlashOnChange(value) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.classList.remove('flash');
    // restart the animation on every change
    void node.offsetWidth;
    node.classList.add('flash');
  }, [value]);
  return ref;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function Sheet({ open, onClose, title, kicker, children, wide = false }) {
  const sheetRef = useRef(null);
  const returnFocus = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    returnFocus.current = document.activeElement;
    const node = sheetRef.current;
    const items = node ? [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null) : [];
    (items[0] || node)?.focus?.();

    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !node) return;
      const list = [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (list.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    document.body.classList.add('sheet-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('sheet-open');
      const back = returnFocus.current;
      if (back && typeof back.focus === 'function') back.focus();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="sheet-scrim" onClick={onClose} role="presentation">
      <div
        className={`sheet ${wide ? 'sheet-wide' : ''}`}
        data-surface="light"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={sheetRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <header className="sheet-head">
          <div>
            {kicker && <p className="eyebrow">{kicker}</p>}
            <h2>{title}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

// Announces price moves, the lock and payment changes to screen readers.
export function Announcer({ message }) {
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}
