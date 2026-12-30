import React, { useState, useEffect } from 'react';
import { api, net, auth } from './api';
import { useTask, field, In, Sel, Btn, Err, Spin, Title, Empty, Pill, badge, ring, icon, lab, Toaster, notify } from './ui';
import Auth from './Auth';
import Schemes from './Schemes';
import Partners from './Partners';
import Passport from './Passport';
import MyEligibility from './MyEligibility';
import Dashboard from './Dashboard';
import PartnerPortal from './PartnerPortal';
import Admin from './Admin';
import Updates from './Updates';
import Assistant from './Assistant';

function Home({ go }) {
  const steps = [
    ['🧭', 'Check Eligibility', 'Answer a few questions. See which schemes you may qualify for, and exactly which rule passed or failed.', 'Check'],
    ['🔎', 'Search Schemes', 'Browse or search all schemes by name or keyword. Open the official source for each.', 'Schemes'],
    ['📍', 'Find Partners', 'Pick a state and district to see lending partners. Also shows the document checklist.', 'Partners'],
    ['🧮', 'Calculate EMI', 'Estimate your monthly instalment before you apply.', 'EMI'],
    ['💬', 'Ask the Assistant', 'Ask questions about the stored schemes in plain words.', 'Assistant'],
  ];
  return (
    <div className="space-y-4">
      <div className="card">
        <Title icon="🇮🇳" t="What is SchemeMate?" sub="A free helper for Indian entrepreneurs and students looking for government financial schemes (like business and education loans) and lenders that offer them." />
        <p className="text-sm text-slate-700"><b>How to use it:</b> start with <b>Check Eligibility</b>, open a scheme's <b>Documents &amp; partners</b>, prepare the checklist, then contact the lender or official portal. Results are <b>indicative only</b>. The lender or scheme authority makes the final decision.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {steps.map(([i, t, d, tab], n) => (
          <button key={t} onClick={() => go(tab)} className="card text-left hover:-translate-y-0.5 hover:shadow-lg transition">
            <div className="text-2xl">{i}</div><b className="text-slate-800">{n + 1}. {t}</b><p className="text-sm text-slate-600">{d}</p>
          </button>))}
      </div>
      <div className="card bg-amber-50 border-amber-200 text-sm text-amber-900"><b>Please note:</b> scheme details are demonstration summaries and are not yet verified. Partner entries marked SAMPLE are placeholders, not real lenders. Always confirm on the official government portal. If something is not working, open the <button className="underline font-semibold" onClick={() => go('Help')}>Help tab</button>.</div>
    </div>
  );
}

