import { store } from './store.js';
import { homeFor, hasPortal } from './services/auth.js';
import { renderLayout } from './components/layouts.js';
import { mount, spinner, alertBox, html } from './components/ui.js';
import { t } from './i18n/i18n.js';

// auth: null=public | 'guest'=only signed-out | 'organizerAny' | 'organizer'(approved) | 'master' | 'eventAdmin'
const R = (path, load, o = {}) => ({ path, load, layout: 'public', ...o });
export const routes = [
  R('/', () => import('./pages/home.js'), { layout: 'landing' }),
  R('/register', () => import('./pages/register.js'), { layout: 'auth', auth: 'guest' }),
  R('/login', () => import('./pages/login.js'), { layout: 'auth', auth: 'guest' }),
  R('/pending', () => import('./pages/pending.js'), { auth: 'organizerAny' }),
  R('/e/:slug', () => import('./pages/publicEvent.js'), { layout: 'site' }),
  R('/e/:slug/book', () => import('./pages/book.js'), { layout: 'site' }),
  R('/e/:slug/login', () => import('./pages/site/auth.js'), { layout: 'site', props: { mode: 'login' } }),
  R('/e/:slug/register', () => import('./pages/site/auth.js'), { layout: 'site', props: { mode: 'register' } }),
  R('/e/:slug/account', () => import('./pages/site/account.js'), { layout: 'site' }),
  R('/e/:slug/pay/:reference', () => import('./pages/pay.js'), { layout: 'site' }),
  R('/e/:slug/tickets/:reference', () => import('./pages/tickets.js'), { layout: 'site' }),
  R('/vendors', () => import('./pages/vendors/directory.js'), { props: { base: '/vendors' } }),
  R('/vendors/:id', () => import('./pages/vendors/detail.js'), { props: { base: '/vendors' } }),
  R('/i/:id', () => import('./pages/invite.js'), { layout: 'bare' }),
  R('/i/:id/:gid', () => import('./pages/invite.js'), { layout: 'bare' }),
  R('/c/:id', () => import('./pages/contribute.js'), { layout: 'bare' }),
  R('/c/:id/:mid', () => import('./pages/contribute.js'), { layout: 'bare' }),
  R('/event-admin/login', () => import('./pages/eventAdmin/login.js'), { layout: 'auth', auth: 'guestEA' }),
  // Organizer workspace
  ...[['', 'overview', 'dashboard'], ['/create', 'createEvent', 'create'], ['/activations', 'activationList', 'payments'], ['/activation/:eventId', 'activation', 'payments'], ['/account', 'account', 'account']]
    .map(([p, f, nav]) => R('/organizer' + p, () => import(`./pages/organizer/${f}.js`), { layout: 'organizer', auth: 'organizer', nav, title: 'nav.organizer.' + nav })),
  ...[['/invitations', 'invitations'], ['/invitation/new', 'invitationEdit'], ['/invitation/:id', 'invitationManage'], ['/invitation/:id/edit', 'invitationEdit'], ['/invitation/:id/pay', 'invitationPay'], ['/invitation/:id/scan', 'invitationScan']]
    .map(([p, f]) => R('/organizer' + p, () => import(`./pages/organizer/${f}.js`), { layout: 'organizer', auth: 'organizer', nav: 'invitations', title: 'nav.organizer.invitations' })),
  ...[['/contributions', 'contributions'], ['/contribution/new', 'contributionEdit'], ['/contribution/:id', 'contributionManage'], ['/contribution/:id/edit', 'contributionEdit']]
    .map(([p, f]) => R('/organizer' + p, () => import(`./pages/organizer/${f}.js`), { layout: 'organizer', auth: 'organizer', nav: 'contributions', title: 'nav.organizer.contributions' })),
  R('/organizer/vendors', () => import('./pages/vendors/directory.js'), { layout: 'organizer', auth: 'organizer', nav: 'vendors', title: 'nav.organizer.vendors', props: { base: '/organizer/vendors' } }),
  R('/organizer/vendors/:id', () => import('./pages/vendors/detail.js'), { layout: 'organizer', auth: 'organizer', nav: 'vendors', title: 'nav.organizer.vendors', props: { base: '/organizer/vendors' } }),
  R('/organizer/vendor', null, { auth: 'organizer', redirect: '/vendor' }),
  R('/organizer/vendor-bookings', () => import('./pages/organizer/vendorBookings.js'), { layout: 'organizer', auth: 'organizer', nav: 'mybookings', title: 'nav.organizer.mybookings' }),
  R('/vendor', () => import('./pages/vendor/overview.js'), { layout: 'vendor', auth: 'organizer', nav: 'overview', title: 'nav.vendor.overview' }),
  R('/vendor/setup', () => import('./pages/vendor/settings.js'), { layout: 'vendor', auth: 'organizer', nav: 'settings', title: 'nav.vendor.settings' }),
  R('/vendor/settings', () => import('./pages/vendor/settings.js'), { layout: 'vendor', auth: 'organizer', nav: 'settings', title: 'nav.vendor.settings' }),
  R('/vendor/bookings', () => import('./pages/vendor/bookings.js'), { layout: 'vendor', auth: 'organizer', nav: 'bookings', title: 'nav.vendor.bookings' }),
  R('/vendor/earnings', () => import('./pages/vendor/earnings.js'), { layout: 'vendor', auth: 'organizer', nav: 'earnings', title: 'nav.vendor.earnings' }),
  R('/vendor/packages', () => import('./pages/vendor/packages.js'), { layout: 'vendor', auth: 'organizer', nav: 'packages', title: 'nav.vendor.packages' }),
  R('/master/vendors', () => import('./pages/master/vendors.js'), { layout: 'master', auth: 'master', nav: 'vendors', title: 'nav.master.vendors' }),
  R('/master/contributions', () => import('./pages/master/contributions.js'), { layout: 'master', auth: 'master', nav: 'contributions', title: 'nav.master.contributions' }),
  // Master Admin workspace
  ...[['', 'overview', 'overview'], ['/organizers', 'organizers', 'organizers', { status: 'ALL' }], ['/approvals', 'organizers', 'organizers', { status: 'PENDING' }], ['/websites', 'websites', 'events', { status: 'ALL' }], ['/active-websites', 'websites', 'events', { status: 'ACTIVE' }], ['/suspended-websites', 'websites', 'events', { status: 'SUSPENDED' }], ['/activations', 'activations', 'payments'], ['/invitations', 'invitations', 'invitations'], ['/revenue', 'revenue', 'revenue'], ['/settings', 'settings', 'settings', { section: 'payment' }], ['/payment-settings', 'settings', 'settings', { section: 'payment' }], ['/system', 'settings', 'settings', { section: 'system' }], ['/logs', 'logs', 'logs']]
    .map(([p, f, nav, props]) => R('/master' + p, () => import(`./pages/master/${f}.js`), { layout: 'master', auth: 'master', nav, title: 'nav.master.' + nav, props })),
  // Event Admin workspace
  ...[['', 'overview', 'overview'], ['/bookings', 'bookings', 'bookings'], ['/payments', 'payments', 'payments'], ['/tickets', 'tickets', 'tickets'], ['/scanner', 'scanner', 'scanner'], ['/attendees', 'attendees', 'attendees'], ['/analytics', 'analytics', 'reports'], ['/settings', 'settings', 'settings']]
    .map(([p, f, nav]) => R('/event-admin' + p, () => import(`./pages/eventAdmin/${f}.js`), { layout: 'eventAdmin', auth: 'eventAdmin', nav, title: 'nav.eventAdmin.' + nav })),
  // Older organizer URLs now live inside the simplified dashboard
  ...['/events', '/websites', '/admins', '/analytics'].map(p => R('/organizer' + p, null, { auth: 'organizer', redirect: '/organizer' })),
  ...['/profile', '/settings'].map(p => R('/organizer' + p, null, { auth: 'organizer', redirect: '/organizer/account' })),
];
const compiled = routes.map(r => ({ r, re: new RegExp('^' + r.path.replace(/:[^/]+/g, '([^/]+)') + '/?$'), keys: [...r.path.matchAll(/:([^/]+)/g)].map(m => m[1]) }));
export function parseHash() { const h = location.hash.slice(1) || '/'; const i = h.indexOf('?'); return { path: i < 0 ? h : h.slice(0, i), query: Object.fromEntries(new URLSearchParams(i < 0 ? '' : h.slice(i + 1))) }; }
function match(path) { for (const c of compiled) { const m = path.match(c.re); if (m) return { route: c.r, params: Object.fromEntries(c.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) }; } return null; }
export function navigate(path, { replace = false } = {}) {
  const target = '#' + path;
  if (location.hash === target) return render();
  if (replace) location.replace(target); else location.hash = path;
}

