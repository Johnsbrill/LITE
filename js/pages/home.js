import { html, mount, ico, raw, brandMarkSvg } from '../components/ui.js';
import { t } from '../i18n/i18n.js';
import { store } from '../store.js';
import { ambientParticles } from '../utils/fx.js';
import { homeFor, hasPortal } from '../services/auth.js';

// Landing page: brand + clear actions only. No fake stats/testimonials.
export function render({ outlet }) {
  const u = store.user;
  mount(outlet, html`<div class="landing-hero">
    <div class="landing-copy">
      <span class="eyebrow">${t('home.eyebrow')}</span>
      <h1>${t('home.title')}</h1>
      <p class="lead">${t('home.lead')}</p>
      <div class="actions">
        ${hasPortal(u)
          ? html`<a class="btn lg" href="#${homeFor(u)}">${t('nav.dashboard')} ${ico('arrowR')}</a>`
          : html`<a class="btn lg" href="#/register">${t('home.create')} ${ico('arrowR')}</a><a class="btn secondary lg" href="#/login">${t('nav.login')}</a>`}
        <a class="btn ghost lg" href="#/vendors">${ico('handshake')} ${t('vc.navVendors')}</a>
      </div>
      <div class="landing-trust">
        <span>${ico('shield')} ${t('home.trust1')}</span>
        <span>${ico('ticket')} ${t('home.trust2')}</span>
        <span>${ico('scan')} ${t('home.trust3')}</span>
      </div>
    </div>
    <div class="landing-panel" aria-hidden="true">
      <div class="lp-panel lp-panel-main">
        <div class="lp-top"><span class="lp-dot"></span><span class="lp-label">${t('home.panelTitle')}</span></div>
        <div class="lp-metric"><span class="lp-k">${t('home.panelK1')}</span><span class="lp-v">${t('home.panelV1')}</span></div>
        <div class="lp-metric"><span class="lp-k">${t('home.panelK2')}</span><span class="lp-v">${t('home.panelV2')}</span></div>
        <div class="lp-metric"><span class="lp-k">${t('home.panelK3')}</span><span class="lp-v">${t('home.panelV3')}</span></div>
        <div class="lp-bars"><i style="width:72%"></i><i style="width:48%"></i><i style="width:86%"></i></div>
      </div>
      <div class="lp-panel lp-panel-side">
        <div class="lp-side-row"><span class="lp-badge">${t('status.PENDING_VERIFICATION')}</span><span class="lp-mono">LTE-8F2K9A</span></div>
        <div class="lp-side-row"><span class="muted small">${t('home.panelK2')}</span><b>${t('home.panelReview')}</b></div>
      </div>
    </div>
  </div>
  <section class="lp-section"><div class="lp-wrap"><h2>${t('home.svcTitle')}</h2><p class="muted">${t('home.svcSub')}</p>
    <div class="lp-grid">
      <article class="lp-card"><span class="ci">${ico('ticket')}</span><h3>${t('svc.ticket')}</h3><p>${t('home.svcTicket')}</p><span class="badge success plain">${t('common.available')}</span></article>
      <article class="lp-card"><span class="ci">${ico('mailopen')}</span><h3>${t('svc.invitation')}</h3><p>${t('home.svcInvite')}</p><span class="badge success plain">${t('common.available')}</span></article>
      <article class="lp-card"><span class="ci">${ico('handshake')}</span><h3>${t('svc.contribution')}</h3><p>${t('svc.contribution.d')}</p><span class="badge success plain">${t('common.available')}</span></article>
      <article class="lp-card"><span class="ci">${ico('images')}</span><h3>${t('svc.memory')}</h3><p>${t('svc.memory.d')}</p><span class="badge info plain">${t('common.comingSoon')}</span></article>
    </div></div></section>
  <section class="lp-section alt"><div class="lp-wrap"><h2>${t('home.howTitle')}</h2>
    <ol class="lp-steps">${[1, 2, 3, 4].map(n => html`<li><span class="n">${n}</span><div><b>${t('home.how' + n)}</b><p>${t('home.how' + n + 'd')}</p></div></li>`)}</ol></div></section>`);
  const stop = ambientParticles(outlet.querySelector('.landing-hero'), { count: 54 });
  window.addEventListener('hashchange', stop, { once: true });
}
