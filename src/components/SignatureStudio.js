import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Dialog, Notice } from './ui';
import { HANDS, INK, cropToInk, initialsOf, writeName } from '../lib/signature';

/**
 * Create a signature and initials once. They are then placed with one tap each.
 * Initials are worked out from the name, and can be changed or drawn.
 */
export default function SignatureStudio({ name, title = 'Create your signature', onAdopt, onClose, needInitials = true }) {
  const [tab, setTab] = useState('type');
  const [hand, setHand] = useState(HANDS[0].id);
  const [text, setText] = useState(name);
  const [short, setShort] = useState(initialsOf(name));
  const [shortTouched, setShortTouched] = useState(false);
  const [drawInitials, setDrawInitials] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pad = useRef(null);
  const smallPad = useRef(null);

  // Load the handwriting before anyone sees the samples.
  useEffect(() => { HANDS.forEach((h) => document.fonts.load(`${h.weight} 40px "${h.family}"`)); }, []);

  const changeName = (v) => { setText(v); if (!shortTouched) setShort(initialsOf(v)); };
  const chosen = HANDS.find((h) => h.id === hand);

  async function adopt() {
    setError('');
    const drawn = tab === 'draw';
    if (!drawn && !text.trim()) return setError('Type your name to create a signature.');
    const signature = drawn ? pad.current.image() : await writeName(text.trim(), chosen);
    if (!signature) return setError('Draw your signature in the box first.');
    const inked = drawn && drawInitials ? smallPad.current.image() : null;
    if (drawn && drawInitials && !inked) return setError('Draw your initials in the small box, or use the typed ones.');
    if (!inked && needInitials && !short.trim()) return setError('Add your initials.');
    const initials = inked || (short.trim() ? await writeName(short.trim(), chosen) : signature);
    setBusy(true);
    try {
      await onAdopt({ signature: { image: signature, method: drawn ? 'drawn' : 'typed' }, initials: { image: initials, method: inked ? 'drawn' : 'typed' } });
    } catch (e) { setError(e.message); setBusy(false); }
    return undefined;
  }

  const sample = { fontFamily: `"${chosen.family}"`, fontWeight: chosen.weight };

  return (
    <Dialog title={title} onClose={onClose} wide>
      <div className="segmented" role="tablist" aria-label="How to sign">
        <button type="button" role="tab" aria-selected={tab === 'type'} onClick={() => setTab('type')}>Type it</button>
        <button type="button" role="tab" aria-selected={tab === 'draw'} onClick={() => setTab('draw')}>Draw it</button>
      </div>

      {tab === 'type' ? (
        <>
          <div className="pair">
            <label className="field grow"><span>Full name</span><input value={text} maxLength={60} autoComplete="name" onChange={(e) => changeName(e.target.value)} /></label>
            <label className="field short"><span>Initials</span><input value={short} maxLength={4} onChange={(e) => { setShortTouched(true); setShort(e.target.value.toUpperCase()); }} /></label>
          </div>
          <div className="hands" role="radiogroup" aria-label="Handwriting style">
            {HANDS.map((h) => (
              <label key={h.id} className={`hand ${hand === h.id ? 'on' : ''}`}>
                <input type="radio" name="hand" checked={hand === h.id} onChange={() => setHand(h.id)} />
                <span className="hand-name" style={{ fontFamily: `"${h.family}"`, fontWeight: h.weight, fontSize: `min(${2.1 * h.scale}rem, ${(h.scale * 112) / Math.max(8, text.length)}cqw)` }}>{text || 'Your name'}</span>
                <span className="hand-short" style={{ fontFamily: `"${h.family}"`, fontWeight: h.weight, fontSize: `${1.8 * h.scale}rem` }}>{short}</span>
              </label>
            ))}
          </div>
        </>
      ) : (
        <div className="pads">
          <div className="pad-col grow">
            <div className="pad-head"><span>Signature</span><PadTools pad={pad} /></div>
            <Pad ref={pad} label="Signature drawing area" hint="Sign with your finger, pen or mouse" />
          </div>
          <div className="pad-col small">
            <div className="pad-head"><span>Initials</span>{drawInitials && <PadTools pad={smallPad} />}</div>
            {drawInitials ? <Pad ref={smallPad} label="Initials drawing area" /> : <div className="pad-auto" style={sample}>{short}</div>}
            <button type="button" className="link" onClick={() => setDrawInitials((v) => !v)}>{drawInitials ? 'Use typed initials' : 'Draw initials instead'}</button>
          </div>
        </div>
      )}

      <Notice>{error}</Notice>
      <footer className="dialog-foot">
        <p className="fine">By adopting these, you agree they stand for your handwritten signature and initials on this contract.</p>
        <button type="button" className="btn primary" disabled={busy} onClick={adopt}>{busy ? 'Saving…' : 'Adopt signature and initials'}</button>
      </footer>
    </Dialog>
  );
}

