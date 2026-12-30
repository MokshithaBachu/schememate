import React, { useState, useEffect } from 'react';
import { api } from './api';
import { useTask, In, Sel, Btn, Err, Spin, Title, Pill, Empty, STATES, notify, fmtDate, field } from './ui';
const lines = s => s.split('\n').map(x => x.trim()).filter(Boolean);
function Profile() {
  const [f, setF] = useState({ type: 'bank', schemes: [], services: '', locs: '', docs: '' }); const [sch, setSch] = useState([]); const [status, setStatus] = useState(null); const [msg, setMsg] = useState('');
  const t = useTask(), lt = useTask();
  useEffect(() => { lt.run(async () => { setSch(await api('/schemes')); const r = await api('/partner/profile'); const p = r.partner; if (p) { setStatus(p); setF({ ...p, website: p.website || '', services: (p.services || []).join(', '), locs: (p.operating_locations || []).map(l => l.district + ', ' + l.state).join('\n'), docs: (p.verification_docs || []).map(d => d.label + ' | ' + d.reference).join('\n') }); } }); }, []);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const tog = id => setF({ ...f, schemes: f.schemes.includes(id) ? f.schemes.filter(x => x !== id) : [...f.schemes, id] });
  const save = () => t.run(async () => {
    const body = { name: f.name, type: f.type, address: f.address, state: f.state, district: f.district, contact_email: f.contact_email, contact_phone: f.contact_phone, website: f.website, schemes: f.schemes,
      services: f.services.split(',').map(x => x.trim()).filter(Boolean), operating_locations: lines(f.locs).map(l => { const [district, state] = l.split(',').map(x => x.trim()); return { district, state }; }), verification_docs: lines(f.docs).map(l => { const [label, ...r] = l.split('|'); return { label: (label || '').trim(), reference: r.join('|').trim() }; }) };
    const r = await api('/partner/profile', body, 'PUT'); setStatus(r.partner); setMsg(r.message); notify('Institution profile submitted');
  });
  const fe = t.fields;
  return (
    <div className="card space-y-3"><Title icon="🏦" t="Institution profile" sub="Registration goes to a SchemeMate admin for review. You are never shown as verified until approved. Editing an approved profile sends it back for review." />
      <Spin show={lt.loading} /><Err e={lt.error} />
      {status && <Pill tone={status.status === 'approved' ? 'green' : status.status === 'rejected' ? 'red' : 'amber'}>Status: {status.status}{status.review_note ? ' (' + status.review_note + ')' : ''}</Pill>}
      <div className="grid sm:grid-cols-2 gap-3">
        <In l="Institution name *" value={f.name || ''} onChange={set('name')} error={fe.name} />
        <Sel l="Type *" opts={['bank', 'nbfc', 'mfi', 'cooperative', 'other']} value={f.type} onChange={set('type')} error={fe.type} />
        <Sel l="State (head office) *" opts={STATES} value={f.state || ''} onChange={set('state')} error={fe.state} />
        <In l="District *" value={f.district || ''} onChange={set('district')} error={fe.district} />
        <In l="Address" value={f.address || ''} onChange={set('address')} />
        <In l="Contact email *" type="email" value={f.contact_email || ''} onChange={set('contact_email')} error={fe.contact_email} />
        <In l="Contact phone" value={f.contact_phone || ''} onChange={set('contact_phone')} />
        <In l="Official website" value={f.website || ''} onChange={set('website')} error={fe.website} placeholder="https://..." />
      </div>
      <In l="Services (comma separated)" value={f.services} onChange={set('services')} placeholder="MSME loans, education loans" />
      <label className="block text-sm font-medium text-slate-700">Other operating locations (one per line: District, State)<textarea className={field} rows="2" value={f.locs} onChange={set('locs')} /></label>
      <div><p className="text-sm font-medium text-slate-700">Supported schemes</p><div className="flex flex-wrap gap-3">{sch.map(s => <label key={s.id} className="text-sm"><input type="checkbox" className="mr-1" checked={f.schemes.includes(s.id)} onChange={() => tog(s.id)} />{s.name}</label>)}</div>{fe.schemes && <span className="text-xs text-red-600">{fe.schemes}</span>}</div>
      <label className="block text-sm font-medium text-slate-700">Verification references * (one per line: Label | licence number or official page URL)<textarea className={field + (fe.verification_docs ? ' border-red-400' : '')} rows="3" value={f.docs} onChange={set('docs')} placeholder="Licence | your licence number or link" /></label>
      {fe.verification_docs && <span className="text-xs text-red-600">{fe.verification_docs}</span>}
      <p className="text-xs text-slate-500">Prototype: file uploads are not implemented; give references the admin can check on official sources.</p>
      <Btn loading={t.loading} onClick={save}>Submit for review</Btn><Err e={t.error} />{msg && <p className="text-sm text-emerald-700">{msg}</p>}
    </div>);
}
const ACTIONS = [['contacted', 'Contacted applicant'], ['need_more_info', 'Need more information'], ['invited_to_apply', 'Invite to apply'], ['declined', 'Decline'], ['viewed', 'Mark viewed']];
function Requests() {
  const [list, setList] = useState(null); const [m, setM] = useState({}); const t = useTask();
  const load = () => t.run(async () => setList(await api('/partner/requests')));
  useEffect(() => { load(); }, []);
  const respond = (id, status) => t.run(async () => { await api('/partner/requests/' + id + '/respond', { status, message: m[id] || '' }); notify('Response recorded'); setList(await api('/partner/requests')); });
  return (
    <div className="space-y-3"><Title icon="📥" t="Applicant requests" sub="You only see information the applicant explicitly agreed to share. Withdrawn requests disappear." /><Spin show={t.loading} /><Err e={t.error} />
      {list && !list.length && <Empty icon="📥" t="No requests yet">Applicants who consent to share their passport with you will appear here.</Empty>}
      {list && list.map(r => <div key={r.id} className="card text-sm space-y-2"><div className="flex flex-wrap justify-between gap-2"><b>{r.scheme_name}</b><Pill tone="blue">{r.status.replace('_', ' ')}</Pill></div>
        <ul>{r.shared_data.map(x => <li key={x.field}>{x.label}: <b>{String(x.value)}</b></li>)}</ul>{r.message && <p className="bg-slate-50 rounded-xl p-2">"{r.message}"</p>}
        {r.responses.map((x, i) => <p key={i} className="text-xs text-slate-500">You: {x.status.replace('_', ' ')} · {x.message} ({fmtDate(x.at)})</p>)}
        <textarea className={field} rows="2" placeholder="Message to the applicant" value={m[r.id] || ''} onChange={e => setM({ ...m, [r.id]: e.target.value })} />
        <div className="flex flex-wrap gap-2">{ACTIONS.map(([k, n]) => <Btn key={k} kind="ghost" className="!py-1" onClick={() => respond(r.id, k)}>{n}</Btn>)}</div></div>)}
      <p className="text-xs text-slate-500">Replies do not constitute loan approval. Do not store or reuse applicant data beyond the purpose they consented to.</p></div>);
}
export default function PartnerPortal() {
  const [tab, setTab] = useState('Profile');
  return <div className="space-y-3"><div className="flex gap-2">{['Profile', 'Requests'].map(k => <button key={k} onClick={() => setTab(k)} className={'px-4 py-1.5 rounded-full border text-sm font-semibold ' + (tab === k ? 'bg-emerald-700 text-white' : 'bg-white')}>{k}</button>)}</div>{tab === 'Profile' ? <Profile /> : <Requests />}</div>;
}
