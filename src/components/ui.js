import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { isService } from '../lib/api';

/* Division number as a route bullet, the way a bus carries its route. */
export function Bullet({ n, size }) {
  return <span className={`bullet ${size || ''}`} aria-label={`Division ${n ?? 'unknown'}`}>{n ?? '?'}</span>;
}

/** The order of signing, drawn as stops on a line. Each stop: { label, note, state: done | now | next } */
export function RouteLine({ stops, compact }) {
  return (
    <ol className={`route ${compact ? 'route-compact' : ''}`}>
      {stops.map((s, i) => (
        <li key={i} className={`stop ${s.state}`} title={compact ? `${s.label}: ${s.note}` : undefined}>
          <span className="dot" aria-hidden="true" />
          <span className="stop-text"><strong>{s.label}</strong><small>{s.note}</small></span>
        </li>
      ))}
    </ol>
  );
}

export function stopsFor(contract) {
  let open = true;
  const agreementFirst = contract.documents.some((d) => isService(d) && !d.contractor?.signedAt);
  const stops = contract.documents.map((d) => {
    const done = Boolean(d.contractor?.signedAt);
    const state = done ? 'done' : open ? 'now' : 'next';
    if (!done) open = false;
    return {
      label: isService(d) ? 'Service Agreement' : `Schedule A, Div ${d.division}`,
      note: done ? 'Signed by contractor' : state === 'now' ? 'With contractor' : agreementFirst ? 'Opens after the agreement' : 'Next',
      state,
    };
  });
  const finished = contract.status === 'completed';
  stops.push({
    label: 'Big Star countersigns',
    note: finished ? 'Complete' : contract.status === 'awaiting_countersign' ? 'Ready for you' : 'Last stop',
    state: finished ? 'done' : contract.status === 'awaiting_countersign' ? 'now' : 'next',
  });
  return stops;
}

const STATUS = {
  awaiting_contractor: ['With contractor', 'tag-wait'],
  awaiting_countersign: ['Needs countersigning', 'tag-you'],
  completed: ['Complete', 'tag-done'],
  voided: ['Voided', 'tag-off'],
};
export const StatusTag = ({ status }) => <span className={`tag ${STATUS[status]?.[1] || ''}`}>{STATUS[status]?.[0] || status}</span>;

export function Notice({ kind = 'error', children }) {
  return children ? <p className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</p> : null;
}

export function Loading({ error, retry }) {
  if (error) return <div className="blank"><h2>This did not load</h2><p>{error.message}</p>{retry && <button className="btn" onClick={retry}>Try again</button>}</div>;
  return <div className="blank quiet" role="status">Loading…</div>;
}

/* ---------- dialog ---------- */

export function Dialog({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} className={`dialog ${wide ? 'wide' : ''}`} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog-body">
        <header><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>×</button></header>
        {children}
      </div>
    </dialog>
  );
}

/* ---------- short messages ---------- */

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((text, kind = 'ok') => {
    const id = Math.random();
    setItems((x) => [...x.slice(-2), { id, text, kind }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), kind === 'error' ? 7000 : 4500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">{items.map((i) => <div key={i.id} className={`toast ${i.kind}`}>{i.text}</div>)}</div>
    </ToastContext.Provider>
  );
}

export function useTitle(title) {
  useEffect(() => { document.title = title ? `${title} | Big Star Contracts` : 'Big Star Contracts'; }, [title]);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}
