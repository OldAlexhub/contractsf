import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { DAYS, isEmpty, isMark, printValue, serverUrl } from '../lib/api';

const pct = (n) => `${n * 100}%`;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The contract pages with live answers drawn on top.
 * sha, pageCount, pageSizes, fields: from the template or contract document
 * values: answers by field id
 * marks: { contractor: { signature, initials }, countersigner: {...} }
 * tasks: ids this person still has to act on; activeId: the current one
 * mode "edit" shows every field as a coloured box and lets you draw new ones
 */
const DocViewer = forwardRef(function DocViewer({
  sha, pageCount, pageSizes = [], sections = [], fields, values = {}, marks = {}, tasks = [], activeId, onPick, mode = 'read', drawing, onDraw, label,
}, ref) {
  const scroller = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [draft, setDraft] = useState(null);
  const todo = useMemo(() => new Set(tasks), [tasks]);
  const byPage = useMemo(() => {
    const map = {};
    fields.forEach((f) => { (map[f.page] ||= []).push(f); });
    return map;
  }, [fields]);

  const scrollTo = useCallback((page, y = 0, align = 0.4) => {
    const box = scroller.current;
    const el = box?.querySelector(`[data-page="${page}"]`);
    if (!el) return;
    const top = Math.max(0, el.offsetTop + y * el.offsetHeight - box.clientHeight * align);
    // Far away: skip most of the distance, then glide in, so nobody waits for ten pages to roll past.
    const gap = top - box.scrollTop;
    if (Math.abs(gap) > box.clientHeight * 1.5) box.scrollTop = top - Math.sign(gap) * box.clientHeight * 0.6;
    box.scrollTo({ top, behavior: calm() ? 'auto' : 'smooth' });
  }, []);

  useImperativeHandle(ref, () => ({
    showField(id) { const f = fields.find((x) => x.id === id); if (f) scrollTo(f.page, f.y); },
    showTop() { scroller.current?.scrollTo({ top: 0 }); },
  }), [fields, scrollTo]);

  /* Drawing a new field by dragging on the page (template editor only). */
  const at = (e, el) => { const r = el.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  const startDraw = (e, page) => {
    if (!drawing) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = at(e, e.currentTarget);
    setDraft({ page, a: p, b: p });
  };
  const moveDraw = (e) => { if (draft) setDraft({ ...draft, b: at(e, e.currentTarget) }); };
  const endDraw = () => {
    if (!draft) return;
    const box = boxOf(draft);
    setDraft(null);
    if (box.w > 0.015 && box.h > 0.006) onDraw(box);
  };

  return (
    <section className="viewer" aria-label={label || 'Document'}>
      <div className="viewer-tools">
        {sections.length > 1 && (
          <select aria-label="Go to a section" value="" onChange={(e) => { const s = sections[e.target.value]; scrollTo(s.page, s.y, 0.04); }}>
            <option value="" disabled>Go to section…</option>
            {sections.map((s, i) => <option key={i} value={i}>{s.level === 2 ? '   ' : ''}{s.title} (p. {s.page})</option>)}
          </select>
        )}
        <span className="grow" />
        <span className="zoom">
          <button type="button" className="icon-btn" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.25))}>−</button>
          <output>{Math.round(zoom * 100)}%</output>
          <button type="button" className="icon-btn" aria-label="Zoom in" disabled={zoom >= 2.5} onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}>+</button>
        </span>
      </div>
      <div className="viewer-scroll" ref={scroller} tabIndex={0}>
        <div className="viewer-pages" style={{ width: zoom === 1 ? undefined : pct(zoom), maxWidth: 860 * zoom }}>
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => {
            const size = pageSizes[n - 1] || { width: 612, height: 792 };
            return (
              <div key={n} data-page={n} className={`page ${drawing ? 'drawing' : ''}`} style={{ aspectRatio: `${size.width} / ${size.height}` }}
                onPointerDown={(e) => startDraw(e, n)} onPointerMove={moveDraw} onPointerUp={endDraw} onPointerCancel={() => setDraft(null)}>
                <img className="page-img" src={serverUrl(`/pages/${sha}/${n}`)} alt={`Page ${n}`} loading="lazy" draggable="false" />
                {(byPage[n] || []).map((f) => (
                  <FieldOnPage key={f.id} field={f} value={values[f.id]} mark={marks[f.fillBy]?.[f.type]} mode={mode}
                    todo={todo.has(f.id)} active={activeId === f.id} onPick={drawing ? undefined : onPick} />
                ))}
                {draft?.page === n && (() => { const b = boxOf(draft); return <span className="draft" style={{ left: pct(b.x), top: pct(b.y), width: pct(b.w), height: pct(b.h) }} />; })()}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
});

const boxOf = ({ page, a, b }) => ({ page, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

function FieldOnPage({ field: f, value, mark, mode, todo, active, onPick }) {
  const style = { left: pct(f.x), top: pct(f.y), width: pct(f.w), height: pct(f.h) };
  const filled = !isEmpty(value);

  if (mode === 'edit') {
    return (
      <button type="button" className={`f f-edit by-${f.fillBy} ${active ? 'active' : ''}`} style={style} title={f.label}
        onClick={() => onPick?.(f.id)} aria-label={`${f.label}, page ${f.page}`} aria-pressed={active} />
    );
  }

  let inner = null;
  if (filled && isMark(f)) inner = mark?.image && <img src={mark.image} alt={`${f.label}, placed`} className={`ink ${f.type}`} />;
  else if (filled && f.type === 'days' && f.slots?.length) {
    const days = DAYS.filter((d) => value.includes(d));
    const n = f.slots.length;
    const parts = days.length <= n ? days : [...days.slice(0, n - 1), days.slice(n - 1).join('/')];
    inner = parts.map((d, i) => <span key={d} className="slot" style={{ left: pct((f.slots[i].x - f.x) / f.w), width: pct(f.slots[i].w / f.w) }}>{d}</span>);
  } else if (filled) inner = <span className={`typed ${['number', 'time'].includes(f.type) ? 'mid' : ''}`}>{printValue(f, value)}</span>;

  if (!todo) return inner || active ? <span className={`f ${active ? 'active' : ''}`} style={style}>{inner}</span> : null;

  const verb = f.type === 'signature' ? 'Sign' : f.type === 'initials' ? 'Initial' : 'Fill in';
  // The tab sits in the nearer page margin, like a paper "sign here" flag, so it never covers the words.
  const side = f.x + f.w / 2 < 0.5 ? 'left' : 'right';
  return (
    <>
    <button type="button" className={`f f-task ${filled ? 'filled' : ''} ${active ? 'active' : ''} ${f.required ? '' : 'optional'}`} style={style}
      onClick={() => onPick?.(f.id)} aria-label={`${filled ? 'Change' : verb}: ${f.label}`}>
      {inner || <span className="cta">{verb}</span>}
    </button>
    {active && !filled && <span className={`flag ${side}`} style={{ top: pct(f.y + f.h / 2) }} aria-hidden="true">{verb} here</span>}
    </>
  );
}

export default DocViewer;
