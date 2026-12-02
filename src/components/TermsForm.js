import { useMemo, useState } from 'react';
import FieldInput from './FieldInput';
import { isEmpty, plural } from '../lib/api';

/** Terms Big Star fills in before sending. Names and dates we already know are left out. */
export const openTerms = (fields) => fields.filter((f) => f.fillBy === 'staff' && !f.source);

const minutes = (a, b) => {
  if (!a || !b) return 0;
  const m = (t) => { const [h, mm] = t.split(':').map(Number); return h * 60 + mm; };
  return (m(b) - m(a) + 1440) % 1440; // a shift that ends after midnight still counts
};

export default function TermsForm({ fields, values, onChange, invalid = [], onFocusField }) {
  const open = useMemo(() => openTerms(fields), [fields]);
  const { groups, incentives } = useMemo(() => {
    const g = {};
    const inc = {};
    for (const f of open) {
      const m = f.key.match(/^incentives\.(\d+)\.(\w+)$/);
      if (m) (inc[m[1]] ||= {})[m[2]] = f; else (g[f.group || 'Terms'] ||= []).push(f);
    }
    return { groups: Object.entries(g), incentives: Object.keys(inc).sort((a, b) => a - b).map((n) => ({ n: Number(n), f: inc[n] })) };
  }, [open]);

  const set = (id, v) => onChange({ ...values, [id]: v });
  const input = (f, extra) => (
    <FieldInput key={f.id} field={f} value={values[f.id]} invalid={invalid.includes(f.id)} onChange={(v) => set(f.id, v)} onFocus={() => onFocusField?.(f.id)} {...extra} />
  );

  if (!open.length) return <p className="quiet">This document has no terms to fill in. Its rates are already printed.</p>;

  return (
    <div className="terms">
      {groups.map(([name, list]) => (
        <fieldset key={name} className="term-group">
          <legend>{name}</legend>
          <div className="grid2">{list.map((f) => input(f))}</div>
        </fieldset>
      ))}
      {incentives.length > 0 && <Incentives list={incentives} values={values} onChange={onChange} input={input} />}
    </div>
  );
}

function Incentives({ list, values, onChange, input }) {
  const used = list.filter(({ f }) => Object.values(f).some((x) => !isEmpty(values[x.id]))).length;
  const [shown, setShown] = useState(Math.max(1, used));

  const clear = (n) => {
    // Later incentives move up, so the printed page has no gaps.
    const next = { ...values };
    for (let i = n - 1; i < shown; i++) {
      for (const [part, x] of Object.entries(list[i].f)) {
        const from = list[i + 1]?.f[part];
        const v = i + 1 < shown && from ? values[from.id] : undefined;
        if (isEmpty(v)) delete next[x.id]; else next[x.id] = v;
      }
    }
    onChange(next);
    setShown((s) => Math.max(1, s - 1));
  };
  const add = () => {
    // Most providers repeat the same days and hours, so start from the one above.
    const prev = list[shown - 1].f;
    const here = list[shown].f;
    const next = { ...values };
    for (const part of ['days', 'start', 'end', 'start_2', 'end_2']) if (here[part] && prev[part] && !isEmpty(values[prev[part].id])) next[here[part].id] = values[prev[part].id];
    onChange(next);
    setShown((s) => s + 1);
  };

  return (
    <fieldset className="term-group">
      <legend>Incentive hours</legend>
      {list.slice(0, shown).map(({ n, f }) => {
        const v = (part) => (f[part] ? values[f[part].id] : undefined);
        const perDay = minutes(v('start'), v('end')) + minutes(v('start_2'), v('end_2'));
        const hours = ((v('days') || []).length * perDay) / 60;
        const two = Boolean(f.start_2 && f.end_2);
        const clearSecond = () => { const next = { ...values }; delete next[f.start_2.id]; delete next[f.end_2.id]; onChange(next); };
        return (
          <div key={n} className="incentive">
            <header>
              <strong>Incentive {n}</strong>
              {hours > 0 && <span className="quiet">Covers {plural(Math.round(hours * 10) / 10, 'hour')} a week</span>}
              {n > 1 && <button type="button" className="link" onClick={() => clear(n)}>Remove</button>}
            </header>
            {/* Same order as the printed form: number, days, then every start and end on one line. */}
            <div className={`inc-row ${two ? 'four' : ''}`}>
              {f.number && input(f.number)}
              {!two && f.start && input(f.start)}
              {!two && f.end && input(f.end)}
            </div>
            {f.days && input(f.days, { hideLabel: true })}
            {two && (
              <div className="inc-row four">
                {f.start && input(f.start)}
                {f.end && input(f.end)}
                {input(f.start_2, { field: { ...f.start_2, label: '2nd start' } })}
                {input(f.end_2, { field: { ...f.end_2, label: '2nd end' } })}
              </div>
            )}
            {two && (!isEmpty(v('start_2')) || !isEmpty(v('end_2'))) && <button type="button" className="link" onClick={clearSecond}>Clear 2nd start and end</button>}
          </div>
        );
      })}
      {shown < list.length
        ? <button type="button" className="btn" onClick={add}>Add incentive {shown + 1}</button>
        : list.length > 1 && <p className="quiet">This Schedule A has room for {list.length} incentives.</p>}
    </fieldset>
  );
}
