import { store, setTheme, setLang, setPalette, PALETTES } from '../store.js';
import { isConfigured } from '../firebase/init.js';
import { homeFor, hasPortal, logout } from '../services/auth.js';
import { html, mount, ico, raw, brandHtml, avatarHtml } from './ui.js';
import { t } from '../i18n/i18n.js';

// [key, path, icon]; labels come from i18n key nav.<layout>.<key>
const NAV = {
  organizer: [['dashboard', '/organizer', 'dashboard'], ['create', '/organizer/create', 'plus'], ['invitations', '/organizer/invitations', 'mailopen'], ['contributions', '/organizer/contributions', 'handshake'], ['vendors', '/organizer/vendors', 'search'], ['mybookings', '/organizer/vendor-bookings', 'file'], ['vendor', '/vendor', 'sparkle'], ['payments', '/organizer/activations', 'receipt'], ['account', '/organizer/account', 'user']],
  master: [['overview', '/master', 'dashboard'], ['organizers', '/master/organizers', 'users'], ['events', '/master/websites', 'calendar'], ['payments', '/master/activations', 'receipt'], ['invitations', '/master/invitations', 'mailopen'], ['contributions', '/master/contributions', 'handshake'], ['vendors', '/master/vendors', 'building'], ['revenue', '/master/revenue', 'money'], ['settings', '/master/settings', 'settings'], ['logs', '/master/logs', 'activity']],
  vendor: [['overview', '/vendor', 'dashboard'], ['bookings', '/vendor/bookings', 'calendar'], ['earnings', '/vendor/earnings', 'money'], ['packages', '/vendor/packages', 'sparkle'], ['settings', '/vendor/settings', 'settings'], ['organizer', '/organizer', 'users']],
  eventAdmin: [['overview', '/event-admin', 'dashboard'], ['bookings', '/event-admin/bookings', 'file'], ['payments', '/event-admin/payments', 'check'], ['tickets', '/event-admin/tickets', 'ticket'], ['scanner', '/event-admin/scanner', 'scan'], ['attendees', '/event-admin/attendees', 'users'], ['reports', '/event-admin/analytics', 'chart'], ['settings', '/event-admin/settings', 'settings']],
};
let current = { key: null };
const root = () => document.getElementById('app');

const paletteMenu = () => html`<div class="dd"><button class="iconbtn" data-dd aria-haspopup="menu" aria-label="${t('common.palette')}" title="${t('common.palette')}"><span class="pal-dot" style="background:${(PALETTES.find(x => x[0] === store.palette) || PALETTES[0])[1]}"></span></button>
  <div class="dd-menu pal-menu" role="menu"><div class="pal-title">${t('common.palette')}</div><div class="pal-grid">${PALETTES.map(([k, c]) => html`<button role="menuitem" data-act="palette" data-p="${k}" class="pal-sw ${store.palette === k ? 'on' : ''}" style="--c:${c}" aria-label="${k}" title="${k}"></button>`)}</div></div></div>`;
const themeBtn = () => html`${paletteMenu()}<button class="iconbtn" data-act="theme" aria-label="${t('common.theme')}" title="${t('common.theme')}">${ico(store.theme === 'dark' ? 'sun' : 'moon')}</button>`;
const langMenu = () => html`<div class="dd"><button class="iconbtn" data-dd aria-haspopup="menu" aria-label="${t('common.language')}">${ico('languages')}<span>${store.lang === 'sw' ? 'SW' : 'EN'}</span>${ico('chevronD')}</button>
  <div class="dd-menu" role="menu"><button role="menuitem" data-act="lang-set" data-lang="en" class="${store.lang === 'en' ? 'on' : ''}">English</button><button role="menuitem" data-act="lang-set" data-lang="sw" class="${store.lang === 'sw' ? 'on' : ''}">Kiswahili</button></div></div>`;
const banner = () => (isConfigured ? '' : html`<div class="banner">${t('common.notConfigured')}</div>`);
const footer = () => html`<footer class="site-footer">${t('footer.created')}</footer>`;