function guard(route) {
  const u = store.user, a = route.auth; if (!a) return null;
  if (a === 'guest') return hasPortal(u) ? homeFor(u) : null;
  if (a === 'guestEA') return u?.role === 'eventAdmin' ? '/event-admin' : null;
  if (!u) return a === 'eventAdmin' ? '/event-admin/login' : '/login';
  if (a === 'organizerAny') return u.role === 'organizer' ? (['PENDING','REJECTED', 'SUSPENDED', 'DISABLED'].includes(u.profile?.status) ? null : '/organizer') : homeFor(u);
  if (a === 'organizer') return u.role !== 'organizer' ? homeFor(u) : (['PENDING','REJECTED', 'SUSPENDED', 'DISABLED'].includes(u.profile?.status) ? '/pending' : null);
  return u.role === a ? null : homeFor(u);
}

let token = 0, cleanups = [], lastPath = null;
export async function render() {
  const my = ++token; cleanups.forEach(f => { try { f(); } catch { /* ignore */ } }); cleanups = [];
  const { path, query } = parseHash(); const m = match(path);
  const route = m?.route || { layout: 'public', load: () => import('./pages/notFound.js') };
  const redirect = guard(route) || route.redirect;
  if (redirect && redirect !== path) { navigate(redirect, { replace: true }); return; }
  const outlet = renderLayout(route); mount(outlet, spinner());
  document.title = 'LITE — Lighton Events';
  try {
    const mod = await route.load(); if (my !== token) return;
    await mod.render({ outlet, params: m?.params || {}, query, props: route.props || {}, user: store.user, cleanup: f => cleanups.push(f), navigate, rerender: render });
  } catch (e) { console.error(e); if (my === token) mount(outlet, html`<div class="card">${alertBox(e.message || t('common.error'), 'danger')}</div>`); }
  if (path !== lastPath) window.scrollTo(0, 0); lastPath = path;
  window.__liteReady?.();
}
const FIELD = 'input:not([type=password]):not([type=file]):not([type=hidden]):not([type=radio]),textarea,select';
function snapshot() {
  const out = {}; document.querySelectorAll('#outlet ' + FIELD.split(',').join(', #outlet ')).forEach(e => { const k = e.id || e.name; if (k) out[k] = e.type === 'checkbox' ? e.checked : e.value; });
  return { path: parseHash().path, out };
}
function restore(snap) {
  if (!snap || snap.path !== parseHash().path) return;
  document.querySelectorAll('#outlet ' + FIELD.split(',').join(', #outlet ')).forEach(e => {
    const k = e.id || e.name; if (!k || !(k in snap.out)) return; const v = snap.out[k];
    if (e.type === 'checkbox') { if (e.checked !== v) { e.checked = v; e.dispatchEvent(new Event('change', { bubbles: true })); } return; }
    if (v !== '' && e.value !== v && !e.readOnly && !e.disabled) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
  });
}
async function rerender() {
  const snap = snapshot(); sessionStorage.setItem('lite.keep', '1');
  try { await render(); } finally { sessionStorage.removeItem('lite.keep'); }
  restore(snap);
}
export function startRouter() { window.addEventListener('hashchange', render); document.addEventListener('lite:rerender', rerender); return render(); }
