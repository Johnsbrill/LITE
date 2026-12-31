import { html, mount, empty, ico, esc, safeUrl } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listVerifiedVendors } from '../../services/vendors.js';
import { VENDOR_CATEGORIES, haversineKm, fmtKm } from '../../utils/vendors.js';
import { money } from '../../utils/format.js';

let POS = null;

export async function render({ outlet, props, user }) {
  const base = props.base || '/vendors', inApp = base.startsWith('/organizer');
  let all = []; let loadError = '';
  try { all = await listVerifiedVendors(); } catch (e) { loadError = e.message; }
  const S = { cat: '', q: '', sort: POS ? 'near' : 'new' };
  const view = () => {
    const q = S.q.toLowerCase();
    let list = all.filter(v => (!S.cat || v.category === S.cat) && (!q || `${v.name} ${v.city} ${v.bio || ''}`.toLowerCase().includes(q))).map(v => ({ v, km: POS ? haversineKm(POS, v) : null }));
    if (S.sort === 'near' && POS) list.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9));
    return list;
  };
  const card = ({ v, km }) => html`<a class="vd-card" href="#${base}/${v.id}"><div class="vd-cover" style="${safeUrl(v.coverUrl) ? `background-image:url('${esc(v.coverUrl)}')` : ''}"><span class="vd-av" style="${safeUrl(v.photoUrl) ? `background-image:url('${esc(v.photoUrl)}')` : ''}">${safeUrl(v.photoUrl) ? '' : esc((v.name || '?')[0].toUpperCase())}</span></div>
    <div class="vd-body"><h4>${v.name}</h4><div class="vd-meta"><span>${t('vc.cat.' + v.category)}</span><span>${ico('pin')} ${v.city}</span>${km != null ? html`<span class="vd-dist">${fmtKm(km)}</span>` : ''}</div>
    ${v.rateFrom ? html`<div class="small muted">${t('vc.from')} <b>${money(v.rateFrom, v.currency)}</b></div>` : ''}</div></a>`;
  const shell = () => html`${inApp ? '' : html`<div class="vd-hero"><h2>${t('vc.heroTitle')}</h2><p>${t('vc.heroText')}</p><a class="btn" href="#${user ? '/organizer/vendor' : '/register'}">${t('vc.becomeVendor')}</a></div>`}
    <div class="page-head"><div><h2>${t('vc.findTitle')}</h2><p>${t('vc.findSub')}</p></div>${inApp ? html`<div class="row"><a class="btn secondary" href="#/organizer/vendor-bookings">${ico('file')} ${t('vc.myBookings')}</a><a class="btn" href="#/organizer/vendor">${ico('handshake')} ${t('vc.myProfile')}</a></div>` : ''}</div>
    ${loadError ? html`<div class="alert danger">${loadError}</div>` : ''}
    <div class="vd-bar"><input type="search" id="q" placeholder="${t('vc.search')}" value="${S.q}" aria-label="${t('vc.search')}"><button class="btn secondary" id="gps" type="button">${ico('pin')} ${POS ? t('vc.nearMe') : t('vc.useLocation')}</button></div>
    <div class="vd-chips"><button class="vd-chip ${S.cat ? '' : 'on'}" data-cat="">${t('vc.all')}</button>${VENDOR_CATEGORIES.map(c => html`<button class="vd-chip ${S.cat === c ? 'on' : ''}" data-cat="${c}">${t('vc.cat.' + c)}</button>`)}</div>
    <div id="list"></div>`;
  const draw = () => {
    const list = view(), host = outlet.querySelector('#list');
    mount(host, list.length ? html`<div class="vd-grid">${list.map(card)}</div>` : empty(t('vc.noneTitle'), t('vc.noneText'), 'search'));
  };
  mount(outlet, shell()); draw();
  outlet.querySelector('#q').addEventListener('input', e => { S.q = e.target.value; draw(); });
  outlet.querySelector('.vd-chips').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; S.cat = b.dataset.cat; outlet.querySelectorAll('.vd-chip').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  const warn = msg => { outlet.querySelector('#geo-warn')?.remove(); outlet.querySelector('.vd-bar').insertAdjacentHTML('afterend', `<div class="alert warning" id="geo-warn">${esc(msg)}</div>`); };
  outlet.querySelector('#gps').addEventListener('click', () => {
    if (!navigator.geolocation) return warn(t('vc.noGps'));
    navigator.geolocation.getCurrentPosition(p => { POS = { lat: p.coords.latitude, lng: p.coords.longitude }; render({ outlet, props, user }); },
      () => warn(t('vc.gpsDenied')), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });
}