function Check({ onPick }) {
  const [p, setP] = useState({ category: 'entrepreneur' });
  const [res, setRes] = useState(null);
  const t = useTask();
  const str = k => ev => setP({ ...p, [k]: ev.target.value === '' ? undefined : ev.target.value });
  const num = k => ev => setP({ ...p, [k]: ev.target.value === '' ? undefined : Number(ev.target.value) });
  const need = p.category === 'entrepreneur'
    ? { age: 'age', business_stage: 'business stage', loan_amount: 'loan amount' }
    : { age: 'age', admitted: 'admission status', annual_family_income: 'family income' };
  const submit = () => {
    const miss = Object.entries(need).filter(([k]) => p[k] === undefined || Number.isNaN(p[k])).map(([, v]) => v);
    if (miss.length) { t.setError('Please fill in: ' + miss.join(', ') + '.'); return; }
    t.run(async () => { setRes(null); setRes(await api('/eligibility', p)); });
  };
  return (
    <div className="space-y-3">
      <div className="card space-y-3">
        <Title icon="🧭" t="Check your eligibility" sub="Fill the fields below, then press the button. Gender and social category are optional but some schemes use them." />
        <div className="grid sm:grid-cols-2 gap-3">
          <Sel l="I am a" opts={['entrepreneur', 'student']} value={p.category} onChange={ev => { setP({ category: ev.target.value }); setRes(null); t.setError(''); }} />
          <In l="Age *" type="number" min="0" onChange={num('age')} />
          <Sel l="Gender" opts={['Female', 'Male', 'Other']} onChange={str('gender')} />
          <Sel l="Social category" opts={['General', 'SC', 'ST', 'OBC', 'Minority']} onChange={str('social_category')} />
          {p.category === 'entrepreneur' ? (<>
            <Sel l="Business stage *" opts={['new', 'existing']} onChange={str('business_stage')} />
            <In l="Loan needed (Rs) *" type="number" min="0" onChange={num('loan_amount')} />
          </>) : (<>
            <Sel l="Admission secured? *" opts={['yes', 'no']} onChange={ev => setP({ ...p, admitted: ev.target.value === '' ? undefined : ev.target.value === 'yes' })} />
            <In l="Annual family income (Rs) *" type="number" min="0" onChange={num('annual_family_income')} />
          </>)}
        </div>
        <Btn loading={t.loading} onClick={submit}>Check eligibility</Btn>
        <Err e={t.error} />
      </div>
      {res && (res.length ? res.map(r => (
        <div key={r.id} className={'card border-l-8 ' + ring[r.status]}>
          <div className="flex flex-wrap justify-between gap-2"><b>{r.name}</b><span className={'text-xs font-semibold px-2.5 py-1 rounded-full ' + badge[r.status]}>{r.status.replace('_', ' ')}</span></div>
          <p className="text-sm text-slate-600">{r.summary}</p>
          <ul className="text-sm mt-2 space-y-0.5">{r.rules.map((x, i) => <li key={i}>{icon[x.result]} {x.rule} <span className="text-slate-500">({lab[x.result]})</span></li>)}</ul>
          <div className="mt-2 text-sm flex flex-wrap gap-4"><a className="text-sky-700 underline" href={r.source} target="_blank" rel="noreferrer">Official source ↗</a><button className="underline text-emerald-700 font-medium" onClick={() => onPick(r.id)}>Documents &amp; partners →</button></div>
        </div>)) : <p>No schemes found.</p>)}
      {res && <p className="text-xs text-slate-500">Indicative only. Verify on the official portal; the lender makes the final decision.</p>}
    </div>
  );
}

function Emi() {
  const [v, setV] = useState({ principal: 500000, rate: 10, months: 60 });
  const [r, setR] = useState(null);
  const t = useTask();
  const set = k => e => setV({ ...v, [k]: e.target.value });
  const fmt = x => x.toLocaleString('en-IN');
  return (
    <div className="card space-y-3">
      <Title icon="🧮" t="EMI calculator" sub="Enter amount, yearly interest rate and months, then press Calculate. Use the rate your lender quotes." />
      <div className="grid sm:grid-cols-3 gap-3">
        <In l="Loan amount (Rs)" type="number" min="1" value={v.principal} onChange={set('principal')} />
        <In l="Interest rate (% per year)" type="number" min="0" step="0.1" value={v.rate} onChange={set('rate')} />
        <In l="Tenure (months)" type="number" min="1" max="600" value={v.months} onChange={set('months')} />
      </div>
      <Btn loading={t.loading} onClick={() => t.run(async () => { setR(null); setR(await api('/emi', v)); })}>Calculate</Btn>
      <Err e={t.error} />
      {r && <div className="grid sm:grid-cols-3 gap-3 text-center">
        <div className="rounded-xl bg-emerald-50 p-3"><div className="text-xs text-slate-500">Monthly EMI</div><b className="text-lg">Rs {fmt(r.emi)}</b></div>
        <div className="rounded-xl bg-amber-50 p-3"><div className="text-xs text-slate-500">Total interest</div><b className="text-lg">Rs {fmt(r.total_interest)}</b></div>
        <div className="rounded-xl bg-sky-50 p-3"><div className="text-xs text-slate-500">Total payment</div><b className="text-lg">Rs {fmt(r.total_payment)}</b></div></div>}
    </div>
  );
}

