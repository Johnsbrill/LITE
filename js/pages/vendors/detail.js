import { html, mount, empty, ico, esc, safeUrl, alertBox, busy, copyLine } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getVendor, createVendorBooking, getCommissionPct } from '../../services/vendors.js';
import { vendorWa, haversineKm, fmtKm } from '../../utils/vendors.js';
import { waLink, waShare } from '../../utils/whatsapp.js';
import { vendorUrl } from '../../utils/share.js';
import { money, fmtLongDate } from '../../utils/format.js';
import { formData, showErrors } from '../../utils/validate.js';
import { fail, ok } from '../../components/toast.js';

const bg = u => (safeUrl(u) ? `background-image:url('${esc(u)}')` : '');
const ig = h => `https://instagram.com/${String(h).replace(/^@/, '')}`;
const tk = h => `https://www.tiktok.com/@${String(h).replace(/^@/, '')}`;

export async function render({ outlet, params, props, user }) {
  const base = props.base || '/vendors';
  const v = await getVendor(params.id);
  if (!v || (v.status !== 'VERIFIED' && v.ownerId !== user?.uid && user?.role !== 'master')) return mount(outlet, empty(t('vc.notFound'), t('vc.notFoundText'), 'search'));
  const isOwner = user?.uid === v.id, canBook = user?.role === 'organizer' && !isOwner && v.status === 'VERIFIED';
  const pkgs = v.packages || [], pct = canBook ? await getCommissionPct() : 0;
  const wa = vendorWa(v);
  const links = [v.instagram && html`<a class="btn secondary sm" target="_blank" rel="noopener" href="${ig(v.instagram)}">${t('vc.instagram')}</a>`, v.tiktok && html`<a class="btn secondary sm" target="_blank" rel="noopener" href="${tk(v.tiktok)}">${t('vc.tiktok')}</a>`, v.website && safeUrl(v.website) && html`<a class="btn secondary sm" target="_blank" rel="noopener" href="${v.website}">${ico('globe')} Web</a>`].filter(Boolean);
  const bookBox = canBook ? html`<form id="bk" class="card stack" novalidate><h3>${t('vc.bookTitle')}</h3>
      ${pkgs.length ? html`<div>${pkgs.map((p, i) => html`<label class="vd-pick"><input type="radio" name="packageIndex" value="${i}" ${i === 0 ? 'checked' : ''}><span><b>${p.name}</b> · ${money(p.price, v.currency)}<br><span class="small muted">${p.duration || ''}</span></span></label>`)}</div>` : html`<p class="small muted">${t('vc.noPackages')}</p>`}
      <div class="grid g2"><div class="field"><label for="date">${t('vc.date')}</label><input id="date" name="date" type="date" min="${new Date().toISOString().slice(0, 10)}"></div><div class="field"><label for="time">${t('vc.time')}</label><input id="time" name="time" type="time"></div></div>
      <div class="field"><label for="location">${t('vc.eventLocation')}</label><input id="location" name="location" maxlength="160" placeholder="${t('vc.eventLocationPh')}"></div>
      <div class="grid g2"><div class="field"><label for="clientName">${t('vc.yourName')}</label><input id="clientName" name="clientName" value="${user?.profile?.fullName || ''}"></div><div class="field"><label for="clientPhone">${t('vc.yourPhone')}</label><input id="clientPhone" name="clientPhone" type="tel" value="${user?.profile?.phone || ''}"></div></div>
      <div class="field"><label for="note">${t('vc.note')}</label><textarea id="note" name="note" maxlength="500"></textarea></div>
      ${pct > 0 ? html`<p class="small muted">${t('vc.commissionNote', { pct })}</p>` : ''}
      <button class="btn block lg" type="submit">${t('vc.sendRequest')}</button></form>`
    : isOwner ? html`<div class="card">${alertBox(t('vc.thisIsYou'), 'info')}<a class="btn secondary block" href="#/organizer/vendor">${t('vc.editProfile')}</a></div>`
      : html`<div class="card stack"><h3>${t('vc.bookTitle')}</h3><p class="muted">${t('vc.loginToBook')}</p><div class="row"><a class="btn" href="#/login">${t('nav.login')}</a><a class="btn secondary" href="#/register">${t('nav.register')}</a></div></div>`;
  mount(outlet, html`<a href="#${base}" class="small">${ico('chevronL')} ${t('vc.back')}</a>
    ${v.status !== 'VERIFIED' ? alertBox(t('vc.notPublic'), 'warning') : ''}
    <div class="vd-top" style="${bg(v.coverUrl)};margin-top:.6rem"><span class="vd-av" style="${bg(v.photoUrl)}">${safeUrl(v.photoUrl) ? '' : esc((v.name || '?')[0].toUpperCase())}</span></div>
    <div class="vd-detail"><div class="stack">
      <div><div class="row between"><h2 style="margin:0">${v.name}</h2>${v.status === 'VERIFIED' ? html`<span class="badge success">${ico('shield')} ${t('vc.verified')}</span>` : ''}</div>
        <div class="vd-meta" style="margin-top:.3rem"><span>${t('vc.cat.' + v.category)}</span><span>${ico('pin')} ${v.city}</span><span class="vd-dist" id="dist"></span></div></div>
      ${v.bio ? html`<p style="white-space:pre-line;margin:0">${v.bio}</p>` : ''}
      <div class="row"><a class="btn" target="_blank" rel="noopener" href="${waLink(wa, t('vc.waHello', { name: v.name }))}">${ico('whatsapp')} WhatsApp</a><a class="btn secondary" href="tel:${v.phone}">${ico('phone')} ${t('vc.call')}</a>${links}</div>
      <div><h3>${t('vc.packages')}</h3>${pkgs.length ? html`<div class="vd-pkgs">${pkgs.map(p => html`<div class="vd-pkg"><div class="row between"><b>${p.name}</b><span class="vd-price">${money(p.price, v.currency)}</span></div>${p.duration ? html`<div class="small muted">${p.duration}</div>` : ''}${p.description ? html`<p class="small" style="margin:.3rem 0">${p.description}</p>` : ''}${p.system && p.system !== 'none' ? html`<span class="vd-sys">${ico('sparkle')} ${t('vc.sys.' + p.system)}</span>` : ''}</div>`)}</div>` : html`<p class="muted">${v.rateFrom ? `${t('vc.from')} ${money(v.rateFrom, v.currency)}` : t('vc.noPackages')}</p>`}</div>
      ${v.status === 'VERIFIED' ? html`<div class="card stack"><h3>${t('vc.share')}</h3>${copyLine(vendorUrl(v.id))}<a class="btn secondary" target="_blank" rel="noopener" href="${waShare(t('vc.shareText', { name: v.name, cat: t('vc.cat.' + v.category), url: vendorUrl(v.id) }))}">${ico('whatsapp')} ${t('vc.shareWa')}</a></div>` : ''}
      ${(v.portfolio || []).length ? html`<div><h3>${t('vc.portfolio')}</h3><div class="vd-gal">${v.portfolio.map(u => safeUrl(u) ? html`<a href="${u}" target="_blank" rel="noopener" style="${bg(u)}" aria-label="${t('vc.portfolio')}"></a>` : '')}</div></div>` : ''}
    </div><div id="side">${bookBox}</div></div>`);
  if (navigator.geolocation && Number.isFinite(v.lat)) navigator.geolocation.getCurrentPosition(p => { const el = outlet.querySelector('#dist'); if (el) el.textContent = fmtKm(haversineKm({ lat: p.coords.latitude, lng: p.coords.longitude }, v)); }, () => {}, { timeout: 6000, maximumAge: 300000 });
  const f = outlet.querySelector('#bk'); if (!f) return;
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f), er = {};
    if (!d.date) er.date = t('err.required'); if (d.location.length < 2) er.location = t('err.required'); if (d.clientName.length < 2) er.clientName = t('err.required'); if (!d.clientPhone) er.clientPhone = t('err.required');
    if (!showErrors(f, er)) return;
    try {
      const b = await busy(f.querySelector('button[type=submit]'), () => createVendorBooking(v, d));
      ok(t('vc.requestSent'));
      const msg = t('vc.waBooking', { vendor: v.name, name: b.clientName, date: fmtLongDate(b.date + 'T12:00:00'), time: b.time || '-', place: b.location, pkg: b.packageName || '-', price: money(b.price, b.currency), id: b.id });
      mount(outlet.querySelector('#side'), html`<div class="card stack center">${alertBox(t('vc.requestSentText'), 'success')}<a class="btn block lg" target="_blank" rel="noopener" href="${waLink(wa, msg)}">${ico('whatsapp')} ${t('vc.sendWa')}</a><a class="btn secondary block" href="#/organizer/vendor-bookings">${t('vc.myBookings')}</a></div>`);
    } catch (x) { fail(x.message); }
  });
}
