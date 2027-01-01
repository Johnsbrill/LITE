import { html, ico, esc } from './ui.js';
import { t } from '../i18n/i18n.js';
import { fmtDateTime } from '../utils/format.js';

export const kpi = (label, value, hint = '', iconName = 'chart', tone = '') => html`<div class="kp ${tone}"><span class="ki">${ico(iconName)}</span><span class="kl">${label}</span><span class="kv">${value}</span>${hint ? html`<span class="ks">${hint}</span>` : ''}</div>`;
export const kpis = list => html`<div class="kp-grid">${list}</div>`;
export const progress = (pct, done = false) => html`<div class="prog ${done ? 'done' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;

export function presenceChip(p) {
  if (p.online) return html`<span class="pres on">${t('vd.online')}</span>`;
  const when = p.lastSeenMs ? ` · ${t('vd.lastSeen')} ${fmtDateTime(new Date(p.lastSeenMs))}` : '';
  return html`<span class="pres">${t('vd.offline')}${when}</span>`;
}

export const mapSrc = (lat, lng, lang = 'en') => `https://maps.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}&z=15&hl=${lang === 'sw' ? 'sw' : 'en'}&output=embed`;
export const mapBox = (lat, lng, lang) => (Number.isFinite(lat) && Number.isFinite(lng) ? html`<div class="map-box"><iframe title="map" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${mapSrc(lat, lng, lang)}"></iframe></div>` : '');
export const mapsLink = (lat, lng) => `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;

export function lightbox(root) {
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-lb]'); if (!a) return; e.preventDefault();
    const box = document.createElement('div'); box.className = 'lb'; box.innerHTML = `<img alt="" src="${esc(a.dataset.lb)}">`;
    box.onclick = () => box.remove(); document.body.appendChild(box);
  });
}

export const thumb = (u, w = 800) => (String(u || '').includes('res.cloudinary.com') ? String(u).replace('/upload/', `/upload/f_auto,q_auto,w_${w},c_limit/`) : String(u || ''));

export const mapSrcQ = (q, lang = 'en') => `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=14&hl=${lang === 'sw' ? 'sw' : 'en'}&output=embed`;
export const mapBoxQ = (q, lang) => (q ? html`<div class="map-box"><iframe title="map" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${mapSrcQ(q, lang)}"></iframe></div>` : '');
