// Demo-mode copy of the backend logic. Used ONLY when the Flask backend/MongoDB is unreachable.
// Data comes from schemes.json / partners.json (generated from backend/data.py): demonstration data, not verified.
import SCHEMES from './schemes.json';
import PARTNERS from './partners.json';

const chk = (r, p) => {
  const { field: f, op: o, value: v } = r;
  if (f === 'social_category_or_gender') {
    const x = [p.social_category, p.gender].filter(Boolean);
    if (!x.length) return null;
    return x.some(i => v.includes(i)) ? true : (x.length === 2 ? false : null);
  }
  const x = p[f];
  if (x === undefined || x === null || x === '') return null;
  const n = Number(x);
  if (['gte', 'lte', 'between'].includes(o) && Number.isNaN(n)) return null;
  if (o === 'eq') return x === v;
  if (o === 'gte') return n >= v;
  if (o === 'lte') return n <= v;
  if (o === 'between') return n >= v[0] && n <= v[1];
  if (o === 'in') return v.includes(x);
  return null;
};
const evaluate = (s, p) => {
  const rules = s.rules.map(r => { const c = chk(r, p); return { rule: r.label, result: c === null ? 'unknown' : c ? 'pass' : 'fail' }; });
  const status = rules.some(x => x.result === 'fail') ? 'not_eligible' : rules.some(x => x.result === 'unknown') ? 'possibly_eligible' : 'eligible';
  return { id: s.id, name: s.name, summary: s.summary, source: s.source, last_verified: s.last_verified, status, rules, documents: s.documents };
};
export function offlineApi(url, body) {
  const [path, qs] = url.split('?'); const q = new URLSearchParams(qs || '');
  if (path === '/schemes') return SCHEMES;
  if (path === '/eligibility') {
    if (!['entrepreneur', 'student'].includes(body.category)) throw new Error("Category must be 'entrepreneur' or 'student'");
    const order = { eligible: 0, possibly_eligible: 1, not_eligible: 2 };
    return SCHEMES.filter(s => s.category === body.category).map(s => evaluate(s, body)).sort((a, b) => order[a.status] - order[b.status]);
  }
  if (path === '/emi') {
    const P = Number(body.principal), rate = Number(body.rate), n = Math.floor(Number(body.months));
    if (![P, rate, n].every(Number.isFinite)) throw new Error('Principal, rate and months must be numbers');
    if (P <= 0 || n <= 0 || rate < 0) throw new Error('Principal and months must be positive; rate cannot be negative');
    if (P > 1e10 || n > 600 || rate > 100) throw new Error('Values out of range');
    const r = rate / 1200; const e = r === 0 ? P / n : P * r * (1 + r) ** n / ((1 + r) ** n - 1);
    return { emi: +e.toFixed(2), total_payment: +(e * n).toFixed(2), total_interest: +(e * n - P).toFixed(2) };
  }
  if (path === '/documents') { const s = SCHEMES.find(x => x.id === q.get('scheme')); if (!s) throw new Error('Unknown scheme'); return s.documents; }
  if (path === '/locations') { const o = {}; PARTNERS.forEach(p => { (o[p.state] = o[p.state] || new Set()).add(p.district); }); return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v].sort()])); }
  if (path === '/partners') {
    const eq = (a, b) => String(a || '').toLowerCase() === b.toLowerCase();
    return PARTNERS.filter(p => ['state', 'district', 'type'].every(k => !q.get(k) || eq(p[k], q.get(k))) && (!q.get('scheme') || (p.schemes || []).includes(q.get('scheme'))));
  }
  if (path === '/chat') {
    const stop = ['loan', 'loans', 'scheme', 'schemes', 'what', 'about', 'tell', 'with'];
    const words = (body.message || '').toLowerCase().match(/[a-z]+/g)?.filter(w => w.length > 3 && !stop.includes(w)) || [];
    const hits = SCHEMES.filter(s => words.some(w => (s.name + ' ' + s.summary).toLowerCase().includes(w)));
    return { mode: 'keyword', reply: hits.slice(0, 3).map(s => `${s.name}: ${s.summary} Official: ${s.source}`).join('\n\n') || "I couldn't match that. Try the Check Eligibility tab, or ask about Mudra, Stand-Up India, PMEGP or education loans." };
  }
  throw new Error('This feature needs the backend and MongoDB running (demo mode only covers quick checks, search, EMI and the assistant).');
}
