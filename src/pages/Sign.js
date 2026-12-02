import { useState } from 'react';
import { useParams } from 'react-router-dom';
import logo from '../assets/bigstar-logo.png';
import SigningWorkspace from '../components/SigningWorkspace';
import SignatureStudio from '../components/SignatureStudio';
import { Bullet, Loading, Notice, RouteLine, useTitle } from '../components/ui';
import { api, docTitle, isEmpty, isService, longDate, money, plural, printValue, serverUrl, tasksFor, today, useResource, youtubeId } from '../lib/api';

const VIDEO = youtubeId(process.env.REACT_APP_INTRO_VIDEO);

/** What a contractor sees. Made for a phone first: one button, one thing at a time. */
export default function Sign() {
  const { token } = useParams();
  const { data, error, reload, setData } = useResource(`/sign/${token}`);
  const [started, setStarted] = useState(false);
  const [watched, setWatched] = useState(false);
  const [studio, setStudio] = useState(false);
  const [between, setBetween] = useState(null);
  useTitle(data ? `Contract ${data.number}` : 'Sign your contract');

  if (!data) {
    if (error) return <div className="fullscreen"><SignBar /><div className="blank"><h2>{error.status === 404 || error.status === 410 ? 'This link cannot be used' : 'This did not load'}</h2><p>{error.message}</p>{!error.status && <button type="button" className="btn" onClick={reload}>Try again</button>}</div></div>;
    return <div className="fullscreen"><SignBar /><Loading /></div>;
  }

  const doc = data.documents.find((d) => !d.contractor?.signedAt);
  const i = data.documents.indexOf(doc);
  const stops = data.documents.map((d, n) => ({ label: isService(d) ? 'Service Agreement' : `Schedule A, Div ${d.division}`, note: d.contractor?.signedAt ? 'Signed' : n === i ? 'Now' : 'Next', state: d.contractor?.signedAt ? 'done' : n === i ? 'now' : 'next' }));

  if (!doc) return <Finished data={data} token={token} />;
  // The video comes before the service agreement, and not again once they have begun signing it.
  const showVideo = VIDEO && !watched && isService(doc) && !tasksFor(doc, 'contractor').some((f) => !isEmpty(doc.values[f.id]));
  if (!started || !data.consentAt) return <Welcome data={data} token={token} doc={doc} stops={stops} videoNext={showVideo} onReady={(d) => { setData(d); setStarted(true); }} />;

  if (showVideo) {
    return (
      <div className="fullscreen"><SignBar stops={stops} />
        <div className="between video-step">
          <h1>Watch this before you sign</h1>
          {/* The referrer setting sends YouTube this site's name only, never the private link. */}
          <iframe className="video" title="Video about your contract" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin" src={`https://www.youtube-nocookie.com/embed/${VIDEO}?autoplay=1&playsinline=1&rel=0`} />
          <button type="button" className="btn primary big" onClick={() => setWatched(true)}>Continue to service agreement</button>
        </div>
      </div>
    );
  }

  if (between) {
    return (
      <div className="fullscreen"><SignBar stops={stops} />
        <div className="between">
          <span className="seal" aria-hidden="true" />
          <h1>{docTitle(between)} signed</h1>
          <p>Next is {docTitle(doc)}{doc.location ? ` for ${doc.location}` : ''}. It sets your rates and hours.</p>
          <KeyTerms doc={doc} />
          <button type="button" className="btn primary big" autoFocus onClick={() => setBetween(null)}>Open {isService(doc) ? 'agreement' : 'Schedule A'}</button>
        </div>
      </div>
    );
  }

  const finish = async () => {
    const next = await api(`/sign/${token}/documents/${doc._id}/sign`, { method: 'POST' });
    if (next.documents.some((d) => !d.contractor?.signedAt)) setBetween(doc);
    setData(next);
  };
  const c = data.contractor;
  const marks = tasksFor(doc, 'contractor').length;

  return (
    <div className="fullscreen">
      <SignBar stops={stops}>{data.adopted?.signature && <button type="button" className="btn small" onClick={() => setStudio(true)}>Change signature</button>}</SignBar>
      <SigningWorkspace key={doc._id} doc={doc} party="contractor" adopted={data.adopted?.signature ? data.adopted : null}
        known={{ 'contractor.company': c.company, 'contractor.signerName': c.signerName, 'contractor.title': c.title, 'contractor.date': today() }}
        marks={{}} onNeedSignature={() => setStudio(true)}
        onSave={(values) => api(`/sign/${token}/documents/${doc._id}`, { method: 'PATCH', body: { values } })}
        onFinish={finish} finishLabel={isService(doc) ? 'Finish service agreement' : 'Finish Schedule A'}
        intro={`Read all ${doc.pageCount} pages, then sign in ${plural(marks, 'place')}.`} />
      {studio && (
        <SignatureStudio name={c.signerName} onClose={() => setStudio(false)}
          onAdopt={async (m) => { const next = await api(`/sign/${token}/adopt`, { method: 'PUT', body: m }); setData({ ...data, adopted: next.adopted }); setStudio(false); }} />
      )}
    </div>
  );
}

