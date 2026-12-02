import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import TermsForm, { openTerms } from '../components/TermsForm';
import { Bullet, Dialog, Loading, Notice, RouteLine, StatusTag, copyText, stopsFor, useTitle, useToast } from '../components/ui';
import { api, dateTime, docTitle, isEmpty, isMark, isService, linksAreLocal, longDate, money, printValue, serverUrl, signingLink, signingOrder, stillWrong, useLive, useResource } from '../lib/api';

const DOC_STATUS = { awaiting_contractor: ['With contractor', 'tag-wait'], awaiting_countersign: ['Needs countersigning', 'tag-you'], completed: ['Complete', 'tag-done'] };

export default function ContractDetail() {
  const { id } = useParams();
  const toast = useToast();
  const { data: c, error, reload, setData } = useResource(`/contracts/${id}`);
  useLive('contracts', (m) => m.id === id && reload());
  useTitle(c ? c.contractor.company : 'Contract');
  const [editing, setEditing] = useState(null);
  const [voiding, setVoiding] = useState(false);

  if (!c) return <Loading error={error} retry={reload} />;
  const link = signingLink(c.token);
  const first = c.contractor.signerName.split(' ')[0];
  const unsigned = c.documents.filter((d) => !d.contractor?.signedAt);
  const mail = `mailto:${encodeURIComponent(c.contractor.email || '')}?subject=${encodeURIComponent(`Big Star Transit contract ${c.number}`)}&body=${encodeURIComponent(`Hello ${first},\n\nYour Big Star Transit contract is ready to sign. Please sign ${signingOrder(unsigned)}:\n\n${link}\n\nThank you,\nBig Star Transit`)}`;
  const copy = async () => toast((await copyText(link)) ? 'Signing link copied.' : 'Copy did not work. Select the link and copy it.');

  return (
    <div className="page-wrap">
      <nav className="crumbs"><Link to="/">Contracts</Link></nav>
      <div className="page-head">
        <div><h1>{c.contractor.company}</h1><p className="quiet"><span className="mono">{c.number}</span>, effective {longDate(c.effectiveDate)}</p></div>
        <StatusTag status={c.status} />
      </div>

      <div className="card route-card"><RouteLine stops={stopsFor(c)} /></div>

      {c.status === 'awaiting_contractor' && (
        <section className="card next-step">
          <div><h2>Send this link to {c.contractor.signerName}</h2><p className="quiet">Anyone with the link can open and sign, so send it only to them.</p></div>
          <div className="copy-row">
            <input readOnly value={link} aria-label="Signing link" onFocus={(e) => e.target.select()} />
            <button type="button" className="btn primary" onClick={copy}>Copy link</button>
            <a className="btn" href={mail}>Write email</a>
            <a className="btn" href={link} target="_blank" rel="noreferrer">Open</a>
          </div>
          {linksAreLocal && <Notice kind="warn">This link works only on this computer. Open the contract on the public site to get the link to send.</Notice>}
        </section>
      )}
      {c.documents.some((d) => d.status === 'awaiting_countersign') && c.status !== 'voided' && (
        <section className="card next-step you">
          <div><h2>{c.status === 'awaiting_countersign' ? `${first} has signed. Your turn.` : `${first} has signed the first document`}</h2><p className="quiet">Countersign to complete {c.documents.filter((d) => d.status === 'awaiting_countersign').map(docTitle).join(' and ')}.</p></div>
          <Link className="btn sign big" to={`/contracts/${id}/countersign`}>Countersign</Link>
        </section>
      )}

      <div className="detail-cols">
        <div className="docs">
          {c.documents.map((d) => <DocumentCard key={d._id} d={d} contract={c} onEdit={() => setEditing(d)} />)}
          {c.status !== 'voided' && <Link className="btn" to={`/new?add=${id}`}>{c.documents.every(isService) ? 'Add a Schedule A' : 'Add another division'}</Link>}
        </div>
        <aside>
          <section className="card">
            <h2>Contractor</h2>
            <dl className="facts">
              <dt>Signer</dt><dd>{c.contractor.signerName}{c.contractor.title && `, ${c.contractor.title}`}</dd>
              <dt>Email</dt><dd>{c.contractor.email}</dd>
              {c.contractor.phone && <><dt>Phone</dt><dd>{c.contractor.phone}</dd></>}
            </dl>
            {c.adopted?.signature?.image && (
              <div className="adopted"><img src={c.adopted.signature.image} alt="Adopted signature" /><img src={c.adopted.initials.image} alt="Adopted initials" /></div>
            )}
          </section>
          <section className="card">
            <h2>Activity</h2>
            <ol className="activity">{[...c.events].reverse().map((e, i) => <li key={i}><p>{e.detail}</p><small>{e.actor}, {dateTime(e.at)}</small></li>)}</ol>
          </section>
          {!['completed', 'voided'].includes(c.status) && <button type="button" className="link danger" onClick={() => setVoiding(true)}>Void this contract</button>}
        </aside>
      </div>

      {editing && <EditTerms doc={editing} contractId={id} onClose={() => setEditing(null)} onSaved={(next) => { setData(next); setEditing(null); toast('Terms saved.'); }} />}
      {voiding && (
        <Dialog title="Void this contract?" onClose={() => setVoiding(false)}>
          <p>The signing link stops working. The record stays in the database.</p>
          <footer className="dialog-foot">
            <button type="button" className="btn" onClick={() => setVoiding(false)}>Keep it</button>
            <button type="button" className="btn danger" onClick={async () => { try { setData(await api(`/contracts/${id}/void`, { method: 'POST', body: {} })); toast('Contract voided.'); } catch (e) { toast(e.message, 'error'); } setVoiding(false); }}>Void contract</button>
          </footer>
        </Dialog>
      )}
    </div>
  );
}

