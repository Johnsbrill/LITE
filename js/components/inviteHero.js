import { html, ico, safeUrl, raw } from './ui.js';
import { t } from '../i18n/i18n.js';
import { store } from '../store.js';
import { typeLabel } from '../utils/types.js';
import { fmtPlainDate, fmtTime, DESIGN_ACCENT, DESIGN_BG, readableOn, onAccent, eventTimestamp, countdownParts, mapEmbedUrl, mapsUrlFor } from '../utils/invite.js';

const pad = n => String(n).padStart(2, '0');
let ticker = 0;
function tick() {
  const nodes = document.querySelectorAll('.iv-cd[data-ts]');
  if (!nodes.length) { clearInterval(ticker); ticker = 0; return; }
  nodes.forEach(n => {
    const p = countdownParts(Number(n.dataset.ts));
    if (!p) { n.classList.add('done'); n.innerHTML = `<span class="cd-done">${t('inv.cd.today')}</span>`; return; }
    [p.days, p.hours, p.mins, p.secs].forEach((v, i) => { const b = n.querySelectorAll('b')[i]; if (b && b.textContent !== (i ? pad(v) : String(v))) b.textContent = i ? pad(v) : String(v); });
  });
}
const ensureTicker = () => { if (!ticker) ticker = setInterval(tick, 1000); };
const countdown = ts => {
  if (!ts) return '';
  const p = countdownParts(ts); ensureTicker();
  if (!p) return html`<div class="iv-cd done" data-ts="${ts}"><span class="cd-done">${t('inv.cd.today')}</span></div>`;
  return html`<div class="iv-cd" data-ts="${ts}" role="timer"><span><b>${p.days}</b><i>${t('inv.cd.days')}</i></span><span><b>${pad(p.hours)}</b><i>${t('inv.cd.hours')}</i></span><span><b>${pad(p.mins)}</b><i>${t('inv.cd.mins')}</i></span><span><b>${pad(p.secs)}</b><i>${t('inv.cd.secs')}</i></span></div>`;
};

const hex = (c, d) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : d);

const flower = (c, n = 6) => `<svg viewBox="0 0 120 120" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<ellipse cx="60" cy="32" rx="14" ry="26" fill="${c}" opacity=".85" transform="rotate(${(360 / n) * i} 60 60)"/>`).join('')}<circle cx="60" cy="60" r="11" fill="#fff" opacity=".9"/><circle cx="60" cy="60" r="6" fill="${c}"/></svg>`;
const leaf = c => `<svg viewBox="0 0 60 120" aria-hidden="true"><path d="M30 118C6 86 6 40 30 4c24 36 24 82 0 114z" fill="${c}" opacity=".75"/><path d="M30 14v100" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none"/></svg>`;

function decor(id, ac) {
  if (id === 'floral') return `<i class="d d1">${flower(ac)}</i><i class="d d2">${leaf('#6c9a7a')}</i><i class="d d3">${flower('#9db9d9', 5)}</i><i class="d d4">${leaf('#7fa88c')}</i><i class="d d5">${flower('#c7d8ec', 5)}</i>`;
  if (id === 'blush') return `<i class="d d1">${flower('#c773a9')}</i><i class="d d2">${flower('#e7a8cf', 5)}</i><i class="d d3">${leaf('#9a7fc0')}</i><i class="d d4">${flower('#b5307a', 5)}</i>` + Array.from({ length: 9 }, (_, i) => `<b class="petal" style="--i:${i}"></b>`).join('');
  if (id === 'cream') return `<i class="d d1">${flower('#d9b873', 7)}</i><i class="d d2">${leaf('#c9a85c')}</i><i class="d d3">${flower('#efe0bf', 6)}</i>` + Array.from({ length: 12 }, (_, i) => `<b class="dust" style="--i:${i}"></b>`).join('');
  if (id === 'royal' || id === 'emerald' || id === 'gold') return Array.from({ length: 14 }, (_, i) => `<b class="dust" style="--i:${i}"></b>`).join('');
  if (id === 'wine') return '<i class="lace"></i><i class="flap"></i>';
  return '';
}

export function inviteHeroHtml(inv, { guest = null, slot = '', compact = false, thumb = false, map = false } = {}) {
  const lang = store.lang, id = inv.template || 'royal', ac = hex(inv.accent, DESIGN_ACCENT[id] || '#2563EB');
  const cover = safeUrl(inv.coverUrl);
  const date = inv.date ? fmtPlainDate(inv.date, lang, 'full') : t('inv.pv.date');
  const time = inv.time ? fmtTime(inv.time, lang) : '--:--';
  const bg = DESIGN_BG[id] || '#ffffff', act = readableOn(ac, bg), btx = onAccent(ac), ts = eventTimestamp(inv.date, inv.time);
  const place = [inv.venueName || t('inv.pv.venue'), inv.location].filter(Boolean).join(' · ');
  return html`<div class="iv-box"><article class="iv dz-${id} ${compact ? 'compact' : ''}" style="--ac:${ac};--act:${act};--btn-tx:${btx}">
    <div class="iv-fx" aria-hidden="true">${raw(decor(id, ac))}</div>
    <div class="iv-photo"><div class="iv-img ${cover ? '' : 'noimg'}" ${cover ? html`style="background-image:url('${cover}')"` : ''}></div></div>
    <div class="iv-main">
      <span class="iv-pill">✦ ${inv.eventType ? typeLabel(inv.eventType) : t('inv.pv.kind')}</span>
      <p class="iv-kicker">${t('inv.hero.kicker')}</p>
      ${guest ? html`<p class="iv-dear">${t('inv.dear')} <b>${guest.name}</b></p>` : ''}
      <h1 class="iv-title">${inv.title || t('inv.pv.title')}</h1>
      ${inv.hosts ? html`<p class="iv-hosts">${inv.hosts}</p>` : ''}
      ${inv.message ? html`<p class="iv-msg">${inv.message}</p>` : ''}
      <ul class="iv-meta"><li>${ico('calendar')}<span><b>${date}</b><em>${time}</em></span></li><li>${ico('pin')}<span><b>${place}</b>${inv.dressCode ? html`<em>${t('inv.dressCode')}: ${inv.dressCode}</em>` : ''}</span></li></ul>
      ${thumb ? '' : countdown(ts)}
      ${map && (inv.venueName || inv.location) ? html`<a class="iv-map" href="${mapsUrlFor(inv)}" target="_blank" rel="noopener" aria-label="${t('inv.map')}"><iframe title="map" loading="lazy" tabindex="-1" referrerpolicy="no-referrer-when-downgrade" src="${mapEmbedUrl(inv, lang)}"></iframe><span class="iv-map-chip">${ico('pin')} ${t('inv.map')}</span></a>` : ''}
      ${slot}
    </div>
  </article></div>`;
}

export const DESIGN_NAMES = { royal: 'Royal Gold', emerald: 'Emerald Pass', floral: 'Blue Floral', blush: 'Blush Watercolor', wine: 'Wine Envelope', gold: 'Gold Graduation', cream: 'Cream Arch', minimal: 'Clean Minimal' };
