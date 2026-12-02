import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bullet, Loading, RouteLine, StatusTag, stopsFor, useTitle } from '../components/ui';
import { ago, isService, serverUrl, useLive, useResource } from '../lib/api';

const FILTERS = [
  ['all', 'All'],
  ['awaiting_countersign', 'Needs countersigning'],
  ['awaiting_contractor', 'With contractor'],
  ['completed', 'Complete'],
];

const searchText = (c) => [
  c.number, c.contractor.company, c.contractor.signerName,
  ...c.documents.flatMap((d) => [d.division && `div ${d.division} div${d.division} division ${d.division}`, d.location, d.variant]),
].filter(Boolean).join(' ').toLowerCase();

export default function Contracts() {
  useTitle('Contracts');
  const navigate = useNavigate();
  const { data, error, reload } = useResource('/contracts');
  useLive('contracts', reload);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (data || []).filter((c) => (filter === 'all' || c.status === filter) && words.every((w) => searchText(c).includes(w)));
  }, [data, filter, q]);

  if (!data) return <Loading error={error} retry={reload} />;

  if (!data.length) {
    return (
      <div className="first-run">
        <h1>Start your first contract</h1>
        <p>Send a service agreement, a Schedule A, or both with one link. With both, the contractor signs the service agreement first, then the Schedule A for their division.</p>
        <RouteLine stops={[
          { label: 'Service Agreement', note: 'Signed first', state: 'now' },
          { label: 'Schedule A', note: 'Opens after the agreement', state: 'next' },
          { label: 'Big Star countersigns', note: 'Last stop', state: 'next' },
        ]} />
        <Link to="/new" className="btn primary big">New contract</Link>
      </div>
    );
  }

  return (
    <div className="page-wrap">
      <div className="page-head">
        <h1>Contracts</h1>
        <a className="btn" href={serverUrl('/contracts/export.csv')} download>Export data (CSV)</a>
      </div>
      <div className="toolbar">
        <div className="filters" role="group" aria-label="Filter by status">
          {FILTERS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label} <b>{id === 'all' ? data.length : data.filter((c) => c.status === id).length}</b>
            </button>
          ))}
        </div>
        <input type="search" className="search" placeholder="Search contractor, number or division" aria-label="Search contracts" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {rows.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Contractor</th><th>Division</th><th>Progress</th><th>Status</th><th>Updated</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c._id} onClick={() => navigate(`/contracts/${c._id}`)}>
                  <td>
                    <Link to={`/contracts/${c._id}`} onClick={(e) => e.stopPropagation()}><strong>{c.contractor.company}</strong></Link>
                    <small>{c.number}, {c.contractor.signerName}</small>
                  </td>
                  <td>{c.documents.every(isService) ? <span className="quiet">Agreement only</span> : <span className="bullets">{c.documents.filter((d) => !isService(d)).map((d) => <Bullet key={d._id} n={d.division} />)}</span>}</td>
                  <td><RouteLine compact stops={stopsFor(c)} /></td>
                  <td><StatusTag status={c.status} /></td>
                  <td className="nowrap quiet">{ago(c.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="blank"><h2>No contracts match</h2><button type="button" className="btn" onClick={() => { setQ(''); setFilter('all'); }}>Clear filters</button></div>
      )}
    </div>
  );
}
