import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DocViewer from '../components/DocViewer';
import { Dialog, Loading, Notice, useTitle, useToast } from '../components/ui';
import { api, isService, money, plural, serverUrl, useResource } from '../lib/api';

const TYPES = [['text', 'Text'], ['number', 'Number'], ['money', 'Dollar amount'], ['date', 'Date'], ['time', 'Time'], ['days', 'Days of the week'], ['signature', 'Signature'], ['initials', 'Initials']];
const WHO = [['staff', 'Big Star, before sending'], ['contractor', 'Contractor'], ['countersigner', 'Big Star, when countersigning']];
const SOURCES = [
  ['', 'Asked each time'], ['contract.effectiveDate', 'Effective date'], ['contractor.company', 'Contractor business name'],
  ['contractor.signerName', 'Contractor signer name'], ['contractor.title', 'Contractor signer title'], ['contractor.date', 'Date the contractor signs'],
  ['countersigner.name', 'Big Star signer name'], ['countersigner.title', 'Big Star signer title'], ['countersigner.date', 'Date Big Star signs'],
];

export default function TemplateEditor() {
  const { id } = useParams();
  const toast = useToast();
  const viewer = useRef(null);
  const { data, error, reload, setData } = useResource(`/templates/${id}`);
  const [t, setT] = useState(null);
  const [active, setActive] = useState(null);
  const [drawing, setDrawing] = useState(false);
  const [problem, setProblem] = useState('');
  const [again, setAgain] = useState(false);
  useEffect(() => { setT(data); }, [data]);
  useTitle(data ? data.filename : 'Document');

  if (!t) return <Loading error={error} retry={reload} />;
  const dirty = t !== data;
  const field = t.fields.find((f) => f.id === active);
  const change = (patch) => setT({ ...t, ...patch });
  const edit = (patch) => change({ fields: t.fields.map((f) => (f.id === active ? { ...f, ...patch } : f)) });
  const remove = () => { change({ fields: t.fields.filter((f) => f.id !== active) }); setActive(null); };
  const draw = (box) => {
    const n = Math.max(0, ...t.fields.map((f) => Number(f.id.slice(1)))) + 1;
    const f = { id: `f${n}`, key: `field_${n}`, label: 'New field', type: 'text', fillBy: 'staff', required: true, group: 'Other fields', source: null, ...box };
    change({ fields: [...t.fields, f] });
    setActive(f.id);
    setDrawing(false);
  };
  const save = async (markReady) => {
    setProblem('');
    try {
      const { fields, division, variant, year, location, client, agreementType } = t;
      const next = await api(`/templates/${id}`, { method: 'PATCH', body: { fields, division: division ?? '', variant, year: year ?? '', location: location ?? '', client: client ?? '', agreementType, markReady } });
      setData(next);
      toast(markReady ? 'Ready to use.' : 'Saved. New contracts will use this.');
    } catch (e) { setProblem(e.message); }
  };
  const redetect = async () => {
    setAgain(false);
    try { setData(await api(`/templates/${id}/redetect`, { method: 'POST' })); setActive(null); toast('Read again from the PDF.'); } catch (e) { setProblem(e.message); }
  };

  return (
    <div className="editor">
      <div className="editor-side">
        <nav className="crumbs"><Link to="/library">Library</Link></nav>
        <h1>{isService(t) ? 'Service agreement' : `Schedule A${t.division ? `, Division ${t.division}` : ''}`}</h1>
        <p className="quiet wrap">{t.filename}, version {t.version}. <a href={serverUrl(`/templates/${id}/file`)} target="_blank" rel="noreferrer">Original PDF</a></p>
        {['archived', 'superseded'].includes(t.status) && <Notice kind="info">{t.status === 'archived' ? 'This file was removed from its folder. Contracts that used it are not affected.' : 'A newer version of this file is in use.'}</Notice>}
        {t.status === 'needs_review' && <Notice kind="warn">{t.warnings.join(' ')} Fix it here, then mark it ready.</Notice>}

        {field ? (
          <section className="card">
            <div className="row"><h2>Field on page {field.page}</h2><button type="button" className="link" onClick={() => setActive(null)}>Show all</button></div>
            <label className="field"><span>Label</span><input value={field.label} onChange={(e) => edit({ label: e.target.value })} /></label>
            <label className="field"><span>Type</span><select value={field.type} onChange={(e) => edit({ type: e.target.value })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="field"><span>Filled in by</span><select value={field.fillBy} onChange={(e) => edit({ fillBy: e.target.value })}>{WHO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            {!['signature', 'initials'].includes(field.type) && <label className="field"><span>Answer comes from</span><select value={field.source || ''} onChange={(e) => edit({ source: e.target.value || null })}>{SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
            <label className="field"><span>Name in the database</span><input className="mono" value={field.key} onChange={(e) => edit({ key: e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '_') })} /></label>
            <label className="check"><input type="checkbox" checked={field.required} onChange={(e) => edit({ required: e.target.checked })} /><span>Must be filled in</span></label>
            <button type="button" className="link danger" onClick={remove}>Delete field</button>
          </section>
        ) : (
          <>
            <section className="card">
              <h2>About this document</h2>
              <div className="grid2">
                {!isService(t) && <label className="field"><span>Division</span><input inputMode="numeric" value={t.division ?? ''} onChange={(e) => change({ division: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })} /></label>}
                <label className="field"><span>Year</span><input inputMode="numeric" value={t.year ?? ''} onChange={(e) => change({ year: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })} /></label>
                <label className="field span2"><span>Name</span><input value={t.variant || ''} onChange={(e) => change({ variant: e.target.value })} /></label>
                {!isService(t) && <label className="field span2"><span>Service area</span><input value={t.location || ''} onChange={(e) => change({ location: e.target.value })} /></label>}
                <label className="field span2"><span>Agreement type</span><select value={t.agreementType} onChange={(e) => change({ agreementType: e.target.value })}><option value="STANDARD">Standard</option><option value="TUI">Top Up Incentive (TUI)</option></select></label>
              </div>
            </section>
            {t.rates?.length > 0 && <section className="card"><h2>Rates read from the page</h2><dl className="facts">{t.rates.map((r) => [<dt key={`${r.label}t`}>{r.label}</dt>, <dd key={r.label}>{money(r.amount)}</dd>])}</dl></section>}
            <section className="card">
              <div className="row"><h2>{plural(t.fields.length, 'field')}</h2><button type="button" className="link" onClick={() => setAgain(true)}>Read PDF again</button></div>
              <ul className="legend">{WHO.map(([v, l]) => <li key={v}><i className={`by-${v}`} />{l} <b>{t.fields.filter((f) => f.fillBy === v).length}</b></li>)}</ul>
              <ul className="field-list">{t.fields.map((f) => <li key={f.id}><button type="button" onClick={() => { setActive(f.id); viewer.current?.showField(f.id); }}><i className={`by-${f.fillBy}`} /><span>{/^Incentive/.test(f.group || '') ? `${f.group}: ${f.label}` : f.label}</span><small>p. {f.page}</small></button></li>)}</ul>
            </section>
          </>
        )}
        <div className="editor-foot">
          <Notice>{problem}</Notice>
          <button type="button" className={`btn ${drawing ? 'sign' : ''}`} aria-pressed={drawing} onClick={() => setDrawing(!drawing)}>{drawing ? 'Drag a box on the page' : 'Add field'}</button>
          {t.status === 'needs_review' ? <button type="button" className="btn primary" onClick={() => save(true)}>Save and mark ready</button>
            : <button type="button" className="btn primary" disabled={!dirty} onClick={() => save(false)}>Save changes</button>}
        </div>
      </div>
      <DocViewer ref={viewer} mode="edit" sha={t.sha256} pageCount={t.pageCount} pageSizes={t.pageSizes} sections={t.sections} fields={t.fields}
        activeId={active} onPick={setActive} drawing={drawing} onDraw={draw} label={t.filename} />
      {again && (
        <Dialog title="Read this PDF again?" onClose={() => setAgain(false)}>
          <p>Fields you changed or added by hand will be replaced. Existing contracts are not affected.</p>
          <footer className="dialog-foot"><button type="button" className="btn" onClick={() => setAgain(false)}>Cancel</button><button type="button" className="btn primary" onClick={redetect}>Read again</button></footer>
        </Dialog>
      )}
    </div>
  );
}
