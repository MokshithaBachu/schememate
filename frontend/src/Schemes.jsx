import React, { useState, useEffect } from 'react';
import { api } from './api';
import { useTask, field, Btn, Err, Spin, Title, Pill, Empty, notify, fmtDate } from './ui';
export default function Schemes({ user, onPick, go }) {
  const [all, setAll] = useState([]); const [saved, setSaved] = useState(new Set());
  const [q, setQ] = useState(''); const [cat, setCat] = useState('all'); const [sort, setSort] = useState('name');
  const t = useTask(); const app = user && user.role === 'applicant';
  const loadSaved = async () => { if (app) setSaved(new Set((await api('/me/saved')).map(x => x.scheme_id))); };
  useEffect(() => { t.run(async () => { setAll(await api('/schemes')); await loadSaved(); }); }, [user]);
  const toggle = id => t.run(async () => { saved.has(id) ? await api('/me/saved/' + id, undefined, 'DELETE') : await api('/me/saved/' + id, {}, 'PUT'); await loadSaved(); notify(saved.has(id) ? 'Removed from saved' : 'Saved to your dashboard'); });
  const list = all.filter(s => (cat === 'all' || s.category === cat) && (s.name + ' ' + s.summary).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'verified' ? (b.last_verified || '').localeCompare(a.last_verified || '') : a.category.localeCompare(b.category));
  return (
    <div className="space-y-3">
      <div className="card space-y-3">
        <Title icon="🔎" t="Scheme directory" sub="Search by any word (mudra, women, education, subsidy). Save schemes to your dashboard to track documents, updates and applications." />
        <div className="flex flex-wrap gap-2">
          <input className={field + ' mt-0 flex-1 min-w-[180px]'} value={q} onChange={e => setQ(e.target.value)} placeholder="Search schemes..." />
          <select className={field + ' mt-0 w-auto'} value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort"><option value="name">Sort: A to Z</option><option value="verified">Sort: recently verified</option><option value="category">Sort: category</option></select>
        </div>
        <div className="flex flex-wrap gap-2">{[['all', 'All'], ['entrepreneur', 'Entrepreneurs'], ['student', 'Students']].map(([k, n]) => <button key={k} onClick={() => setCat(k)} className={'px-3 py-1 rounded-full text-sm border ' + (cat === k ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white')}>{n}</button>)}</div>
        <Spin show={t.loading} /><Err e={t.error} />
        {!t.loading && <p className="text-xs text-slate-500">{list.length} of {all.length} schemes shown</p>}
      </div>
      {list.map(x => (
        <div key={x.id} className="card">
          <div className="flex flex-wrap justify-between gap-2"><b>{x.name}</b><div className="flex gap-2"><Pill tone="blue">{x.category}</Pill>{x.last_verified ? <Pill tone="green">Verified {fmtDate(x.last_verified)}</Pill> : <Pill tone="amber">Not yet verified</Pill>}</div></div>
          <p className="text-sm text-slate-600 mt-1">{x.summary}</p>
          {x.application_period && <p className="text-xs text-slate-500 mt-1">Application period: {x.application_period}</p>}
          <div className="text-sm flex flex-wrap items-center gap-4 mt-2">
            <a className="text-sky-700 underline" href={x.source} target="_blank" rel="noreferrer">Official source ↗</a>
            <button className="underline text-emerald-700 font-medium" onClick={() => onPick(x.id)}>Documents &amp; partners →</button>
            {app ? <Btn kind={saved.has(x.id) ? 'ghost' : 'primary'} className="!py-1 text-sm" onClick={() => toggle(x.id)}>{saved.has(x.id) ? '★ Saved' : '☆ Save'}</Btn> : <button className="underline" onClick={() => go('Account')}>Log in to save</button>}
          </div>
        </div>))}
      {!t.loading && !list.length && <Empty icon="🔍" t="No schemes match">Try a different word or clear the filter.</Empty>}
    </div>
  );
}
