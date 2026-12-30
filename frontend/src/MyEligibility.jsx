import React, { useState, useEffect } from 'react';
import { api } from './api';
import { useTask, Btn, Err, Spin, Title, Pill, Empty, Sel, badge, ring, icon, lab, notify } from './ui';
import { PartnerCard } from './Partners';

function Gap({ sid, onSaved }) {
  const [g, setG] = useState(null); const t = useTask();
  const load = () => t.run(async () => setG(await api('/me/gap/' + sid)));
  useEffect(() => { load(); }, [sid]);
  const toggle = name => t.run(async () => {
    if (!g.saved) { await api('/me/saved/' + sid, {}, 'PUT'); onSaved && onSaved(); }
    const have = new Set(g.documents.filter(d => d.available).map(d => d.name)); have.has(name) ? have.delete(name) : have.add(name);
    await api('/me/saved/' + sid + '/docs', { available: [...have] }, 'PUT'); setG(await api('/me/gap/' + sid));
  });
  if (!g) return <div className="mt-3"><Spin show={t.loading} /><Err e={t.error} /></div>;
  const rd = g.readiness, col = rd.percent >= 75 ? 'bg-green-500' : rd.percent >= 40 ? 'bg-amber-400' : 'bg-red-400';
  return (
    <div className="mt-3 border-t pt-3 space-y-3 text-sm">
      <div><div className="flex justify-between font-semibold"><span>Application readiness (checklist)</span><span>{rd.percent}%</span></div>
        <div className="h-3 bg-slate-200 rounded-full overflow-hidden" role="progressbar" aria-valuenow={rd.percent} aria-valuemin="0" aria-valuemax="100"><div className={'h-3 ' + col} style={{ width: rd.percent + '%' }} /></div>
        <p className="text-xs text-slate-500">{rd.done} of {rd.total} items done. {rd.basis}</p></div>
      <Err e={t.error} />
      <div className="grid md:grid-cols-2 gap-3">
        <div><b>Conditions</b><ul>{[...g.satisfied, ...g.failed, ...g.unknown].map((r, i) => <li key={i}>{icon[r.result]} {r.rule} <span className="text-slate-500">({lab[r.result]})</span></li>)}</ul></div>
        <div><b>Documents (tick what you already have)</b>{g.documents.map(d => <label key={d.name} className="block"><input type="checkbox" className="mr-2" checked={d.available} onChange={() => toggle(d.name)} />{d.name}</label>)}</div>
      </div>
      {g.missing_info.length > 0 && <div className="bg-amber-50 border border-amber-200 rounded-xl p-2"><b>Missing information:</b> {g.missing_info.map(m => m.label).join(', ')} (add in your Scheme Passport)</div>}
      <div><b>Needs verification</b><ul className="list-disc ml-5">{g.to_verify.map((v, i) => <li key={i}>{v}</li>)}</ul></div>
      <div><b>Recommended next steps</b><ol className="list-decimal ml-5">{g.next_steps.map((v, i) => <li key={i}>{v}</li>)}</ol></div>
    </div>);
}

function Share({ partner, sid, onDone }) {
  const [all, setAll] = useState([]); const [sel, setSel] = useState(new Set()); const [pv, setPv] = useState(null); const [ok, setOk] = useState(false); const [msg, setMsg] = useState('');
  const t = useTask(), pt = useTask();
  useEffect(() => { pt.run(async () => setAll(await api('/share/fields'))); }, []);
  const tog = f => { const s = new Set(sel); s.has(f) ? s.delete(f) : s.add(f); setSel(s); setPv(null); setOk(false); };
  const preview = () => t.run(async () => setPv(await api('/me/share-preview', { fields: [...sel] })));
  const send = () => t.run(async () => { await api('/me/requests', { partner_pid: partner.pid, scheme_id: sid, fields: [...sel], message: msg, consent: true }); notify('Request sent. You can withdraw it from your dashboard.'); onDone(); });
  return (
    <div className="mt-2 border rounded-xl p-3 bg-slate-50 space-y-2">
      <b>Choose what {partner.name} may see</b><p className="text-xs text-slate-500">Nothing is shared by default. Pick only what you are comfortable sharing.</p>
      <Spin show={pt.loading} />
      <div className="grid sm:grid-cols-2 gap-x-4">{all.map(x => <label key={x.field} className="text-sm"><input type="checkbox" className="mr-2" checked={sel.has(x.field)} onChange={() => tog(x.field)} />{x.label}</label>)}</div>
      <Btn kind="ghost" disabled={!sel.size} loading={t.loading} onClick={preview}>Preview exactly what will be shared</Btn>
      {pv && <div className="bg-white border rounded-xl p-2 text-sm"><b>This partner will see:</b><ul>{pv.will_share.map(x => <li key={x.field}>{x.label}: <b>{String(x.value)}</b></li>)}</ul>
        {pv.not_in_profile.length > 0 && <p className="text-amber-700 text-xs">Not in your passport (will not be shared): {pv.not_in_profile.join(', ')}</p>}
        <textarea className="mt-2 w-full border rounded-xl p-2" rows="2" maxLength="500" placeholder="Optional message to the partner" value={msg} onChange={e => setMsg(e.target.value)} />
        <label className="block mt-2"><input type="checkbox" className="mr-2" checked={ok} onChange={e => setOk(e.target.checked)} />I consent to share exactly the information above with <b>{partner.name}</b> for this scheme. I can withdraw anytime, but data a partner already saved outside SchemeMate cannot be recalled.</label>
        <Btn className="mt-2" disabled={!ok || !pv.will_share.length} loading={t.loading} onClick={send}>Share and send request</Btn></div>}
      <Err e={t.error} />
    </div>);
}