function Help({ offline }) {
  const items = [
    ['Cannot log in or register', 'Accounts need the full backend with MongoDB (demo mode cannot create accounts). Start MongoDB and python app.py, then refresh. Passwords need at least 8 characters.'],
    ['No admin account', 'Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env before the first start (or restart after adding them), then log in with those.'],
    ['Partner cannot see requests', 'The institution must be approved by an admin first, and applicants must have consented to share with it. Sample partners cannot receive requests.'],
    ['Yellow banner says "Demo mode"', 'The Flask backend or MongoDB is not reachable. Everything still works using built-in demonstration data, but nothing is stored. To switch to full mode: start MongoDB (brew services start mongodb-community), then in backend/ run: source venv/bin/activate && python app.py. Then refresh this page.'],
    ['Page loads but nothing happens', 'Open the browser console (Cmd+Option+J) for errors. Make sure you ran npm install and npm run dev inside the frontend folder, and open http://localhost:5173 (not the backend port).'],
    ['Backend says port 5000 in use', 'macOS AirPlay Receiver uses it. Set PORT=5001 in backend/.env and change the proxy target in frontend/vite.config.js to http://localhost:5001.'],
    ['Partner search shows nothing', 'Only 2 SAMPLE placeholders are bundled. Add verified partners with the admin API (see README).'],
    ['Eligibility says "possibly eligible"', 'You left a field blank that a rule needs. Fill the optional fields (gender, social category) and check again.'],
    ['AI assistant gives keyword answers', 'Add ANTHROPIC_API_KEY to backend/.env and restart the backend.'],
  ];
  return (
    <div className="card space-y-2">
      <Title icon="🛟" t="Help and troubleshooting" sub={offline ? 'You are currently in demo mode (backend unreachable).' : 'Backend connected.'} />
      {items.map(([a, b]) => <details key={a} className="border rounded-xl p-2.5"><summary className="font-medium cursor-pointer">{a}</summary><p className="text-sm text-slate-600 mt-1">{b}</p></details>)}
    </div>
  );
}


function JourneyBanner({ user, go }) {
  const steps = ['Register', 'Scheme Passport', 'Check eligibility', 'Gap analysis', 'Find partners', 'Share with consent', 'Apply', 'Track progress'];
  return (
    <div className="card mb-4 bg-gradient-to-r from-emerald-50 to-sky-50">
      <b className="text-slate-800">Your journey</b>
      <div className="flex flex-wrap gap-1 mt-2">{steps.map((x, i) => <span key={x} className="text-xs bg-white border rounded-full px-2.5 py-1">{i + 1}. {x}</span>)}</div>
      {!user && <div className="mt-3 flex flex-wrap gap-2"><Btn onClick={() => go('Account')}>Create account / Log in</Btn><span className="text-sm text-slate-600 self-center">Lenders can register too. The quick tools below work without an account.</span></div>}
    </div>);
}

