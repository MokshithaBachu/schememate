import React, { useState, useEffect } from 'react';
export function useTask() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});
  const run = async fn => { setLoading(true); setError(''); setFields({}); try { return await fn(); } catch (e) { setError(e.message); setFields(e.fields || {}); } finally { setLoading(false); } };
  return { loading, error, fields, run, setError };
}
export const field = 'mt-1 w-full border border-slate-300 rounded-xl p-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400';
export const In = ({ l, error, ...p }) => <label className="block text-sm font-medium text-slate-700">{l}<input className={field + (error ? ' border-red-400' : '')} {...p} />{error && <span className="text-xs text-red-600">{error}</span>}</label>;
export const Sel = ({ l, opts, error, ...p }) => <label className="block text-sm font-medium text-slate-700">{l}<select className={field + (error ? ' border-red-400' : '')} {...p}><option value="">Select</option>{opts.map(o => typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.v} value={o.v}>{o.t}</option>)}</select>{error && <span className="text-xs text-red-600">{error}</span>}</label>;
const kinds = { primary: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow hover:shadow-lg', ghost: 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50', danger: 'bg-white border border-red-300 text-red-700 hover:bg-red-50' };
export const Btn = ({ loading, children, kind = 'primary', className = '', ...p }) => <button disabled={loading} className={'font-semibold rounded-xl px-4 py-2 transition disabled:opacity-60 ' + kinds[kind] + ' ' + className} {...p}>{loading ? 'Please wait...' : children}</button>;
export const Err = ({ e }) => e ? <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5 text-sm">{e}</p> : null;
export const Spin = ({ show }) => show ? <p className="text-sm text-slate-500 animate-pulse">Loading...</p> : null;
export const Title = ({ icon, t, sub }) => <div className="mb-2"><h2 className="text-xl font-bold text-slate-800">{icon} {t}</h2>{sub && <p className="text-sm text-slate-600">{sub}</p>}</div>;
export const Empty = ({ icon = '📭', t, children }) => <div className="text-center text-slate-500 border-2 border-dashed rounded-2xl p-6"><div className="text-3xl">{icon}</div><p className="font-medium text-slate-700">{t}</p><p className="text-sm">{children}</p></div>;
export const Pill = ({ tone = 'slate', children }) => { const c = { green: 'bg-green-100 text-green-800', amber: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-800', slate: 'bg-slate-100 text-slate-700', blue: 'bg-sky-100 text-sky-800' }[tone]; return <span className={'text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ' + c}>{children}</span>; };
export const badge = { eligible: 'bg-green-100 text-green-800', possibly_eligible: 'bg-amber-100 text-amber-800', not_eligible: 'bg-red-100 text-red-800' };
export const ring = { eligible: 'border-l-green-500', possibly_eligible: 'border-l-amber-400', not_eligible: 'border-l-red-400' };
export const icon = { pass: '✅', fail: '❌', unknown: '❓' };
export const lab = { pass: 'met', fail: 'not met', unknown: 'not provided' };
export const fmtDate = s => s ? new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'];
export const notify = (msg, type = 'ok') => window.dispatchEvent(new CustomEvent('toast', { detail: { msg, type, id: Math.random() } }));
export function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const h = e => { setItems(x => [...x, e.detail]); setTimeout(() => setItems(x => x.filter(i => i.id !== e.detail.id)), 3500); };
    window.addEventListener('toast', h); return () => window.removeEventListener('toast', h);
  }, []);
  return <div className="fixed bottom-4 right-4 z-50 space-y-2">{items.map(i => <div key={i.id} role="status" className={'px-4 py-2 rounded-xl shadow-lg text-sm text-white ' + (i.type === 'err' ? 'bg-red-600' : 'bg-emerald-700')}>{i.msg}</div>)}</div>;
}