const SignBar = ({ stops, children }) => (
  <header className="signbar contractor"><img src={logo} alt="Big Star Transit" />{stops && <RouteLine stops={stops} compact />}<span className="grow" />{children}</header>
);

function KeyTerms({ doc }) {
  const terms = doc.fields.filter((f) => f.fillBy === 'staff' && !f.source && !/^incentives\./.test(f.key) && !isEmpty(doc.values[f.id]));
  if (!doc.rates.length && !terms.length) return null;
  return (
    <div className="rates">
      {doc.rates.map((r) => <div key={r.label}><b>{money(r.amount)}</b><span>{r.label}</span></div>)}
      {terms.slice(0, 8).map((f) => <div key={f.id}><b>{f.type === 'money' ? money(doc.values[f.id]) : printValue(f, doc.values[f.id])}</b><span>{f.label}</span></div>)}
    </div>
  );
}

function Welcome({ data, token, doc, stops, videoNext, onReady }) {
  const [me, setMe] = useState({ signerName: data.contractor.signerName || '', title: data.contractor.title || '', email: data.contractor.email || '', phone: data.contractor.phone || '' });
  const [consent, setConsent] = useState(Boolean(data.consentAt));
  const [error, setError] = useState('');
  const locked = data.documents.some((d) => d.contractor?.signedAt);
  const set = (k) => (e) => setMe({ ...me, [k]: e.target.value });
  const go = async (e) => {
    e.preventDefault();
    setError('');
    try { onReady(await api(`/sign/${token}/details`, { method: 'PUT', body: { ...me, consent } })); } catch (err) { setError(err.message); }
  };
  return (
    <div className="fullscreen"><SignBar />
      <form className="welcome" onSubmit={go}>
        <h1>{locked ? `Welcome back, ${me.signerName.split(' ')[0]}` : `Your Big Star contract, ${me.signerName.split(' ')[0]}`}</h1>
        <p>For <strong>{data.contractor.company}</strong>, effective {longDate(data.effectiveDate)}. {locked ? `You have ${plural(data.documents.filter((d) => !d.contractor?.signedAt).length, 'document')} left to sign.` : 'You sign the service agreement first, then the Schedule A for your division.'}</p>
        <RouteLine stops={stops} />
        {data.documents.filter((d) => !isService(d) && !d.contractor?.signedAt).map((d) => (
          <div key={d._id} className="card"><div className="row start"><Bullet n={d.division} /><h2>{d.location || d.client || `Division ${d.division}`}, {d.variant}</h2></div><KeyTerms doc={d} /></div>
        ))}
        <fieldset className="card">
          <legend>Check your details</legend>
          <p className="quiet">These are printed on the contract. If the business name above is wrong, contact Big Star before signing.</p>
          <div className="grid2">
            <label className="field"><span>Full name</span><input required readOnly={locked} value={me.signerName} onChange={set('signerName')} autoComplete="name" /></label>
            <label className="field"><span>Title</span><input required value={me.title} onChange={set('title')} autoComplete="organization-title" placeholder="Owner" /></label>
            <label className="field"><span>Email</span><input required type="email" value={me.email} onChange={set('email')} autoComplete="email" /></label>
            <label className="field"><span>Phone<em> optional</em></span><input type="tel" value={me.phone} onChange={set('phone')} autoComplete="tel" /></label>
          </div>
        </fieldset>
        {!data.consentAt && <label className="check consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>I agree to sign these documents electronically, and I am authorized to sign for {data.contractor.company}.</span></label>}
        <Notice>{error}</Notice>
        <button className="btn primary big">{videoNext ? 'Continue' : `Open ${isService(doc) ? 'service agreement' : 'Schedule A'}`}</button>
      </form>
    </div>
  );
}

function Finished({ data, token }) {
  const complete = data.status === 'completed';
  return (
    <div className="fullscreen"><SignBar />
      <div className="between">
        <span className="seal" aria-hidden="true" />
        <h1>{complete ? 'Your contract is complete' : 'You have signed everything'}</h1>
        <p>{complete ? 'Both sides have signed. Keep a copy of each document.' : 'Big Star signs next. Come back to this same link any time for the final copies.'}</p>
        <ul className="finals">
          {data.documents.map((d) => (
            <li key={d._id}><span><strong>{docTitle(d)}</strong><small>{d.status === 'completed' ? 'Signed by both sides' : 'Signed by you'}</small></span>
              <a className="btn" href={serverUrl(`/sign/${token}/documents/${d._id}/pdf`)} target="_blank" rel="noreferrer">Open PDF</a></li>
          ))}
        </ul>
        <p className="quiet mono">{data.number}</p>
      </div>
    </div>
  );
}