function DocumentCard({ d, contract, onEdit }) {
  const [raw, setRaw] = useState(false);
  const [label, tone] = DOC_STATUS[d.status];
  const plain = d.fields.filter((f) => f.fillBy === 'staff' && !f.source && !/^incentives\./.test(f.key) && !isMark(f) && !isEmpty(d.values[f.id]));
  const incentives = d.data?.incentives || [];
  const time = (v) => printValue({ type: 'time' }, v);
  return (
    <section className="card doc">
      <header>
        {!isService(d) && <Bullet n={d.division} size="lg" />}
        <div className="grow"><h2>{isService(d) ? 'Service Agreement' : `Schedule A${d.location ? `, ${d.location}` : ''}`}</h2><small>{d.variant}{d.year ? ` ${d.year}` : ''}, {d.pageCount} pages</small></div>
        <span className={`tag ${tone}`}>{label}</span>
      </header>

      {d.rates.length > 0 && <div className="rates">{d.rates.slice(0, 8).map((r) => <div key={r.label}><b>{money(r.amount)}</b><span>{r.label}</span></div>)}</div>}

      <dl className="facts wide">
        {plain.map((f) => <div key={f.id}><dt>{f.label}</dt><dd>{f.type === 'money' ? money(d.values[f.id]) : printValue(f, d.values[f.id])} {f.type !== 'money' && f.unit}</dd></div>)}
        {d.contractor?.signedAt && <div><dt>Contractor signed</dt><dd>{d.contractor.name}, {dateTime(d.contractor.signedAt)}</dd></div>}
        {d.countersigner?.signedAt && <div><dt>{d.countersigner.signature ? 'Countersigned' : 'Approved'}</dt><dd>{d.countersigner.name}, {dateTime(d.countersigner.signedAt)}</dd></div>}
      </dl>

      {incentives.length > 0 && (
        <div className="table-wrap"><table className="table mini">
          <thead><tr><th>Incentive</th><th>Days</th><th>Hours</th></tr></thead>
          <tbody>{incentives.map((x, i) => <tr key={i}><td>{x.number}</td><td>{x.days?.join(', ')}</td><td>{x.start && `${time(x.start)} to ${time(x.end)}`}{x.start_2 && `, ${time(x.start_2)} to ${time(x.end_2)}`}</td></tr>)}</tbody>
        </table></div>
      )}

      <footer>
        <a className="btn" href={serverUrl(`/contracts/${contract._id}/documents/${d._id}/pdf`)} target="_blank" rel="noreferrer">{d.status === 'completed' ? 'Open signed PDF' : 'Open PDF'}</a>
        {d.status === 'awaiting_contractor' && contract.status !== 'voided' && openTerms(d.fields).length > 0 && <button type="button" className="btn" onClick={onEdit}>Edit terms</button>}
        <button type="button" className="link" aria-expanded={raw} onClick={() => setRaw(!raw)}>{raw ? 'Hide database record' : 'Show database record'}</button>
      </footer>
      {raw && <pre className="record">{JSON.stringify(d.data, null, 2)}</pre>}
      {d.executedSha256 && <p className="fingerprint">Signed copy fingerprint <span className="mono">{d.executedSha256}</span></p>}
    </section>
  );
}

function EditTerms({ doc, contractId, onClose, onSaved }) {
  const open = openTerms(doc.fields);
  const [values, setValues] = useState(() => Object.fromEntries(open.map((f) => [f.id, doc.values[f.id]]).filter(([, v]) => !isEmpty(v))));
  const [error, setError] = useState(null);
  const save = async () => {
    try {
      // Cleared answers are sent as null so the server removes them.
      const body = { values: Object.fromEntries(open.map((f) => [f.id, values[f.id] ?? null])) };
      onSaved(await api(`/contracts/${contractId}/documents/${doc._id}`, { method: 'PATCH', body }));
    } catch (e) { setError(e); }
  };
  return (
    <Dialog wide title={`Terms for ${docTitle(doc)}`} onClose={onClose}>
      <TermsForm fields={doc.fields} values={values} onChange={(next) => { setError((e) => stillWrong(e, values, next)); setValues(next); }} invalid={error?.fields || []} />
      <Notice>{error?.message}</Notice>
      <footer className="dialog-foot"><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" onClick={save}>Save terms</button></footer>
    </Dialog>
  );
}