const PadTools = ({ pad }) => (
  <span className="pad-tools">
    <button type="button" className="link" onClick={() => pad.current?.undo()}>Undo</button>
    <button type="button" className="link" onClick={() => pad.current?.clear()}>Clear</button>
  </span>
);

/** A drawing surface whose line thins as the pen speeds up, like real ink. */
const Pad = forwardRef(function Pad({ label, hint }, ref) {
  const canvas = useRef(null);
  const strokes = useRef([]);
  const [blank, setBlank] = useState(true);

  const paint = () => {
    const c = canvas.current;
    if (!c?.clientWidth) return; // the dialog has just closed
    const ctx = c.getContext('2d');
    const k = c.width / c.clientWidth;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
    ctx.strokeStyle = INK;
    ctx.fillStyle = INK;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokes.current) {
      if (s.length === 1) { ctx.beginPath(); ctx.arc(s[0].x, s[0].y, 1.6, 0, 7); ctx.fill(); continue; }
      for (let i = 1; i < s.length; i++) {
        const a = s[i - 1];
        const b = s[i];
        const before = s[i - 2] || a;
        ctx.lineWidth = b.w;
        ctx.beginPath();
        ctx.moveTo((before.x + a.x) / 2, (before.y + a.y) / 2);
        ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
        ctx.stroke();
      }
    }
  };

  useEffect(() => {
    const c = canvas.current;
    const fit = () => {
      const k = Math.max(2, window.devicePixelRatio || 1);
      c.width = c.clientWidth * k;
      c.height = c.clientHeight * k;
      paint();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const sync = () => { setBlank(!strokes.current.length); paint(); };
  useImperativeHandle(ref, () => ({
    clear() { strokes.current = []; sync(); },
    undo() { strokes.current = strokes.current.slice(0, -1); sync(); },
    image() { return strokes.current.length ? cropToInk(canvas.current) : null; },
  }));

  const point = (e) => { const r = canvas.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp }; };
  const down = (e) => {
    e.preventDefault();
    canvas.current.setPointerCapture(e.pointerId);
    strokes.current = [...strokes.current, [{ ...point(e), w: 2.6 }]];
    sync();
  };
  const move = (e) => {
    const s = strokes.current.at(-1);
    if (!s || !canvas.current.hasPointerCapture(e.pointerId)) return;
    const events = e.nativeEvent.getCoalescedEvents?.() || [];
    for (const ev of events.length ? events : [e.nativeEvent]) {
      const p = point(ev);
      const last = s.at(-1);
      const dist = Math.hypot(p.x - last.x, p.y - last.y);
      if (dist < 1.2) continue;
      const speed = dist / Math.max(1, p.t - last.t);
      const target = ev.pointerType === 'pen' && ev.pressure ? 1 + ev.pressure * 3.4 : Math.max(1.3, 3.5 - speed * 1.1);
      s.push({ ...p, w: last.w * 0.7 + target * 0.3 });
    }
    paint();
  };

  return (
    <div className="pad">
      <canvas ref={canvas} aria-label={label} role="img" onPointerDown={down} onPointerMove={move} />
      {blank && hint && <span className="pad-hint">{hint}</span>}
    </div>
  );
});
