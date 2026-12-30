import React, { useState, useEffect } from 'react';
import { api } from './api';
import { useTask, In, Btn, Err, Spin, Title, Pill, Empty, notify, field, fmtDate } from './ui';
function Partners() {
  const [list, setList] = useState(null); const [status, setStatus] = useState('pending'); const [note, setNote] = useState({}); const t = useTask();
  const load = () => t.run(async () => setList(await api('/admin/partners?status=' + status)));
  useEffect(() => { load(); }, [status]);
  const decide = (pid, decision) => t.run(async () => { await api('/admin/partners/' + pid + '/decision', { decision, note: note[pid] || '' }); notify('Partner ' + decision + 'd'); setList(await api('/admin/partners?status=' + status)); });
  return (
    <div className="space-y-3"><div className="flex gap-2">{['pending', 'approved', 'rejected'].map(k => <button key={k} onClick={() => setStatus(k)} className={'px-3 py-1 rounded-full border text-sm ' + (status === k ? 'bg-emerald-700 text-white' : 'bg-white')}>{k}</button>)}</div>
      <Spin show={t.loading} /><Err e={t.error} />{list && !list.length && <Empty t={'No ' + status + ' partners'}>Registered institutions appear here.</Empty>}
      {list && list.map(p => <div key={p.pid} className="card text-sm space-y-1"><div className="flex flex-wrap justify-between gap-2"><b>{p.name} ({p.type})</b><Pill tone="amber">{p.status}</Pill></div>
        <p>{p.district}, {p.state} · {p.contact_email} {p.contact_phone} · account: {p.owner_email}</p>{p.website && <a className="text-sky-700 underline" href={p.website} target="_blank" rel="noreferrer">{p.website} ↗</a>}
        <p>Schemes: {(p.schemes || []).join(', ') || '-'}</p><div><b>Verification references (check against official sources before approving):</b><ul className="list-disc ml-5">{(p.verification_docs || []).map((d, i) => <li key={i}>{d.label}: {d.reference}</li>)}</ul></div>
        <input className={field} placeholder="Review note (shown to the partner)" value={note[p.pid] || ''} onChange={e => setNote({ ...note, [p.pid]: e.target.value })} />
        <div className="flex gap-2"><Btn onClick={() => decide(p.pid, 'approve')}>Approve</Btn><Btn kind="danger" onClick={() => decide(p.pid, 'reject')}>Reject</Btn></div></div>)}</div>);
}
function SchemeEditor() {
  const [all, setAll] = useState([]); const [id, setId] = useState(''); const [f, setF] = useState(null); const [res, setRes] = useState(null); const t = useTask();
  useEffect(() => { t.run(async () => setAll(await api('/schemes'))); }, []);
  const pick = sid => { setId(sid); setRes(null); const s = all.find(x => x.id === sid); setF(s ? { name: s.name, summary: s.summary, source: s.source, application_period: s.application_period || '', documents: s.documents.join('\n'), rules: JSON.stringify(s.rules, null, 1), note: '', mark: false } : null); };
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const save = () => t.run(async () => {
    let rules; try { rules = JSON.parse(f.rules); } catch (e) { throw new Error('Rules must be valid JSON.'); }
    const r = await api('/admin/schemes/' + id, { name: f.name, summary: f.summary, source: f.source, application_period: f.application_period, documents: f.documents.split('\n').map(x => x.trim()).filter(Boolean), rules, note: f.note, mark_verified: f.mark }, 'PUT');
    setRes(r.changes); notify('Scheme updated and history recorded'); const a = await api('/schemes'); setAll(a); const s = a.find(x => x.id === id); setF({ ...f, note: '', mark: false, rules: JSON.stringify(s.rules, null, 1) });
  });
  return (
    <div className="card space-y-3"><Title icon="📝" t="Manage scheme information" sub="Only record changes confirmed by an official source or notice. Every save is logged as an update with before/after and notifies users who saved the scheme." />
      <Err e={t.error} /><label className="block text-sm font-medium">Scheme<select className={field} value={id} onChange={e => pick(e.target.value)}><option value="">Select</option>{all.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      {f && <><In l="Name" value={f.name} onChange={set('name')} /><label className="block text-sm font-medium">Summary (benefits, loan limits)<textarea className={field} rows="3" value={f.summary} onChange={set('summary')} /></label>
        <In l="Official source URL" value={f.source} onChange={set('source')} /><In l="Application period (leave empty if not announced)" value={f.application_period} onChange={set('application_period')} />
        <label className="block text-sm font-medium">Documents (one per line)<textarea className={field} rows="4" value={f.documents} onChange={set('documents')} /></label>
        <label className="block text-sm font-medium">Eligibility rules (JSON: field, op, value, label)<textarea className={field + ' font-mono text-xs'} rows="8" value={f.rules} onChange={set('rules')} /></label>
        <In l="Basis for this change (official notice / page) *" value={f.note} onChange={set('note')} />
        <label className="block text-sm"><input type="checkbox" className="mr-2" checked={f.mark} onChange={e => setF({ ...f, mark: e.target.checked })} />I verified this scheme against the official source today (sets the last-verified date)</label>
        <Btn loading={t.loading} onClick={save}>Save and log update</Btn></>}
      {res && <div className="text-sm"><b>{res.length ? 'Recorded changes:' : 'Verification recorded (no content changes).'}</b>{res.map((c, i) => <p key={i}>• {c.field}</p>)}</div>}
    </div>);
}
export default function Admin() {
  const [tab, setTab] = useState('Partners'); const [o, setO] = useState(null);
  useEffect(() => { api('/admin/overview').then(setO).catch(() => {}); }, [tab]);
  return <div className="space-y-3">
    {o && <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{[['Pending partners', o.partners.pending], ['Approved partners', o.partners.approved], ['Schemes', o.schemes], ['Updates logged', o.updates]].map(([l, n]) => <div key={l} className="card text-center"><div className="text-2xl font-extrabold text-emerald-700">{n}</div><div className="text-xs text-slate-500">{l}</div></div>)}</div>}
    <div className="flex gap-2">{['Partners', 'Schemes'].map(k => <button key={k} onClick={() => setTab(k)} className={'px-4 py-1.5 rounded-full border text-sm font-semibold ' + (tab === k ? 'bg-emerald-700 text-white' : 'bg-white')}>{k === 'Partners' ? 'Partner approvals' : 'Scheme updates'}</button>)}</div>{tab === 'Partners' ? <Partners /> : <SchemeEditor />}</div>;
}
