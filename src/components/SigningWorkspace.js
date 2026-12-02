import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DocViewer from './DocViewer';
import FieldInput from './FieldInput';
import { Notice } from './ui';
import { isEmpty, isMark, tasksFor, withKnown } from '../lib/api';

/**
 * Guided signing, shared by contractors and Big Star.
 * One button at the bottom always does the next thing: go there, sign, initial, finish.
 */
export default function SigningWorkspace({ doc, party, known, marks, adopted, onNeedSignature, onSave, onFinish, finishLabel, intro }) {
  const viewer = useRef(null);
  const tasks = useMemo(() => tasksFor(doc, party), [doc, party]);
  const [answers, setAnswers] = useState(() => Object.fromEntries(tasks.filter((f) => !isEmpty(doc.values[f.id])).map((f) => [f.id, doc.values[f.id]])));
  const [skipped, setSkipped] = useState([]);
  const [active, setActive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(null);

  const isOpen = useCallback((f, a = answers, s = skipped) => isEmpty(a[f.id]) && !s.includes(f.id), [answers, skipped]);
  const left = tasks.filter((f) => isOpen(f));
  const doneCount = tasks.length - left.length;
  const current = tasks.find((f) => f.id === active);

  const go = useCallback((id) => {
    setActive(id);
    if (id) requestAnimationFrame(() => viewer.current?.showField(id));
  }, []);

  const save = async (next, id) => {
    setAnswers(next);
    if (!onSave) return true;
    try { await onSave({ [id]: next[id] ?? null }); setError(''); return true; }
    catch (e) { setError(e.message); setAnswers((a) => { const b = { ...a }; delete b[id]; return b; }); return false; }
  };

  const after = (f, a, s = skipped) => {
    const rest = tasks.filter((x) => isOpen(x, a, s));
    const i = tasks.indexOf(f);
    const next = rest.find((x) => tasks.indexOf(x) > i) || rest[0];
    if (next) setTimeout(() => go(next.id), 420); else setActive(null);
  };

  const place = async (f) => {
    if (!adopted?.[f.type]?.image) { pending.current = f.id; onNeedSignature(); return; }
    const next = { ...answers, [f.id]: true };
    if (await save(next, f.id)) after(f, next);
  };

  // Once a signature is adopted, the tap that asked for it goes through.
  useEffect(() => {
    if (!pending.current || !adopted?.signature?.image) return;
    const f = tasks.find((x) => x.id === pending.current);
    pending.current = null;
    if (f) place(f);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adopted]);

  const pick = (id) => {
    const f = tasks.find((x) => x.id === id);
    if (!f) return;
    setError('');
    if (!isMark(f)) { go(id); return; }
    if (isEmpty(answers[id])) { setActive(id); place(f); return; }
    const next = { ...answers };
    delete next[id];
    setActive(id);
    save(next, id);
  };

  // With nothing required left, one tap skips every optional blank.
  const skip = (f, all) => { const s = all ? tasks.map((x) => x.id) : [...skipped, f.id]; setSkipped(s); after(f, answers, s); };

  const finish = async () => {
    setBusy(true);
    setError('');
    try { await onFinish(answers); }
    catch (e) { setError(e.message); setBusy(false); if (e.fields?.[0]) go(e.fields[0]); }
  };

  const values = useMemo(() => withKnown(doc.fields, { ...doc.values, ...answers }, party, known), [doc, answers, party, known]);
  const shownMarks = { ...marks, [party]: adopted || {} };
  const needed = left.filter((f) => f.required);

  let action;
  if (!left.length || (!needed.length && !current)) {
    action = <button type="button" className="btn primary big" disabled={busy} onClick={finish}>{busy ? 'Saving…' : finishLabel}</button>;
  } else if (!current || !isOpen(current)) {
    action = <button type="button" className="btn primary big" onClick={() => go(left[0].id)}>{doneCount ? 'Next' : `Go to first ${left[0].type === 'initials' ? 'initial' : isMark(left[0]) ? 'signature' : 'blank'}`}</button>;
  } else if (isMark(current)) {
    action = <button type="button" className="btn sign big" onClick={() => place(current)}>{current.type === 'initials' ? 'Initial here' : 'Sign here'}</button>;
  }

  return (
    <div className="workspace">
      <DocViewer ref={viewer} sha={doc.sourceSha256} pageCount={doc.pageCount} pageSizes={doc.pageSizes} sections={doc.sections} fields={doc.fields}
        values={values} marks={shownMarks} tasks={tasks.map((f) => f.id)} activeId={active} onPick={pick} label={doc.filename} />
      <div className="actionbar">
        <div className="actionbar-in">
          <div className="act-info">
            <div className="ticks" aria-hidden="true">{tasks.map((f) => <i key={f.id} className={isEmpty(answers[f.id]) ? (f.id === active ? 'here' : '') : 'on'} />)}</div>
            <p aria-live="polite">
              {current && isOpen(current) ? <><strong>{current.label}</strong>, page {current.page}</> : left.length ? intro : 'Everything on this document is filled in.'}
              {tasks.length > 0 && <span className="quiet"> {doneCount} of {tasks.length} done</span>}
            </p>
          </div>
          {current && !isMark(current) && <TaskInput key={current.id} field={current} value={answers[current.id]} onSave={async (v) => { const next = { ...answers, [current.id]: v }; if (await save(next, current.id)) after(current, next); }} />}
          {current && isOpen(current) && !current.required && <button type="button" className="btn" onClick={() => skip(current, !needed.length)}>{!needed.length && left.length > 1 ? 'Skip the rest' : 'Skip'}</button>}
          {!needed.length && left.length > 0 && !current && <button type="button" className="btn" onClick={() => go(left[0].id)}>{left.every((f) => f.type === 'initials') ? 'Add initials' : 'Fill in the rest'}</button>}
          {action}
        </div>
        <Notice>{error}</Notice>
      </div>
    </div>
  );
}

function TaskInput({ field, value, onSave }) {
  const [v, setV] = useState(value ?? '');
  const ready = !isEmpty(v);
  return (
    <div className="task-input">
      <FieldInput field={field} value={v} onChange={setV} hideLabel autoFocus onEnter={() => ready && onSave(v)} />
      <button type="button" className="btn primary" disabled={!ready} onClick={() => onSave(v)}>Save</button>
    </div>
  );
}