function Match({ sid }) {
  const [list, setList] = useState(null); const [type, setType] = useState(''); const [open, setOpen] = useState(''); const t = useTask();
  const load = () => t.run(async () => setList(await api('/me/partners/match', { scheme_id: sid, type })));
  useEffect(() => { load(); }, [sid, type]);
  return (
    <div className="mt-3 border-t pt-3 space-y-2">
      <div className="flex flex-wrap items-end gap-3"><b>Suitable partners (your state/district + this scheme)</b><div className="w-40"><Sel l="Type" opts={['bank', 'nbfc', 'mfi', 'cooperative', 'other']} value={type} onChange={e => setType(e.target.value)} /></div></div>
      <Spin show={t.loading} /><Err e={t.error} />
      {list && !list.length && <Empty icon="🏦" t="No partners found yet">No listed partner supports this scheme in your state. Check the official source or try again later.</Empty>}
      {list && list.map(p => <PartnerCard key={p.pid} p={p}>
        {p.can_receive_requests ? <Btn className="mt-2" kind="ghost" onClick={() => setOpen(open === p.pid ? '' : p.pid)}>{open === p.pid ? 'Close' : 'Share my passport / send request'}</Btn>
          : <p className="text-xs text-slate-500 mt-2">This partner cannot receive requests on SchemeMate (sample, pending or no registered account). Contact them directly using the details above.</p>}
        {open === p.pid && <Share partner={p} sid={sid} onDone={() => setOpen('')} />}</PartnerCard>)}
      <p className="text-xs text-slate-500">SchemeMate does not approve loans. The lender and the scheme authority make all decisions.</p>
    </div>);
}

export default function MyEligibility({ go }) {
  const t = useTask(); const [r, setR] = useState(null); const [saved, setSaved] = useState(new Set()); const [panel, setPanel] = useState({});
  const loadSaved = async () => setSaved(new Set((await api('/me/saved')).map(x => x.scheme_id)));
  useEffect(() => { t.run(loadSaved); }, []);
  const check = () => t.run(async () => { setR(null); setR(await api('/me/eligibility', {})); await loadSaved(); });
  const toggle = id => t.run(async () => { saved.has(id) ? await api('/me/saved/' + id, undefined, 'DELETE') : await api('/me/saved/' + id, {}, 'PUT'); await loadSaved(); notify(saved.has(id) ? 'Removed from saved' : 'Saved to your dashboard'); });
  const groups = [['eligible', 'Eligible based on provided information', 'green'], ['possibly_eligible', 'Possibly eligible: more information needed', 'amber'], ['not_eligible', 'Not eligible under current rules', 'red']];
  return (
    <div className="space-y-3">
      <div className="card space-y-3"><Title icon="✅" t="Check my eligibility" sub="Uses your Scheme Passport. Every result shows which conditions passed, failed or are unknown." />
        <Btn loading={t.loading} onClick={check}>Check My Eligibility</Btn><Err e={t.error} />
        {t.error.includes('Passport') && <button className="underline text-sm" onClick={() => go('Passport')}>Open my Scheme Passport →</button>}</div>
      {r && groups.map(([k, title, tone]) => <div key={k} className="space-y-2"><div className="flex items-center gap-2"><h3 className="font-bold text-slate-800">{title}</h3><Pill tone={tone}>{r.counts[k]}</Pill></div>
        {r.results.filter(x => x.status === k).map(x => <div key={x.id} className={'card border-l-8 ' + ring[k]}>
          <div className="flex flex-wrap justify-between gap-2"><b>{x.name}</b><span className={'text-xs font-semibold px-2.5 py-1 rounded-full ' + badge[k]}>{k.replace('_', ' ')}</span></div>
          <p className="text-sm text-slate-600">{x.summary}</p>
          <ul className="text-sm mt-1">{x.rules.map((q, i) => <li key={i}>{icon[q.result]} {q.rule} <span className="text-slate-500">({lab[q.result]})</span></li>)}</ul>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <Btn kind={saved.has(x.id) ? 'ghost' : 'primary'} className="!py-1" onClick={() => toggle(x.id)}>{saved.has(x.id) ? '★ Saved' : '☆ Save'}</Btn>
            <Btn kind="ghost" className="!py-1" onClick={() => setPanel({ ...panel, [x.id]: panel[x.id] === 'gap' ? '' : 'gap' })}>Gap analysis</Btn>
            <Btn kind="ghost" className="!py-1" onClick={() => setPanel({ ...panel, [x.id]: panel[x.id] === 'match' ? '' : 'match' })}>Find Suitable Partners</Btn>
            <a className="text-sky-700 underline" href={x.source} target="_blank" rel="noreferrer">Official source ↗</a></div>
          {panel[x.id] === 'gap' && <Gap sid={x.id} onSaved={loadSaved} />}{panel[x.id] === 'match' && <Match sid={x.id} />}
        </div>)}{!r.counts[k] && <p className="text-sm text-slate-500">None.</p>}</div>)}
      {r && <p className="text-xs text-slate-500">{r.note}</p>}
    </div>);
}
