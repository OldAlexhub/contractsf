import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import SigningWorkspace from '../components/SigningWorkspace';
import SignatureStudio from '../components/SignatureStudio';
import { Loading, useTitle, useToast } from '../components/ui';
import { api, docTitle, isEmpty, isMark, today, useResource } from '../lib/api';

// The Big Star signer's name and signature stay in this browser, ready for the next contract.
const KEY = 'bigstar.signer';
const remembered = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export default function Countersign() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: contract, error, reload, setData } = useResource(`/contracts/${id}`);
  const [me, setMe] = useState(remembered);
  const [ready, setReady] = useState(false);
  const [studio, setStudio] = useState(false);
  useTitle(contract ? `Countersign ${contract.number}` : 'Countersign');

  if (!contract) return <Loading error={error} retry={reload} />;
  const queue = contract.documents.filter((d) => d.status === 'awaiting_countersign');
  const doc = queue[0];
  const keep = (next) => {
    setMe(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window */ }
  };

  const bar = (
    <header className="signbar">
      <Link to={`/contracts/${id}`} className="btn">Back</Link>
      <div className="signbar-title"><strong>{doc ? docTitle(doc) : contract.number}</strong><small>{contract.contractor.company}, {contract.number}</small></div>
      <span className="grow" />
      {ready && me.signature && <button type="button" className="btn small" onClick={() => setStudio(true)}>Change signature</button>}
    </header>
  );

  if (!doc || contract.status === 'voided') {
    return (
      <div className="fullscreen">{bar}
        <div className="blank">
          <h2>Nothing to countersign</h2>
          <p>Either the contractor has not signed yet, or everything is already complete.</p>
          <Link className="btn" to={`/contracts/${id}`}>Open the contract</Link>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="fullscreen">{bar}
        <form className="card narrow" onSubmit={(e) => { e.preventDefault(); keep(me); setReady(true); }}>
          <h1>Who is signing for Big Star?</h1>
          <p className="quiet">Your name and title are printed beside your signature. They stay on this computer for next time.</p>
          <label className="field"><span>Full name</span><input required value={me.name || ''} autoComplete="name" onChange={(e) => setMe({ ...me, name: e.target.value, signature: undefined, initials: undefined })} /></label>
          <label className="field"><span>Title</span><input required value={me.title || ''} autoComplete="organization-title" onChange={(e) => setMe({ ...me, title: e.target.value })} /></label>
          <button className="btn primary big">Continue</button>
        </form>
      </div>
    );
  }

  const finish = async (answers) => {
    const fields = Object.fromEntries(doc.fields.map((f) => [f.id, f]));
    const placed = Object.keys(answers).filter((k) => isMark(fields[k]) && !isEmpty(answers[k]));
    const values = Object.fromEntries(Object.entries(answers).filter(([k]) => !isMark(fields[k])));
    const next = await api(`/contracts/${id}/documents/${doc._id}/countersign`, {
      method: 'POST',
      body: { signer: { name: me.name, title: me.title }, signature: me.signature, initials: me.initials, placed, values },
    });
    toast(next.status === 'completed' ? `${next.number} is complete.` : `${docTitle(doc)} is complete.`);
    if (next.documents.some((d) => d.status === 'awaiting_countersign')) setData(next);
    else navigate(`/contracts/${id}`);
  };
  const hasSignature = doc.fields.some((f) => f.fillBy === 'countersigner' && f.type === 'signature');

  return (
    <div className="fullscreen">
      {bar}
      <SigningWorkspace
        key={doc._id} doc={doc} party="countersigner"
        adopted={me.signature ? { signature: me.signature, initials: me.initials } : null}
        known={{ 'countersigner.name': me.name, 'countersigner.title': me.title, 'countersigner.date': today() }}
        marks={{ contractor: doc.contractor }} onNeedSignature={() => setStudio(true)} onFinish={finish}
        finishLabel={hasSignature ? 'Finish countersigning' : 'Approve and complete'}
        intro={!hasSignature ? 'Check the terms, then approve. Review initials are optional.' : queue.length > 1 ? `${queue.length} documents to countersign. This one is first.` : 'Check the document, then sign.'}
      />
      {studio && <SignatureStudio name={me.name} onClose={() => setStudio(false)} onAdopt={async (m) => { keep({ ...me, ...m }); setStudio(false); }} />}
    </div>
  );
}
