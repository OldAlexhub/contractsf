import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bullet, Loading, useTitle, useToast } from '../components/ui';
import { api, isService, money, plural, serverUrl, useLive, useResource } from '../lib/api';

const BRANCHES = [
  { id: 'serviceagreement', name: 'Service agreements', folder: 'server/docs/serviceagreement', note: 'Sent alone, or signed first when a Schedule A goes with it.' },
  { id: 'schedulea', name: 'Schedule A', folder: 'server/docs/schedulea', note: 'Sent alone, or signed after the agreement. The division number comes from the file name.' },
];

export default function Library() {
  useTitle('Library');
  const toast = useToast();
  const { data, error, reload } = useResource('/templates');
  const [fresh, setFresh] = useState([]);

  useLive('templates', async (m) => {
    const list = await reload();
    if (m.event === 'failed') toast(`${m.filename} could not be read. ${m.message}`, 'error');
    if (!['added', 'new_version'].includes(m.event)) return;
    const t = list?.find((x) => x._id === m.id);
    if (!t) return;
    setFresh((f) => [...f, m.id]);
    const what = isService(t) ? t.variant : `Division ${t.division ?? '?'}, ${t.variant}`;
    toast(t.status === 'needs_review' ? `${what} was added and needs a check.` : `${what}: ${m.event === 'added' ? 'ready to use' : `version ${t.version} is live`}, ${plural(t.fields.length, 'field')} found.`);
  });

  if (!data) return <Loading error={error} retry={reload} />;
  return (
    <div className="page-wrap">
      <div className="page-head"><div><h1>Library</h1><p className="quiet">Drop a PDF here or save it in the folder. Its blanks, signature lines and rates are read automatically.</p></div></div>
      {BRANCHES.map((b) => <Branch key={b.id} branch={b} list={data.filter((t) => t.branch === b.id)} fresh={fresh} />)}
    </div>
  );
}

function Branch({ branch, list, fresh }) {
  const toast = useToast();
  const picker = useRef(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(0);

  const send = async (files) => {
    const pdfs = [...files];
    setBusy(pdfs.length);
    for (const file of pdfs) {
      try { await api(`/templates/upload?branch=${branch.id}&filename=${encodeURIComponent(file.name)}`, { method: 'POST', file }); }
      catch (e) { toast(e.message, 'error'); }
      setBusy((n) => n - 1);
    }
  };

  const groups = useMemo(() => {
    const map = new Map();
    list.forEach((t) => { const k = isService(t) ? 'all' : t.division ?? 'none'; map.set(k, [...(map.get(k) || []), t]); });
    return [...map.entries()].sort(([a], [b]) => (a === 'none' ? -1 : b === 'none' ? 1 : a - b));
  }, [list]);

  return (
    <section className={`branch ${over ? 'over' : ''}`} aria-label={branch.name}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files); }}>
      <header>
        <div><h2>{branch.name} <span className="count">{list.length}</span></h2><p className="quiet">{branch.note} <span className="mono">{branch.folder}</span></p></div>
        <input ref={picker} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => { send(e.target.files); e.target.value = ''; }} />
        <button type="button" className="btn" disabled={busy > 0} onClick={() => picker.current.click()}>{busy ? 'Adding…' : 'Add PDF'}</button>
      </header>
      {over && <div className="drop-hint">Drop to add to {branch.name}</div>}
      {!list.length && <p className="quiet">Nothing here yet. Add a PDF to get started.</p>}
      {groups.map(([key, items]) => (
        <div key={key} className="lib-group">
          {key !== 'all' && <div className="lib-division">{key === 'none' ? <Bullet n="?" /> : <Bullet n={key} />}<span>{items.find((t) => t.location)?.location || items.find((t) => t.client)?.client || (key === 'none' ? 'No division yet' : `Division ${key}`)}</span></div>}
          <div className="lib-cards">{items.map((t) => <TemplateCard key={t._id} t={t} fresh={fresh.includes(t._id)} />)}</div>
        </div>
      ))}
    </section>
  );
}

function TemplateCard({ t, fresh }) {
  const marks = t.fields.filter((f) => f.type === 'signature' || f.type === 'initials').length;
  return (
    <Link to={`/library/${t._id}`} className={`lib-card ${fresh ? 'fresh' : ''}`} title={t.filename}>
      <span className="thumb"><img src={serverUrl(`/pages/${t.sha256}/1`)} alt="" loading="lazy" /></span>
      <span className="lib-text">
        <strong>{t.variant}{t.year ? ` ${t.year}` : ''}</strong>
        {t.rates?.length > 0 && <span>{t.rates.slice(0, 2).map((r) => money(r.amount)).join(' / ')}</span>}
        <small>{plural(t.pageCount, 'page')}, {plural(t.fields.length, 'field')}, {marks} to sign or initial</small>
        {t.status === 'needs_review' ? <span className="tag tag-you">Needs a check</span> : fresh ? <span className="tag tag-done">Just added</span> : t.version > 1 && <small>Version {t.version}</small>}
      </span>
    </Link>
  );
}
