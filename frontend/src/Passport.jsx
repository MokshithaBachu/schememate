import React, { useState, useEffect } from 'react';
import { api } from './api';
import { useTask, In, Sel, Btn, Err, Spin, Title, Pill, STATES, notify } from './ui';
const EDU = ['Below 10th', '10th', '12th', 'Diploma', 'Graduate', 'Postgraduate', 'Other'];
const NUM = ['age', 'annual_family_income', 'loan_amount'];
export default function Passport({ go }) {
  const [p, setP] = useState({}); const [info, setInfo] = useState(null);
  const t = useTask(), lt = useTask();
  useEffect(() => { lt.run(async () => { const r = await api('/me/profile'); setInfo(r); setP(Object.fromEntries(Object.entries(r.profile).map(([k, v]) => [k, typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v)]))); }); }, []);
  const set = k => e => setP({ ...p, [k]: e.target.value });
  const save = () => t.run(async () => {
    const body = {}; Object.entries(p).forEach(([k, v]) => { if (v === '' || v === undefined || k === 'user_id' || k === 'updated_at') return; body[k] = NUM.includes(k) ? Number(v) : k === 'admitted' ? v === 'yes' : v; });
    const r = await api('/me/profile', body, 'PUT'); setInfo({ ...info, complete: r.complete, missing: r.missing }); notify('Scheme Passport saved');
  });
  const fe = t.fields, ent = p.category === 'entrepreneur', stu = p.category === 'student';
  return (
    <div className="space-y-3">
      <div className="card space-y-3">
        <Title icon="🪪" t="My Scheme Passport" sub="One profile used for eligibility checks, gap analysis and (only with your consent) sharing with partners. You can edit it any time." />
        <Spin show={lt.loading} /><Err e={lt.error} />
        {info && <div className="flex flex-wrap items-center gap-2">{info.complete ? <Pill tone="green">Passport complete</Pill> : <Pill tone="amber">Missing: {info.missing.map(m => info.labels[m]).join(', ')}</Pill>}<span className="text-xs text-slate-500">Account email: {info.email}</span></div>}
        <h3 className="font-semibold text-slate-700">Personal details</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <In l="Full name *" value={p.name || ''} onChange={set('name')} error={fe.name} />
          <In l="Age *" type="number" value={p.age || ''} onChange={set('age')} error={fe.age} />
          <In l="Phone" value={p.phone || ''} onChange={set('phone')} error={fe.phone} placeholder="10-digit mobile" />
          <Sel l="Gender" opts={['Female', 'Male', 'Other']} value={p.gender || ''} onChange={set('gender')} error={fe.gender} />
          <Sel l="State *" opts={STATES} value={p.state || ''} onChange={set('state')} error={fe.state} />
          <In l="District *" value={p.district || ''} onChange={set('district')} error={fe.district} />
          <Sel l="Social category" opts={['General', 'SC', 'ST', 'OBC', 'Minority']} value={p.social_category || ''} onChange={set('social_category')} error={fe.social_category} />
          <Sel l="Education" opts={EDU} value={p.education || ''} onChange={set('education')} error={fe.education} />
          <In l="Occupation" value={p.occupation || ''} onChange={set('occupation')} error={fe.occupation} />
          <In l={'Annual family income (Rs)' + (stu ? ' *' : '')} type="number" value={p.annual_family_income || ''} onChange={set('annual_family_income')} error={fe.annual_family_income} />
        </div>
        <h3 className="font-semibold text-slate-700">What do you need help with?</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <Sel l="I am a *" opts={['entrepreneur', 'student']} value={p.category || ''} onChange={set('category')} error={fe.category} />
          <In l="Financial assistance needed (Rs)" type="number" value={p.loan_amount || ''} onChange={set('loan_amount')} error={fe.loan_amount} />
          {ent && <>
            <In l="Business name" value={p.business_name || ''} onChange={set('business_name')} error={fe.business_name} />
            <Sel l="Business stage *" opts={['new', 'existing']} value={p.business_stage || ''} onChange={set('business_stage')} error={fe.business_stage} />
            <Sel l="Sector" opts={['manufacturing', 'service', 'trading', 'agri-allied', 'other']} value={p.sector || ''} onChange={set('sector')} error={fe.sector} />
            <Sel l="Business category" opts={['micro', 'small', 'medium']} value={p.business_category || ''} onChange={set('business_category')} error={fe.business_category} /></>}
          {stu && <Sel l="Admission secured? *" opts={['yes', 'no']} value={p.admitted || ''} onChange={set('admitted')} error={fe.admitted} />}
        </div>
        <In l="Other requirements (optional)" value={p.assistance_needed || ''} onChange={set('assistance_needed')} error={fe.assistance_needed} placeholder="e.g. working capital for machinery" />
        <div className="flex flex-wrap gap-2"><Btn loading={t.loading} onClick={save}>Save passport</Btn>
          <Btn kind="ghost" disabled={!info || !info.complete} onClick={() => go('MyEligibility')}>Check My Eligibility →</Btn></div>
        <Err e={t.error} />
        <p className="text-xs text-slate-500">Your passport is private. It is only shared with a lending partner when you choose to, field by field, with explicit consent.</p>
      </div>
    </div>);
}
