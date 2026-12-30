import React, { useState, useEffect } from 'react';
import { api } from './api';
import { useTask, Err, Spin, Title, Pill, Empty, fmtDate, field } from './ui';
export default function Updates({ user }) {
  const [schemes, setSchemes] = useState([]); const [ups, setUps] = useState([]); const [sid, setSid] = useState(''); const [mine, setMine] = useState(false); const t = useTask();
  useEffect(() => { t.run(async () => { setSchemes(await api('/schemes')); setUps(await api(mine && user ? '/me/updates' : '/updates' + (sid ? '?scheme=' + sid : ''))); }); }, [sid, mine, user]);
  const kind = { eligibility: 'Eligibility', benefits: 'Assistance / limits', documents: 'Documents', application_period: 'Application period', other: 'Other' };
  return (
    <div className="space-y-3">
      <div className="card space-y-3"><Title icon="🔄" t="Scheme change tracker" sub="Changes are recorded by SchemeMate admins from official sources. Nothing here is auto-detected, and no updates are invented. If a scheme has no entry, no change has been recorded." />
        <div className="flex flex-wrap gap-3 items-center"><select className={field + ' mt-0 w-auto'} value={sid} onChange={e => setSid(e.target.value)} aria-label="Scheme"><option value="">All schemes</option>{schemes.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          {user && user.role === 'applicant' && <label className="text-sm"><input type="checkbox" className="mr-2" checked={mine} onChange={e => setMine(e.target.checked)} />Only my saved schemes</label>}</div><Spin show={t.loading} /><Err e={t.error} /></div>
      <div className="card overflow-x-auto"><table className="text-sm w-full"><thead><tr className="text-left text-slate-500"><th className="p-1">Scheme</th><th>Last verified</th><th>Application period</th><th>Source</th></tr></thead><tbody>
        {schemes.filter(s => !sid || s.id === sid).map(s => <tr key={s.id} className="border-t"><td className="p-1 font-medium">{s.name}</td><td>{s.last_verified ? <Pill tone="green">{fmtDate(s.last_verified)}</Pill> : <Pill tone="amber">Not yet verified</Pill>}</td><td>{s.application_period || 'Not recorded'}</td><td><a className="text-sky-700 underline" href={s.source} target="_blank" rel="noreferrer">Official ↗</a></td></tr>)}</tbody></table></div>
      {!t.loading && !ups.length && <Empty icon="🔄" t="No updates recorded">Admins add entries when an official source changes.</Empty>}
      {ups.map(u => <div key={u.id} className="card text-sm space-y-2"><div className="flex flex-wrap justify-between gap-2"><b>{u.scheme_name}</b><span className="text-slate-500">{fmtDate(u.date)}{u.verified_by_admin ? ' · verified against official source' : ''}</span></div>
        <p className="text-slate-600">Basis: {u.note} · <a className="text-sky-700 underline" href={u.source_url} target="_blank" rel="noreferrer">Official source ↗</a></p>
        {!u.changes.length && <p>Re-verified; no content changes.</p>}
        {u.changes.map((c, i) => <div key={i}><Pill tone="blue">{kind[c.kind] || c.kind}</Pill> <b>{c.field}</b><div className="grid sm:grid-cols-2 gap-2 mt-1"><pre className="whitespace-pre-wrap bg-red-50 rounded-xl p-2 text-xs"><b>Before</b>{'\n'}{c.before}</pre><pre className="whitespace-pre-wrap bg-green-50 rounded-xl p-2 text-xs"><b>After</b>{'\n'}{c.after}</pre></div></div>)}</div>)}
    </div>);
}
