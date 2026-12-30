import React, { useState, useEffect } from 'react';
import { api } from './api';
import { useTask, Sel, In, Btn, Err, Spin, Title, Pill, Empty } from './ui';
export const PartnerCard = ({ p, children }) => (
  <div className="card text-sm">
    <div className="flex flex-wrap justify-between gap-2"><div><b className="text-base">{p.name}</b> <span className="text-slate-500">({p.type})</span></div>
      <Pill tone={p.sample ? 'slate' : p.status === 'approved' ? 'green' : 'amber'}>{p.sample ? 'SAMPLE / DEMO' : p.status === 'approved' ? 'Approved by admin (prototype)' : 'Pending'}</Pill></div>
    <p className="text-xs text-slate-500">{p.verification_label}</p>
    <p className="mt-1">📍 {p.district}, {p.state}{p.address && p.address !== 'Sample data' ? ' · ' + p.address : ''}</p>
    {(p.operating_locations || []).length > 0 && <p className="text-slate-600">Also operates in: {p.operating_locations.map(l => l.district + ', ' + l.state).join('; ')}</p>}
    {(p.schemes || []).length > 0 && <p className="text-slate-600">Supported schemes: {p.schemes.join(', ')}</p>}
    {(p.services || []).length > 0 && <p className="text-slate-600">Services: {p.services.join(', ')}</p>}
    <p className="text-slate-600">{p.contact_email ? '✉ ' + p.contact_email : ''} {p.contact_phone ? '☎ ' + p.contact_phone : ''} {!p.contact_email && !p.contact_phone && 'No contact details listed'}</p>
    {p.website && <a className="text-sky-700 underline" href={p.website} target="_blank" rel="noreferrer">Official website ↗</a>}
    {p.match && <p className="mt-1 text-emerald-800">{p.match.district ? '✔ Operates in your district' : p.match.state ? '✔ Operates in your state' : ''}</p>}
    {children}
  </div>);
export default function Partners({ scheme: initial, clear }) {
  const [loc, setLoc] = useState({}); const [schemes, setSchemes] = useState([]);
  const [f, setF] = useState({ state: '', district: '', type: '', scheme: initial || '', q: '' });
  const [list, setList] = useState(null); const [docs, setDocs] = useState([]);
  const lt = useTask(), dt = useTask(), st = useTask();
  useEffect(() => { lt.run(async () => { setLoc(await api('/locations')); setSchemes(await api('/schemes')); }); }, []);
  useEffect(() => { setF(x => ({ ...x, scheme: initial || '' })); }, [initial]);
  useEffect(() => { setDocs([]); if (f.scheme) dt.run(async () => setDocs(await api('/documents?scheme=' + f.scheme))); }, [f.scheme]);
  const search = () => st.run(async () => {
    const q = new URLSearchParams(); ['state', 'district', 'type', 'scheme'].forEach(k => f[k] && q.set(k, f[k]));
    setList(null); setList(await api('/partners?' + q.toString()));
  });
  const shown = list && list.filter(p => (p.name + ' ' + p.address).toLowerCase().includes(f.q.toLowerCase()));
  return (
    <div className="space-y-3">
      {f.scheme && <div className="card bg-emerald-50"><div className="flex justify-between gap-2"><b>📄 Document checklist: {(schemes.find(s => s.id === f.scheme) || {}).name || f.scheme}</b><button className="text-sm underline" onClick={() => { setF({ ...f, scheme: '' }); clear && clear(); }}>Clear scheme filter</button></div><Spin show={dt.loading} /><Err e={dt.error} />{docs.map(d => <label key={d} className="block text-sm py-0.5"><input type="checkbox" className="mr-2" />{d}</label>)}<p className="text-xs text-slate-500 mt-1">Log in and save the scheme to keep this checklist on your dashboard.</p></div>}
      <div className="card space-y-3">
        <Title icon="📍" t="Find lending partners" sub="Filter by scheme, state, district and type, then press Find partners. Leave all blank to list everything." />
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2">Records marked SAMPLE are demo placeholders. Registered institutions are "approved" only after a SchemeMate admin review (a prototype check, not an official authorization). Always confirm with the institution.</p>
        <Spin show={lt.loading} /><Err e={lt.error} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Sel l="Scheme" opts={schemes.map(s => ({ v: s.id, t: s.name }))} value={f.scheme} onChange={e => setF({ ...f, scheme: e.target.value })} />
          <Sel l="State" opts={Object.keys(loc)} value={f.state} onChange={e => setF({ ...f, state: e.target.value, district: '' })} />
          <Sel l="District" opts={loc[f.state] || []} value={f.district} onChange={e => setF({ ...f, district: e.target.value })} />
          <Sel l="Type" opts={['bank', 'nbfc', 'mfi', 'cooperative', 'other']} value={f.type} onChange={e => setF({ ...f, type: e.target.value })} />
        </div>
        <Btn loading={st.loading} onClick={search}>Find partners</Btn><Err e={st.error} />
        {list && list.length > 0 && <In l="Narrow by name or address" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} />}
      </div>
      {shown && (shown.length ? shown.map(p => <PartnerCard key={p.pid} p={p} />) : <Empty icon="🏦" t="No partners for this selection">Try fewer filters. Only approved or sample records are listed.</Empty>)}
    </div>);
}
