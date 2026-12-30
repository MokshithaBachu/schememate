import React, { useState } from 'react';
import { api } from './api';
import { useTask, field, Btn, Err, Spin, Title, Sel } from './ui';
const LANGS = [{ v: 'en', t: 'English' }, { v: 'hi', t: 'हिन्दी (Hindi)' }, { v: 'kn', t: 'ಕನ್ನಡ (Kannada)' }, { v: 'te', t: 'తెలుగు (Telugu)' }];
const CHIPS = { en: ['What is Mudra?', 'Documents for Stand-Up India', 'Education loan interest subsidy'], hi: ['मुद्रा योजना क्या है?', 'स्टैंड-अप इंडिया के दस्तावेज़', 'शिक्षा ऋण ब्याज सब्सिडी'], kn: ['ಮುದ್ರಾ ಯೋಜನೆ ಎಂದರೇನು?', 'ಸ್ಟ್ಯಾಂಡ್-ಅಪ್ ಇಂಡಿಯಾ ದಾಖಲೆಗಳು', 'ಶಿಕ್ಷಣ ಸಾಲ ಬಡ್ಡಿ ಸಬ್ಸಿಡಿ'], te: ['ముద్ర పథకం అంటే ఏమిటి?', 'స్టాండ్-అప్ ఇండియా పత్రాలు', 'విద్యా రుణ వడ్డీ సబ్సిడీ'] };
const MODE = { ai: 'AI answer, grounded in stored schemes', keyword: 'Keyword match (AI not active)', 'keyword-fallback': 'Keyword match (AI unavailable right now)' };
export default function Assistant({ user }) {
  const [m, setM] = useState([]); const [text, setText] = useState(''); const [lang, setLang] = useState('en'); const [prof, setProf] = useState(false); const t = useTask();
  const app = user && user.role === 'applicant';
  const send = msg => { const q = (msg || text).trim(); if (!q || t.loading) return; setText(''); setM(x => [...x, { u: true, t: q }]); t.run(async () => { const r = await api('/chat', { message: q, language: lang, use_profile: app && prof }); setM(x => [...x, { t: r.reply, mode: r.mode }]); }); };
  return (
    <div className="card space-y-3">
      <Title icon="💬" t="Multilingual assistant" sub="Ask in English, Hindi, Kannada or Telugu. Answers come only from SchemeMate's stored scheme data and official links. If something is not stored, it will say so." />
      <div className="flex flex-wrap gap-3 items-end"><div className="w-48"><Sel l="Language" opts={LANGS} value={lang} onChange={e => setLang(e.target.value)} /></div>
        {app && <label className="text-sm"><input type="checkbox" className="mr-2" checked={prof} onChange={e => setProf(e.target.checked)} />Use my Scheme Passport to suggest schemes (I consent)</label>}</div>
      <div className="flex flex-wrap gap-2">{CHIPS[lang].map(s => <button key={s} onClick={() => send(s)} className="text-xs px-3 py-1 rounded-full border bg-white hover:bg-emerald-50">{s}</button>)}</div>
      <div className="space-y-2 min-h-[140px]">{m.map((x, i) => <p key={i} className={'p-2.5 rounded-xl text-sm whitespace-pre-wrap ' + (x.u ? 'bg-emerald-100 ml-10 text-right' : 'bg-slate-100 mr-10')}>{x.t}{x.mode && <span className="block text-xs text-slate-500 mt-1">{MODE[x.mode]}</span>}</p>)}<Spin show={t.loading} /></div>
      <Err e={t.error} />
      <div className="flex gap-2"><input className={field + ' flex-1 mt-0'} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Type a question..." /><Btn loading={t.loading} onClick={() => send()}>Send</Btn></div>
      <p className="text-xs text-slate-500">Not financial or legal advice. Eligibility and approval are decided by the scheme authority or lender.</p>
    </div>);
}
