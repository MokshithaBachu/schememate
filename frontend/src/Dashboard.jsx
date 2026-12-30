import React, { useState, useEffect } from 'react';
import { api } from './api';
import { useTask, field, In, Btn, Err, Spin, Title, Pill, Empty, notify, fmtDate } from './ui';
const SRC = { 'user-reported': ['You reported', 'slate'], 'partner-reported': ['Partner reported via SchemeMate (not an official integration)', 'blue'], system: ['SchemeMate action', 'slate'] };
const MAIN = ['shortlisted', 'eligibility_checked', 'preparing_documents', 'ready_to_apply', 'submitted', 'under_review'];

function AppCard({ a, stages, reload }) {
  const [st, setSt] = useState(a.stage); const [note, setNote] = useState(a.notes || ''); const [date, setDate] = useState(a.submitted_date || ''); const t = useTask();
  const idx = MAIN.indexOf(a.stage); const label = id => (stages.find(s => s.id === id) || {}).label || id; const [sl, sc] = SRC[a.status_source] || SRC['user-reported'];
  const save = () => t.run(async () => { await api('/me/applications/' + a.scheme_id, { stage: st, notes: note, submitted_date: date }, 'PUT'); notify('Progress updated'); reload(); });
  return (
    <div className="card space-y-2">
      <div className="flex flex-wrap justify-between gap-2"><b>{a.scheme_name}</b><Pill tone="green">{label(a.stage)}</Pill></div>
      <div className="flex gap-1" aria-label="progress">{MAIN.map((m, i) => <div key={m} title={label(m)} className={'h-2 flex-1 rounded-full ' + (idx >= i ? 'bg-emerald-500' : 'bg-slate-200')} />)}</div>
      <p className="text-xs text-slate-500">Status source: <Pill tone={sc}>{sl}</Pill> · Official integration verification: <b>not connected</b></p>
      <div className="grid sm:grid-cols-3 gap-3 items-end">
        <label className="block text-sm font-medium text-slate-700">Stage<select className={field} value={st} onChange={e => setSt(e.target.value)}>{stages.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <In l="Submission date" type="date" value={date} onChange={e => setDate(e.target.value)} />
        <Btn loading={t.loading} onClick={save}>Update</Btn></div>
      <label className="block text-sm font-medium text-slate-700">Notes<textarea className={field} rows="2" maxLength="1000" value={note} onChange={e => setNote(e.target.value)} /></label>
      <Err e={t.error} />
      <details><summary className="text-sm cursor-pointer">History ({a.history.length})</summary><ul className="text-xs text-slate-600 mt-1 space-y-1">{[...a.history].reverse().map((h, i) => <li key={i}>{fmtDate(h.at)} · <b>{h.kind === 'communication' ? 'Message' : label(h.stage)}</b> · {(SRC[h.source] || [h.source])[0]}{h.note ? ': ' + h.note : ''}</li>)}</ul></details>
    </div>);
}

export default function Dashboard({ go }) {
  const [d, setD] = useState(null); const [saved, setSaved] = useState([]); const [reqs, setReqs] = useState([]); const [apps, setApps] = useState({ stages: [], applications: [] }); const [notes, setNotes] = useState([]); const [ups, setUps] = useState([]);
  const t = useTask();
  const load = () => t.run(async () => { setD(await api('/me/dashboard')); setSaved(await api('/me/saved')); setReqs(await api('/me/requests')); setApps(await api('/me/applications')); setNotes(await api('/me/notifications')); setUps(await api('/me/updates')); });
  useEffect(() => { load(); }, []);
  const act = (fn, msg) => t.run(async () => { await fn(); notify(msg); await load(); });
  if (!d) return <div><Spin show={t.loading} /><Err e={t.error} /></div>;
  const tile = (n, l, tab) => <button onClick={() => tab && go(tab)} className="card text-center hover:shadow-lg"><div className="text-2xl font-extrabold text-emerald-700">{n}</div><div className="text-xs text-slate-500">{l}</div></button>;
  return (
    <div className="space-y-4">
      <div className="card"><Title icon="👋" t={'Welcome, ' + d.name} sub="Your journey: Passport → Eligibility → Gaps → Partners → Share → Apply → Track." />
        {!d.profile_complete && <div className="bg-amber-50 border border-amber-200 rounded-xl p-2 text-sm">Your Scheme Passport is {d.profile_percent}% complete. <button className="underline font-semibold" onClick={() => go('Passport')}>Complete it</button> to check eligibility.</div>}
        {d.profile_complete && <Btn onClick={() => go('MyEligibility')}>Check My Eligibility</Btn>}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{tile(d.profile_percent + '%', 'Passport', 'Passport')}{tile(d.saved, 'Saved schemes', 'Schemes')}{tile(d.applications, 'Applications', null)}{tile(d.requests, 'Partner requests', null)}</div>
      <Err e={t.error} />
      <section className="space-y-2"><h3 className="font-bold text-slate-800">⭐ Saved schemes</h3>
        {!saved.length && <Empty icon="⭐" t="No saved schemes yet">Save schemes from the directory or your eligibility results.</Empty>}
        {saved.map(s => <div key={s.scheme_id} className="card flex flex-wrap justify-between gap-2 items-center"><div><b>{s.name}</b><p className="text-xs text-slate-500">{s.docs_available.length} documents marked ready · {s.last_verified ? 'verified ' + fmtDate(s.last_verified) : 'not yet verified'}</p></div>
          <div className="flex gap-2"><Btn kind="ghost" className="!py-1" onClick={() => go('MyEligibility')}>Gap analysis</Btn><Btn kind="danger" className="!py-1" onClick={() => act(() => api('/me/saved/' + s.scheme_id, undefined, 'DELETE'), 'Removed')}>Remove</Btn></div></div>)}</section>
      <section className="space-y-2"><h3 className="font-bold text-slate-800">🧭 Application journey</h3>
        {!apps.applications.length && <Empty icon="🧭" t="No applications tracked">Saving a scheme starts tracking at "Scheme shortlisted".</Empty>}
        {apps.applications.map(a => <AppCard key={a.id + a.updated_at} a={a} stages={apps.stages} reload={load} />)}
        <p className="text-xs text-slate-500">Stages are updated by you (or recorded when a partner replies). SchemeMate has no official integration, so statuses are not verified by any government portal or lender system.</p></section>
      <section className="space-y-2"><h3 className="font-bold text-slate-800">🏦 Partner requests and sharing consent</h3>
        {!reqs.length && <Empty icon="🏦" t="No requests yet">After checking eligibility, use "Find Suitable Partners" to share your passport with consent.</Empty>}
        {reqs.map(r => <div key={r.id} className="card text-sm space-y-1"><div className="flex flex-wrap justify-between gap-2"><b>{r.partner_name} · {r.scheme_name}</b><Pill tone={r.status === 'withdrawn' ? 'slate' : 'blue'}>{r.status.replace('_', ' ')}</Pill></div>
          <p className="text-slate-600">Sharing: {r.status === 'withdrawn' ? 'withdrawn' : r.shared_fields.join(', ')} · consent {r.consent_status}</p>
          {r.responses.map((x, i) => <p key={i} className="bg-sky-50 rounded-xl p-2">Partner reply ({x.status.replace('_', ' ')}): {x.message || '-'} <span className="text-xs text-slate-500">({fmtDate(x.at)})</span></p>)}
          {r.status !== 'withdrawn' && <div className="flex flex-wrap gap-2"><Btn kind="ghost" className="!py-1" onClick={() => act(() => api('/me/requests/' + r.id + '/withdraw', {}), 'Request withdrawn')}>Withdraw request</Btn><Btn kind="danger" className="!py-1" onClick={() => act(() => api('/me/consents/' + r.consent_id + '/withdraw', {}), 'Sharing consent withdrawn')}>Withdraw sharing consent</Btn></div>}</div>)}</section>
      <section className="space-y-2"><h3 className="font-bold text-slate-800">🔔 Notifications {d.unread > 0 && <Pill tone="amber">{d.unread} new</Pill>}</h3>
        {!notes.length && <p className="text-sm text-slate-500">No notifications.</p>}
        {notes.slice(0, 8).map(n => <p key={n.id} className={'text-sm card !p-2 ' + (n.read ? '' : 'border-amber-300')}>{n.text} <span className="text-xs text-slate-500">{fmtDate(n.created_at)}</span></p>)}
        {d.unread > 0 && <Btn kind="ghost" className="!py-1" onClick={() => act(() => api('/me/notifications/read', {}), 'Marked as read')}>Mark all read</Btn>}</section>
      {ups.length > 0 && <section className="space-y-2"><h3 className="font-bold text-slate-800">🔄 Updates to your saved schemes</h3>{ups.slice(0, 5).map(u => <p key={u.id} className="text-sm card !p-2"><b>{u.scheme_name}</b> ({u.date}): {u.changes.length ? u.changes.map(c => c.field).join(', ') : 'Re-verified against official source'}</p>)}<button className="underline text-sm" onClick={() => go('Updates')}>See before/after details →</button></section>}
    </div>);
}