export default function App() {
  const [tab, setTab] = useState('Home');
  const [sch, setSch] = useState('');
  const [user, setUser] = useState(null);
  const [offline, setOffline] = useState(net.offline);
  const [unread, setUnread] = useState(0);
  useEffect(() => { net.subs.add(setOffline); return () => net.subs.delete(setOffline); }, []);
  const landing = u => ({ applicant: 'Dashboard', partner: 'Portal', admin: 'Admin' }[u.role]);
  const onAuthed = u => { setUser(u); setTab(landing(u)); };
  useEffect(() => { if (auth.token) api('/auth/me').then(r => setUser(r.user)).catch(() => {}); const out = () => { setUser(null); setTab('Home'); notify('Session expired. Please log in again.', 'err'); }; window.addEventListener('sm-logout', out); return () => window.removeEventListener('sm-logout', out); }, []);
  useEffect(() => { if (user) api('/me/notifications').then(n => setUnread(n.filter(x => !x.read).length)).catch(() => {}); else setUnread(0); }, [user, tab]);
  const logout = () => { auth.set(null); setUser(null); setTab('Home'); notify('Logged out'); };
  const pick = id => { setSch(id); setTab('Partners'); };
  const views = {
    Home: <><JourneyBanner user={user} go={setTab} /><Home go={setTab} /></>, Account: <Auth onAuthed={onAuthed} />,
    Dashboard: <Dashboard go={setTab} />, Passport: <Passport go={setTab} />, MyEligibility: <MyEligibility go={setTab} />,
    Portal: <PartnerPortal />, Admin: <Admin />, Check: <Check onPick={pick} />, Schemes: <Schemes user={user} onPick={pick} go={setTab} />,
    Partners: <Partners scheme={sch} clear={() => setSch('')} />, Updates: <Updates user={user} />, EMI: <Emi />, Assistant: <Assistant user={user} />, Help: <Help offline={offline} />,
  };
  const role = user && user.role;
  const nav = (role === 'applicant' ? [['Home', '🏠'], ['Dashboard', '📊'], ['Passport', '🪪'], ['MyEligibility', '✅', 'My Eligibility'], ['Schemes', '🔎'], ['Partners', '📍'], ['Updates', '🔄'], ['EMI', '🧮'], ['Assistant', '💬'], ['Help', '🛟']]
    : role === 'partner' ? [['Portal', '🏦', 'Partner Portal'], ['Schemes', '🔎'], ['Updates', '🔄'], ['Assistant', '💬'], ['Help', '🛟']]
    : role === 'admin' ? [['Admin', '🛡️', 'Admin'], ['Schemes', '🔎'], ['Updates', '🔄'], ['Help', '🛟']]
    : [['Home', '🏠'], ['Check', '🧭', 'Quick Check'], ['Schemes', '🔎'], ['Partners', '📍'], ['Updates', '🔄'], ['EMI', '🧮'], ['Assistant', '💬'], ['Help', '🛟']]);
  const current = nav.some(n => n[0] === tab) || tab === 'Account' ? tab : nav[0][0];
  return (
    <div>
      <header className="bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-700 text-white">
        <div className="max-w-5xl mx-auto px-4 py-6 flex flex-wrap items-start justify-between gap-3">
          <div><h1 className="text-3xl font-extrabold tracking-tight">SchemeMate</h1><p className="text-emerald-50 text-sm sm:text-base">Find government financial schemes and lending partners, check eligibility and track your application.</p></div>
          <div className="text-sm text-right">{user ? <><div>{user.name} <span className="bg-white/20 rounded-full px-2 py-0.5 text-xs">{user.role}</span></div><button className="underline" onClick={logout}>Log out</button></> : <button className="bg-white text-emerald-800 font-semibold rounded-xl px-4 py-2" onClick={() => setTab('Account')}>Log in / Register</button>}</div>
        </div>
      </header>
      {offline && <div className="bg-amber-100 text-amber-900 text-sm text-center p-2 border-b border-amber-300">Demo mode: backend or database not reachable. Quick tools use built-in demonstration data; accounts, passport, partners and tracking need the backend. See the <button className="underline font-semibold" onClick={() => setTab('Help')}>Help tab</button>.</div>}
      <div className="max-w-5xl mx-auto p-4">
        <nav className="flex gap-2 overflow-x-auto pb-2 mb-4 -mt-8 sm:-mt-9" aria-label="Main">{nav.map(([k, i, n]) => <button key={k} onClick={() => setTab(k)} className={'whitespace-nowrap px-4 py-2 rounded-full text-sm font-semibold shadow border transition ' + (current === k ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-white text-slate-700 hover:bg-emerald-50')}>{i} {n || k}{(k === 'Dashboard' || k === 'Portal') && unread > 0 ? <span className="ml-1 bg-amber-400 text-slate-900 rounded-full px-1.5 text-xs">{unread}</span> : null}</button>)}</nav>
        {views[current]}
        <footer className="text-center text-xs text-slate-500 mt-8">Prototype with demonstration data. SchemeMate does not approve loans or guarantee eligibility. Verify everything on official portals.</footer>
      </div>
      <Toaster />
    </div>
  );
}
