import { html, ico, safeUrl, initials } from './ui.js';
import { t } from '../i18n/i18n.js';
import { store } from '../store.js';
import { money, fmtLongDate, fmtDateTime, toDate, countdownParts, available, pad2 } from '../utils/format.js';
import { eventStarted } from '../utils/site.js';
import { eventUrl } from '../utils/share.js';
import { waShare } from '../utils/whatsapp.js';
import { logout } from '../services/auth.js';
import { mapEmbedUrl, mapsUrlFor, readableOn, onAccent } from '../utils/invite.js';

const HEX = /^#[0-9A-Fa-f]{6}$/;
export const siteAccent = ev => (HEX.test(ev.accentColor || '') ? ev.accentColor : '#2563EB');
export const siteVars = ev => { const a = siteAccent(ev); return `--ac:${a};--ac-on:${onAccent(a)};--ac-l:${readableOn(a, '#0b1020')};`; };

export function saleState(ev, c) {
  const now = Date.now(), s = toDate(c.salesStart), e = toDate(ev.startAt);
  if (ev.salesPaused) return 'paused';
  if (available(c) <= 0) return 'soldout';
  if (s && now < s.getTime()) return 'soon';
  if (e && now > e.getTime()) return 'closed';
  return 'open';
}

const navLinks = (ev, { user, live }) => {
  const base = `#/e/${ev.slug || ''}`;
  if (live) return html`<span class="es-nav-r"><span class="es-link">${t('es.signIn')}</span><span class="es-btn sm">${t('es.register')}</span></span>`;
  if (user?.role === 'customer') return html`<span class="es-nav-r"><a class="es-link" href="${base}/account">${ico('user')} ${t('es.myAccount')}</a><button type="button" class="es-link" data-site-logout>${t('nav.logout')}</button></span>`;
  return html`<span class="es-nav-r"><a class="es-link" href="${base}/login">${t('es.signIn')}</a><a class="es-btn sm" href="${base}/register">${t('es.register')}</a></span>`;
};
const footer = (live) => html`<footer class="es-foot"><span>${t('es.poweredBy')}</span><a class="es-secret" href="${live ? '#' : '#/event-admin/login'}" ${live ? 'data-noop' : ''} title="${t('es.secretTitle')}">${ico('lock')} ${t('es.secret')}</a></footer>`;

export function siteFrame(ev, inner, { user, preview = false } = {}) {
  return html`<div class="es es-page" style="${siteVars(ev)}">${preview ? html`<div class="es-banner">${ico('eye')} <span>${t('es.previewBanner')}</span></div>` : ''}
  <header class="es-nav"><a class="es-brand" href="#/e/${ev.slug}">${ev.name || ''}</a>${navLinks(ev, { user })}</header>
  <main class="es-main es-narrow">${inner}</main>${footer(false)}</div>`;
}

export function wireSiteChrome(root, rerender) {
  root.addEventListener('click', async e => { if (e.target.closest('[data-site-logout]')) { await logout(); rerender?.(); } });
}

