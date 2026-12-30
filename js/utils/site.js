export const GRACE_MS = 2 * 86400000;
const when = v => (v?.toDate ? v.toDate() : v?.seconds ? new Date(v.seconds * 1000) : v ? new Date(v) : null);
export function expiresAtOf(ev) {
  const x = when(ev?.expiresAt); if (x && !isNaN(x)) return x;
  const e = when(ev?.endAt); return e && !isNaN(e) ? new Date(e.getTime() + GRACE_MS) : null;
}
export const siteExpired = ev => { const x = expiresAtOf(ev); return !!x && Date.now() >= x.getTime(); };
export const siteStatus = ev => (ev?.status === 'ACTIVE' && siteExpired(ev) ? 'EXPIRED' : ev?.status);
export const eventEnded = ev => { const e = when(ev?.endAt); return !!e && Date.now() >= e.getTime(); };
export const eventStarted = ev => { const e = when(ev?.startAt); return !!e && Date.now() >= e.getTime(); };
