import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import DocViewer from '../components/DocViewer';
import TermsForm, { openTerms } from '../components/TermsForm';
import { Bullet, Loading, Notice, useTitle, useToast } from '../components/ui';
import { api, isService, money, stillWrong, today, useLive, useResource, withKnown } from '../lib/api';

/** Rates most worth showing on a chip, shortened. */
const rateLine = (t) => (t.rates?.length ? t.rates.slice(0, 3).map((r) => `${r.label.replace(/ per hour online.*$/i, ' per hour')} ${money(r.amount)}`).join(', ') : 'Rates are filled in on each contract');

const SENDING = [
  ['both', 'Both documents', 'Service agreement, then Schedule A'],
  ['agreement', 'Service agreement', 'Sent alone'],
  ['schedule', 'Schedule A', 'Sent alone'],
];

export default function NewContract() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const addTo = params.get('add'); // adding another division to an existing contract
  const { data: existing } = useResource(addTo ? `/contracts/${addTo}` : null);
  const { data: templates, error: loadError, reload } = useResource('/templates');
  useLive('templates', reload);
  useTitle(addTo ? 'Add a division' : 'New contract');

  const viewer = useRef(null);
  const [sending, setSending] = useState('both');
  const [division, setDivision] = useState(null);
  const [scheduleId, setScheduleId] = useState(null);
  const [agreementId, setAgreementId] = useState(null);
  const [person, setPerson] = useState({ company: '', signerName: '', title: '', email: '', phone: '' });
  const [effectiveDate, setEffectiveDate] = useState(today());
  const [values, setValues] = useState({});
  const [focus, setFocus] = useState(null);
  const [shown, setShown] = useState('schedule');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const ready = useMemo(() => (templates || []).filter((t) => t.status === 'ready'), [templates]);
  const agreements = ready.filter(isService);
  const schedules = ready.filter((t) => !isService(t));
  const divisions = useMemo(() => {
    const map = new Map();
    schedules.forEach((t) => { const d = map.get(t.division) || { n: t.division, place: null, count: 0 }; d.count++; d.place ||= t.location || t.client; map.set(t.division, d); });
    return [...map.values()].sort((a, b) => a.n - b.n);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates]);

  const options = schedules.filter((t) => t.division === division);
  const schedule = schedules.find((t) => t._id === scheduleId);
  const matched = schedule && (agreements.find((t) => t.agreementType === schedule.agreementType) || agreements[0]);
  const withAgreement = !addTo && sending !== 'schedule';
  const withSchedule = Boolean(addTo) || sending !== 'agreement';
  // With no Schedule A to match, the agreement is theirs to choose.
  const agreement = agreements.find((t) => t._id === agreementId) || (withSchedule ? matched : agreements.length === 1 ? agreements[0] : null);
  const main = withSchedule ? schedule : agreement; // the document whose terms are filled in here
  const party = existing ? existing.contractor : person;
  const date = existing ? existing.effectiveDate : effectiveDate;
  const known = { 'contract.effectiveDate': date, 'contractor.company': party.company };
  const preview = withAgreement && withSchedule && shown === 'agreement' && agreement ? agreement : main;

  const chooseSending = (what) => {
    // Answers belong to one document, so they go when that document changes.
    if ((what === 'agreement') === withSchedule) { setValues({}); setAgreementId(null); }
    setSending(what);
    setError(null);
    setShown('schedule');
    setFocus(null);
  };
  const chooseAgreement = (id) => { setAgreementId(id); setShown('agreement'); if (!withSchedule) { setValues({}); setError(null); setFocus(null); } };
  const chooseDivision = (n) => {
    setDivision(n);
    const only = schedules.filter((t) => t.division === n);
    chooseSchedule(only.length === 1 ? only[0]._id : null);
  };
  const chooseSchedule = (id) => { setScheduleId(id); setAgreementId(null); setValues({}); setError(null); setShown('schedule'); setFocus(null); };

  useEffect(() => { viewer.current?.showTop(); }, [preview?._id]);

  const submit = async (e) => {
    e.preventDefault();
    if (!main) return;
    setBusy(true);
    setError(null);
    try {
      const contract = addTo
        ? await api(`/contracts/${addTo}/schedules`, { method: 'POST', body: { templateId: schedule._id, values } })
        : await api('/contracts', { method: 'POST', body: {
          contractor: person, effectiveDate,
          ...(withAgreement && { serviceAgreement: { templateId: agreement._id, values: withSchedule ? undefined : values } }),
          ...(withSchedule && { schedule: { templateId: schedule._id, values } }),
        } });
      toast(addTo ? `Division ${schedule.division} was added to ${contract.number}.` : `${contract.number} is ready to send.`);
      navigate(`/contracts/${contract._id}`);
    } catch (err) {
      setError(err);
      setBusy(false);
      const first = err.fields?.[0];
      if (first) { setShown('schedule'); setFocus(first); requestAnimationFrame(() => viewer.current?.showField(first)); }
    }
  };

  if (!templates || (addTo && !existing)) return <Loading error={loadError} retry={reload} />;
  const text = (key, label, props = {}) => (
    <label className="field"><span>{label}{!props.required && <em> optional</em>}</span><input value={person[key]} onChange={(e) => setPerson({ ...person, [key]: e.target.value })} {...props} /></label>
  );

  return (
    <form className="compose" onSubmit={submit}>
      <div className="compose-form">
        <h1>{addTo ? `Add a division for ${existing.contractor.company}` : 'New contract'}</h1>

        {!addTo && (
          <section className="step">
            <h2>What are you sending?</h2>
            <div className="choices three" role="radiogroup" aria-label="What are you sending?">
              {SENDING.map(([id, name, note]) => (
                <label key={id} className={`choice ${sending === id ? 'on' : ''}`}>
                  <input type="radio" name="sending" checked={sending === id} onChange={() => chooseSending(id)} />
                  <span><strong>{name}</strong><small>{note}</small></span>
                </label>
              ))}
            </div>
          </section>
        )}

        {withSchedule && <section className="step">
          <h2>Division</h2>
          <div className="division-grid" role="radiogroup" aria-label="Division">
            {divisions.map((d) => (
              <label key={d.n} className={`division ${division === d.n ? 'on' : ''}`}>
                <input type="radio" name="division" checked={division === d.n} onChange={() => chooseDivision(d.n)} />
                <Bullet n={d.n} /><span>{d.place || `Division ${d.n}`}</span>
              </label>
            ))}
          </div>
          {!divisions.length && <p className="quiet">No Schedule A is ready yet. Add one in the library.</p>}
          {options.length > 1 && (
            <div className="choices" role="radiogroup" aria-label="Schedule A">
              {options.map((t) => (
                <label key={t._id} className={`choice ${scheduleId === t._id ? 'on' : ''}`}>
                  <input type="radio" name="schedule" checked={scheduleId === t._id} onChange={() => chooseSchedule(t._id)} />
                  <span><strong>{t.variant}{t.year ? ` ${t.year}` : ''}</strong><small>{rateLine(t)}</small></span>
                </label>
              ))}
            </div>
          )}
        </section>}

        {withAgreement && (schedule || !withSchedule) && (
          <section className="step">
            <h2>Service agreement</h2>
            <p className="quiet">{!withSchedule
              ? 'Choose Top Up Incentive if this contractor will work under a TUI Schedule A.'
              : agreement === matched
              ? `Matched to this Schedule A, which is ${schedule.agreementType === 'TUI' ? 'a Top Up Incentive schedule' : 'a standard schedule'}. The contractor signs this first.`
              : 'You chose a different agreement from the one that matches this Schedule A.'}</p>
            <div className="choices" role="radiogroup" aria-label="Service agreement">
              {agreements.map((t) => (
                <label key={t._id} className={`choice ${agreement?._id === t._id ? 'on' : ''}`}>
                  <input type="radio" name="agreement" checked={agreement?._id === t._id} onChange={() => chooseAgreement(t._id)} />
                  <span><strong>{t.variant}{t.year ? ` ${t.year}` : ''}</strong><small>{t.pageCount} pages</small></span>
                </label>
              ))}
            </div>
          </section>
        )}

        {main && !addTo && (
          <section className="step">
            <h2>Contractor</h2>
            <div className="grid2">
              <div className="span2">{text('company', 'Legal business name', { required: true, autoComplete: 'off', maxLength: 120 })}</div>
              {text('signerName', 'Person signing', { required: true, autoComplete: 'off', maxLength: 120 })}
              {text('title', 'Title', { autoComplete: 'off', maxLength: 80 })}
              {text('email', 'Email', { required: true, type: 'email', autoComplete: 'off' })}
              {text('phone', 'Phone', { type: 'tel', autoComplete: 'off' })}
              <label className="field"><span>Effective date</span><input type="date" required value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} /></label>
            </div>
          </section>
        )}

        {main && (withSchedule || openTerms(main.fields).length > 0) && (
          <section className="step">
            <h2>{withSchedule ? `Division ${main.division} terms` : 'Agreement terms'}</h2>
            <TermsForm key={main._id} fields={main.fields} values={values} onChange={(next) => { setError((e) => stillWrong(e, values, next)); setValues(next); }} invalid={error?.fields || []}
              onFocusField={(id) => { setShown('schedule'); setFocus(id); viewer.current?.showField(id); }} />
          </section>
        )}

        {main && (
          <div className="compose-foot">
            <Notice>{error?.message}</Notice>
            <button className="btn primary big" disabled={busy}>{busy ? 'Saving…' : addTo ? `Add division ${schedule.division}` : 'Create contract'}</button>
          </div>
        )}
      </div>

      <div className="compose-preview">
        {preview ? (
          <>
            {withAgreement && withSchedule && (
              <div className="segmented" role="tablist" aria-label="Preview">
                <button type="button" role="tab" aria-selected={preview === agreement} onClick={() => setShown('agreement')}>Service agreement</button>
                <button type="button" role="tab" aria-selected={preview === schedule} onClick={() => setShown('schedule')}>Schedule A</button>
              </div>
            )}
            <DocViewer ref={viewer} key={preview._id} sha={preview.sha256} pageCount={preview.pageCount} pageSizes={preview.pageSizes} fields={preview.fields}
              values={withKnown(preview.fields, preview === main ? values : {}, 'staff', known)} activeId={focus} label={`Preview of ${preview.filename}`} />
          </>
        ) : <div className="preview-empty"><p>{withSchedule ? 'Choose a division and its Schedule A appears here.' : 'Choose a service agreement and it appears here.'} What you type is written onto the page as you go.</p></div>}
      </div>
    </form>
  );
}
