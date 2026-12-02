import { useCallback, useEffect, useRef, useState } from 'react';

/* ---------- talking to the server ---------- */

// The hosted app calls the server in .env. On this computer, pages and /api share one address:
// "npm start" passes calls along (setupProxy.js), and the server can also host the built app itself.
const onThisComputer = process.env.NODE_ENV === 'development' || ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
const SERVER = onThisComputer ? '' : (process.env.REACT_APP_API_URL || '').replace(/\/+$/, '');

/** The link a contractor opens. It must be the public address, even when staff are working on localhost. */
const SITE = (process.env.REACT_APP_SITE_URL || window.location.origin).replace(/\/+$/, '');
export const signingLink = (token) => `${SITE}/sign/${token}`;
export const linksAreLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(SITE);

/** The video number from any kind of YouTube link, or null. */
export const youtubeId = (url = '') => url.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})(?![\w-])/)?.[1] || null;

/** Full address of something on the server: pages, PDFs, downloads. */
export const serverUrl = (path) => `${SERVER}/api${path}`;

export async function api(path, { method = 'GET', body, file } = {}) {
  let res;
  try {
    res = await fetch(serverUrl(path), {
      method,
      headers: file ? { 'Content-Type': 'application/pdf' } : body ? { 'Content-Type': 'application/json' } : undefined,
      body: file || (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new Error('Cannot reach the server. Check that it is running, then try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || 'Cannot reach the server. Check that it is running, then try again.');
    err.status = res.status;
    err.fields = data?.fields || [];
    throw err;
  }
  return data;
}

/** Loads a resource and keeps it. Returns { data, error, reload, setData }. */
export function useResource(path) {
  const [state, setState] = useState({ data: null, error: null });
  const reload = useCallback(async () => {
    if (!path) return null;
    try {
      const data = await api(path);
      setState({ data, error: null });
      return data;
    } catch (error) {
      setState((s) => ({ ...s, error }));
      return null;
    }
  }, [path]);
  useEffect(() => { reload(); }, [reload]);
  const setData = useCallback((data) => setState({ data, error: null }), []);
  return { ...state, reload, setData };
}

/* One shared live connection for the whole app. */
let source = null;
const listeners = new Set();
function connect() {
  if (source) return;
  source = new EventSource(serverUrl('/events'));
  source.onmessage = (e) => { const msg = JSON.parse(e.data); listeners.forEach((fn) => fn(msg)); };
}

/** Calls back whenever something changes on the server. */
export function useLive(topic, fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    connect();
    const on = (msg) => { if (!topic || msg.topic === topic) ref.current(msg); };
    listeners.add(on);
    return () => {
      listeners.delete(on);
      if (!listeners.size && source) { source.close(); source = null; }
    };
  }, [topic]);
}

/* ---------- wording and numbers ---------- */

export const money = (n) => `$${Number(n).toFixed(2)}`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const longDate = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
};
export const dateTime = (v) => (v ? new Date(v).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

export function ago(v) {
  const s = (Date.now() - new Date(v)) / 1000;
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${plural(Math.floor(s / 3600), 'hour')} ago`;
  if (s < 604800) return `${plural(Math.floor(s / 86400), 'day')} ago`;
  return new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const isService = (d) => d.branch === 'serviceagreement';
export const shortName = (d) => (isService(d) ? 'service agreement' : 'Schedule A');
/** Finishes "You sign …" for whichever documents are being sent. */
export const signingOrder = (docs) => {
  const schedules = docs.filter((d) => !isService(d));
  const forEach = schedules.length > 1 ? 'each division' : 'your division';
  if (schedules.length === docs.length) return `the Schedule A for ${schedules.length > 1 ? forEach : `Division ${schedules[0]?.division ?? '?'}`}`;
  return schedules.length ? `the service agreement first, then the Schedule A for ${forEach}` : 'the service agreement';
};
export const docTitle = (d) => (isService(d) ? 'Service Agreement' : `Schedule A, Division ${d.division ?? '?'}`);
export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** After a blank is changed it is no longer marked as a problem. The message goes when none are left. */
export const stillWrong = (error, before, after) => {
  if (!error?.fields?.length) return error;
  const fields = error.fields.filter((id) => before[id] === after[id]);
  return fields.length ? Object.assign(new Error(error.message), { fields }) : null;
};

/* ---------- answers, matching how the server prints them ---------- */

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const isMark = (f) => f.type === 'signature' || f.type === 'initials';
export const isEmpty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

export function printValue(field, v) {
  if (isEmpty(v)) return '';
  if (field.type === 'date') { const [y, m, d] = v.split('-'); return `${Number(m)}/${Number(d)}/${y}`; }
  if (field.type === 'money') return Number.isFinite(Number(v)) ? Number(v).toFixed(2) : String(v);
  if (field.type === 'time') {
    const [h, m] = v.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  }
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

/** What the server will fill in by itself, so people see it on the page before they sign. */
export function withKnown(fields, values, party, known) {
  const out = { ...values };
  for (const f of fields) if (f.fillBy === party && f.source && !isEmpty(known[f.source])) out[f.id] = known[f.source];
  return out;
}

/** Blanks this person has to act on, in reading order. */
export function tasksFor(doc, party) {
  const used = new Set(doc.fields.filter((f) => f.fillBy === 'staff' && /^Incentive \d/.test(f.group || '') && !isEmpty(doc.values?.[f.id])).map((f) => f.group));
  return doc.fields
    .filter((f) => f.fillBy === party && !f.source)
    .filter((f) => !/^Incentive \d/.test(f.group || '') || used.has(f.group))
    .sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
}