export function eventSiteHtml(ev, cats, { preview = false, live = false, user = null } = {}) {
  const poster = safeUrl(ev.posterUrl), url = ev.slug ? eventUrl(ev.slug) : '';
  const lang = store.lang || 'en';
  const venueOk = ev.venueName || ev.location;
  const maps = safeUrl(ev.mapsUrl) || (venueOk ? mapsUrlFor(ev) : '');
  const open = cats.some(c => saleState(ev, c) === 'open');
  const book = (c) => live ? '#' : `#/e/${ev.slug}/book${c ? `?cat=${c.id}` : ''}`;
  const ended = eventStarted(ev);
  const dateLine = ev.startAt ? `${fmtLongDate(ev.startAt)}${ev.startTime ? ` · ${ev.startTime}${ev.endTime ? '–' + ev.endTime : ''}` : ''}` : '';
  const lowest = cats.filter(c => Number(c.price) > 0).sort((a, b) => a.price - b.price)[0];
  return html`<div class="es" style="${siteVars(ev)}" data-live="${live ? 1 : 0}">
  ${preview ? html`<div class="es-banner">${ico('eye')} <span>${t('es.previewBanner')}</span></div>` : ''}
  <header class="es-nav"><span class="es-brand">${ev.name || ''}</span>${navLinks(ev, { user, live })}</header>
  <section class="es-hero">${poster ? html`<img class="es-bd" src="${poster}" alt="">` : ''}<div class="es-shade"></div>
    <div class="es-hero-in">
      <div class="es-copy">${ev.category ? html`<span class="es-chip">${ev.category}</span>` : ''}<h1>${ev.name || t('es.untitled')}</h1>
        <ul class="es-facts">${dateLine ? html`<li>${ico('calendar')} ${dateLine}</li>` : ''}${venueOk ? html`<li>${ico('pin')} ${[ev.venueName, ev.location].filter(Boolean).join(', ')}</li>` : ''}${lowest ? html`<li>${ico('ticket')} ${t('es.from', { price: money(lowest.price, ev.currency) })}</li>` : ''}</ul>
        <div class="es-cd" id="es-cd" aria-live="off"></div>
        <div class="es-cta">${cats.length ? html`<a class="es-btn" href="#es-tickets" data-jump="es-tickets">${ico('ticket')} ${t('es.getTickets')}</a>` : ''}${maps ? html`<a class="es-btn ghost" target="_blank" rel="noopener" href="${maps}">${ico('pin')} ${t('es.directions')}</a>` : ''}</div></div>
      <figure class="es-poster">${poster ? html`<img src="${poster}" alt="${ev.name || ''}">` : html`<div class="es-ph"><span>${initials(ev.name || 'E')}</span></div>`}</figure>
    </div></section>
  <main class="es-main">
    ${ev.description ? html`<section class="es-sec"><h2>${t('event.about')}</h2><p class="es-about">${ev.description}</p></section>` : ''}
    <section class="es-sec" id="es-tickets"><div class="es-sec-h"><h2>${t('event.tickets')}</h2>${open && !live ? html`<span class="es-live">${t('es.salesOpen')}</span>` : ''}</div>
      ${cats.length ? html`<div class="es-tks">${cats.map(c => { const st = saleState(ev, c), av = available(c); const pct = c.quantity ? Math.min(100, Math.round((c.quantity - av) / c.quantity * 100)) : 0; return html`<article class="es-tk ${st !== 'open' ? 'off' : ''}">
        <div class="es-tk-l"><span class="es-tk-adm">${t('es.admit')}</span><span class="es-tk-name">${c.name || t('es.ticket')}</span><span class="es-tk-price">${money(c.price || 0, ev.currency)}</span></div>
        <div class="es-tk-r"><p class="es-tk-d">${c.description || ''}</p>
          <div class="es-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
          <div class="es-tk-m"><span>${av > 0 && av <= 10 ? t('event.left', { n: av }) : t('es.available', { n: av })}</span>${st === 'soon' ? html`<span>${t('es.opensAt', { d: fmtDateTime(c.salesStart) })}</span>` : html`<span>${t('es.closesAtStart')}</span>`}</div>
          ${st === 'open' ? html`<a class="es-btn block" href="${book(c)}" ${live ? 'data-noop' : ''}>${t('event.book')}</a>` : html`<button class="es-btn block" disabled>${t('event.state.' + st)}</button>`}</div></article>`; })}</div>` : html`<p class="es-muted">${t('es.noTickets')}</p>`}</section>
    ${(ev.gallery || []).length ? html`<section class="es-sec"><h2>${t('event.gallery')}</h2><div class="es-gal">${ev.gallery.map(g => html`<button type="button" class="es-g" data-zoom="${safeUrl(g)}"><img loading="lazy" src="${safeUrl(g)}" alt=""></button>`)}</div></section>` : ''}
    ${venueOk ? html`<section class="es-sec es-where"><div><h2>${t('event.where')}</h2><p class="es-venue">${ev.venueName || ''}</p><p class="es-muted">${ev.location || ''}</p>${maps ? html`<a class="es-btn ghost dark" target="_blank" rel="noopener" href="${maps}">${ico('pin')} ${t('event.openMap')}</a>` : ''}</div>
      <a class="es-map" href="${maps}" target="_blank" rel="noopener" aria-label="${t('event.openMap')}">${live ? html`<span class="es-map-slot" data-map="${mapEmbedUrl(ev, lang)}"></span>` : html`<iframe title="map" loading="lazy" tabindex="-1" referrerpolicy="no-referrer-when-downgrade" src="${mapEmbedUrl(ev, lang)}"></iframe>`}<span class="es-map-chip">${ico('pin')} ${t('inv.map')}</span></a></section>` : ''}
    ${url ? html`<section class="es-sec es-share"><h2>${t('event.share')}</h2><div class="es-copy-line"><span>${url}</span><button type="button" class="es-btn sm ghost dark" data-copy="${url}">${ico('copy')}</button></div><a class="es-btn wa" target="_blank" rel="noopener" href="${waShare(`${ev.name} — ${url}`)}">${ico('whatsapp')} WhatsApp</a></section>` : ''}
  </main>
  ${footer(live)}</div>`;
}

export function wireEventSite(root, ev, cleanup) {
  const cd = root.querySelector('#es-cd');
  const tick = () => {
    if (!cd || !ev.startAt) return; const p = countdownParts(ev.startAt);
    cd.innerHTML = p.done ? `<div><b>✓</b><span>${t('event.started')}</span></div>` : [['days', p.days], ['hours', p.hours], ['mins', p.mins], ['secs', p.secs]].map(([k, v]) => `<div><b>${pad2(v)}</b><span>${t('event.cd.' + k)}</span></div>`).join('');
  };
  tick(); const id = setInterval(tick, 1000); id?.unref?.(); cleanup?.(() => clearInterval(id));
  root.addEventListener('click', e => {
    if (e.target.closest('[data-noop]')) e.preventDefault();
    const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); root.querySelector('#' + j.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    const z = e.target.closest('[data-zoom]'); if (z) { const b = document.createElement('div'); b.className = 'es-lb'; b.innerHTML = '<img alt="">'; b.firstChild.src = z.dataset.zoom; b.onclick = () => b.remove(); document.body.appendChild(b); }
  });
  const slot = root.querySelector('[data-map]');
  const mt = slot ? setTimeout(() => { const f = document.createElement('iframe'); f.title = 'map'; f.tabIndex = -1; f.src = slot.dataset.map; slot.replaceWith(f); }, 700) : 0;
  mt?.unref?.();
  return () => { clearInterval(id); clearTimeout(mt); };
}