function landingShell() {
  return html`${banner()}<div class="landing"><div class="top">${brandHtml('#/')}<div class="row gap-sm">${langMenu()}${themeBtn()}</div></div><main id="outlet" class="center-box"></main>${footer()}</div>`;
}
function authShell() {
  return html`${banner()}<div class="auth"><aside class="panel"><div>${brandHtml('#/')}<h2>${t('auth.panelTitle')}</h2><p>${t('auth.panelText')}</p>
    <ul><li>${ico('shield')} ${t('auth.p1')}</li><li>${ico('ticket')} ${t('auth.p2')}</li><li>${ico('qr')} ${t('auth.p3')}</li></ul></div><small style="color:#8190b8">${t('footer.created')}</small></aside>
    <div class="form-side"><div class="form-top">${langMenu()}${themeBtn()}</div><div class="form-box"><div class="mobile-brand">${brandHtml('#/')}</div><main id="outlet"></main></div><div class="foot-note"><a href="#/">${t('nav.home')}</a> · ${t('footer.created')}</div></div></div>`;
}
function publicShell() {
  const u = store.user;
  return html`${banner()}<header class="site-header"><div class="inner">${brandHtml('#/')}<nav class="nav" aria-label="Main"><a class="link" href="#/vendors">${t('vc.navVendors')}</a>${hasPortal(u) ? html`<a class="link" href="#${homeFor(u)}">${t('nav.dashboard')}</a>` : html`<a class="link" href="#/login">${t('nav.login')}</a>`}${langMenu()}${themeBtn()}</nav></div></header><main class="main" id="outlet"></main>${footer()}`;
}
function dashShell(layout) {
  const u = store.user, p = u?.profile || {};
  const name = p.fullName || u?.email || '';
  return html`<div class="dash ws-${layout}"><div class="sidebar-back" id="sb-back" data-act="menu"></div>
    <aside class="sidebar" id="sidebar">${brandHtml(`#${homeFor(u)}`)}<div class="role">${t('layout.' + layout)}</div>
      ${NAV[layout].map(([k, path, i]) => html`<a class="item" data-nav="${k}" href="#${path}">${ico(i)}<span>${t('nav.' + layout + '.' + k)}</span></a>`)}
      <div class="foot">${t('footer.created')}</div></aside>
    <div class="dash-main"><div class="topbar"><div class="row gap-sm" style="min-width:0"><button class="iconbtn menu-btn" data-act="menu" aria-label="${t('common.menu')}">${ico('menu')}</button><span class="title" id="page-title"></span></div>
      <div class="row gap-sm">${langMenu()}${themeBtn()}
        <div class="dd"><button class="iconbtn user-btn" data-dd style="padding:.2rem .5rem .2rem .25rem" aria-label="${t('common.account')}">${avatarHtml(name, p.photoUrl)}<span class="who small">${name}</span>${ico('chevronD')}</button>
          <div class="dd-menu" role="menu"><div class="small muted" style="padding:.5rem .75rem"><b style="color:var(--text)">${name}</b><br>${u?.email || ''}</div><hr>
            ${layout === 'organizer' || layout === 'vendor' ? html`<a role="menuitem" href="#/organizer/account">${ico('user')} ${t('nav.organizer.account')}</a>` : ''}<button role="menuitem" data-act="logout">${ico('logout')} ${t('nav.logout')}</button></div></div></div></div>
      <main class="dash-content" id="outlet"></main></div></div>`;
}
function siteShell() {
  return html`${banner()}<div class="site-top">${langMenu()}</div><main id="outlet"></main>`;
}
function bareShell() {
  return html`${banner()}<div class="bare-top">${langMenu()}${themeBtn()}</div><main id="outlet"></main>`;
}
const SHELLS = { landing: landingShell, auth: authShell, public: publicShell, bare: bareShell, site: siteShell };

// Returns the outlet for the route's layout, rebuilding the shell only when something visible in it changed.
export function renderLayout(route) {
  const layout = route.layout || 'public';
  const key = [layout, store.lang, store.theme, store.user?.uid, store.user?.role, store.user?.profile?.status, store.user?.profile?.fullName, store.user?.profile?.photoUrl].join('|');
  if (current.key !== key || !document.getElementById('outlet')) { mount(root(), (SHELLS[layout] || (() => dashShell(layout)))(layout)); current.key = key; }
  document.querySelectorAll('.sidebar a.item').forEach(a => { const on = a.dataset.nav === route.nav; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const title = document.getElementById('page-title'); if (title && route.title) title.textContent = t(route.title);
  document.getElementById('sidebar')?.classList.remove('open'); document.getElementById('sb-back')?.classList.remove('open');
  document.querySelectorAll('.dd.open').forEach(d => d.classList.remove('open'));
  return document.getElementById('outlet');
}
export function initLayoutEvents() {
  document.addEventListener('click', async e => {
    const dd = e.target.closest('[data-dd]');
    if (dd) { const box = dd.closest('.dd'); const was = box.classList.contains('open'); document.querySelectorAll('.dd.open').forEach(d => d.classList.remove('open')); if (!was) box.classList.add('open'); return; }
    if (!e.target.closest('.dd-menu')) document.querySelectorAll('.dd.open').forEach(d => d.classList.remove('open'));
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'theme') { setTheme(store.theme === 'dark' ? 'light' : 'dark'); document.dispatchEvent(new Event('lite:rerender')); }
    if (act === 'palette') { setPalette(b.dataset.p); const c = (PALETTES.find(x => x[0] === b.dataset.p) || PALETTES[0])[1]; document.querySelectorAll('.pal-dot').forEach(d => { d.style.background = c; }); document.querySelectorAll('.pal-sw').forEach(x => x.classList.toggle('on', x.dataset.p === b.dataset.p)); }
    if (act === 'lang-set') { setLang(b.dataset.lang); document.dispatchEvent(new Event('lite:rerender')); }
    if (act === 'menu') { document.getElementById('sidebar')?.classList.toggle('open'); document.getElementById('sb-back')?.classList.toggle('open'); }
    if (act === 'logout') { await logout(); location.hash = '#/'; document.dispatchEvent(new Event('lite:rerender')); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.dd.open').forEach(d => d.classList.remove('open')); });
}
