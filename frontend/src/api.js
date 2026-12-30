import { offlineApi } from './offline';
export const net = { offline: false, subs: new Set() };
const setOff = v => { if (net.offline !== v) { net.offline = v; net.subs.forEach(f => f(v)); } };
export const auth = {
  get token() { try { return localStorage.getItem('sm_token'); } catch (e) { return null; } },
  set(t) { try { t ? localStorage.setItem('sm_token', t) : localStorage.removeItem('sm_token'); } catch (e) { /* storage blocked */ } },
};
// api(url) = GET, api(url, body) = POST, api(url, body, 'PUT'|'DELETE'). Falls back to demo mode for the original public endpoints if the backend is down.
export async function api(url, body, method) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth.token) headers.Authorization = 'Bearer ' + auth.token;
  let r;
  try {
    r = await fetch('/api' + url, { method: method || (body === undefined ? 'GET' : 'POST'), headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) { setOff(true); return offlineApi(url, body || {}); }
  let j = null;
  try { j = await r.json(); } catch (e) { /* non-JSON */ }
  if (r.status === 503 || (!r.ok && j === null)) { setOff(true); return offlineApi(url, body || {}); }
  if (r.status === 401 && auth.token) { auth.set(null); window.dispatchEvent(new Event('sm-logout')); }
  if (!r.ok) { const e = new Error((j && j.error) || 'Request failed (' + r.status + ')'); e.fields = j && j.fields; throw e; }
  setOff(false); return j;
}
