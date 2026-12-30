import React, { useState } from 'react';
import { api, auth } from './api';
import { useTask, In, Btn, Err, Title, notify } from './ui';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export default function Auth({ onAuthed }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ role: 'applicant', name: '', email: '', password: '' });
  const [errs, setErrs] = useState({});
  const t = useTask();
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const submit = () => {
    const e = {};
    if (!EMAIL.test(f.email)) e.email = 'Enter a valid email';
    if (f.password.length < (mode === 'register' ? 8 : 1)) e.password = mode === 'register' ? 'At least 8 characters' : 'Enter your password';
    if (mode === 'register' && f.name.trim().length < 2) e.name = 'Enter your name (min 2 characters)';
    setErrs(e); if (Object.keys(e).length) return;
    t.run(async () => {
      const r = await api('/auth/' + mode, mode === 'login' ? { email: f.email, password: f.password } : f);
      auth.set(r.token); notify('Welcome, ' + r.user.name); onAuthed(r.user);
    });
  };
  return (
    <div className="card max-w-md mx-auto space-y-3">
      <Title icon="🔐" t={mode === 'login' ? 'Log in' : 'Create your account'} sub="Applicants get a Scheme Passport and dashboard. Lending partners register their institution for admin review." />
      {mode === 'register' && <div className="flex gap-2">{[['applicant', 'I am an applicant'], ['partner', 'I represent a lender']].map(([k, n]) => <button key={k} onClick={() => setF({ ...f, role: k })} className={'flex-1 px-3 py-2 rounded-xl border text-sm font-semibold ' + (f.role === k ? 'bg-emerald-700 text-white' : 'bg-white')}>{n}</button>)}</div>}
      {mode === 'register' && <In l="Full name" value={f.name} onChange={set('name')} error={errs.name} />}
      <In l="Email" type="email" value={f.email} onChange={set('email')} error={errs.email} />
      <In l="Password" type="password" value={f.password} onChange={set('password')} onKeyDown={e => e.key === 'Enter' && submit()} error={errs.password} />
      <Btn loading={t.loading} onClick={submit}>{mode === 'login' ? 'Log in' : 'Register'}</Btn>
      <Err e={t.error} />
      <button className="text-sm underline" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); t.setError(''); }}>{mode === 'login' ? 'New here? Create an account' : 'Already registered? Log in'}</button>
    </div>
  );
}
