import { html, mount, empty, ico, esc, safeUrl, alertBox, busy, copyLine } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getVendor, createVendorBooking, getSettings } from '../../services/vendors.js';
import { vendorWa, haversineKm, fmtKm, presenceOf, systemsOf } from '../../utils/vendors.js';
import { sendWithWhatsApp, waLink, waShare } from '../../utils/whatsapp.js';
import { vendorUrl } from '../../utils/share.js';
import { money, fmtLongDate } from '../../utils/format.js';
import { formData, showErrors } from '../../utils/validate.js';
import { fail, ok } from '../../components/toast.js';

const bg = u => (safeUrl(u) ? `background-image:url('${esc(u)}')` : '');
const ig = h => `https://instagram.com/${String(h).replace(/^@/, '')}`;
const tk = h => `https://www.tiktok.com/@${String(h).replace(/^@/, '')}`;

import { breakdownHtml } from '../../components/breakdown.js';
import { mapBox, mapBoxQ, presenceChip, lightbox, thumb } from '../../components/dash.js';
import { store } from '../../store.js';

export async function render({ outlet, params, query, props, user }) {
  const base = props.base || '/vendors';
  const v = await getVendor(params.id);
  if (!v || (v.status !== 'VERIFIED' && v.ownerId !== user?.uid && user?.role !== 'master')) return mount(outlet, empty(t('vc.notFound'), t('vc.notFoundText'), 'search'));
  const isOwner = user?.uid === v.id, canBook = user?.role === 'organizer' && !isOwner && v.status === 'VERIFIED';
  const pkgs = v.packages || [], settings = await getSettings();
  const wa = vendorWa(v), pres = presenceOf(v);
  const want = Number(query?.pkg), pre = Number.isInteger(want) && want >= 0 && want < pkgs.length ? want : 0;
  const nextPath = `${base}/${v.id}${Number.isInteger(want) ? `?pkg=${want}` : ''}`;
  const links = [v.instagram && html`<a class="btn secondary sm" target="_blank" rel="noopener" href="${ig(v.instagram)}">${t('vc.instagram')}</a>`, v.tiktok && html`<a class="btn secondary sm" target="_blank" rel="noopener" href="${tk(v.tiktok)}">${t('vc.tiktok')}</a>`, v.website && safeUrl(v.website) && html`<a class="btn secondary sm" target="_blank" rel="noopener" href="${v.website}">${ico('globe')} Web</a>`].filter(Boolean);
  const today = new Date().toISOString().slice(0, 10);
  const wizard = canBook ? html`<form id="bk" class="card wiz" novalidate><div><h3 style="margin:0">${t('bk.title')}</h3><p class="small muted" style="margin:.2rem 0 0" id="stepLabel"></p></div><div class="prog"><i id="stepBar" style="width:33%"></i></div>
      <div class="wiz-step" data-step="1"><h4 style="margin:0 0 .5rem">${t('bk.step1')}</h4>
        ${pkgs.length ? html`<div class="stack">${pkgs.map((p, i) => html`<label class="pkg-card ${i === pre ? 'sel' : ''}"><span class="row between"><span><input type="radio" name="packageIndex" value="${i}" ${i === pre ? 'checked' : ''}> <b>${p.name}</b></span><b>${money(p.price, v.currency)}</b></span></label>`)}</div>` : html`<p class="small muted">${t('vc.noPackages')}</p>`}
        <div id="split" style="margin-top:.8rem"></div></div>
      <div class="wiz-step" data-step="2" hidden><h4 style="margin:0 0 .5rem">${t('bk.step2')}</h4>
        <div class="grid g2"><div class="field"><label for="date">${t('vc.date')}</label><input id="date" name="date" type="date" min="${today}"></div><div class="field"><label for="time">${t('vc.time')}</label><input id="time" name="time" type="time"></div></div>
        <div class="field"><label for="location">${t('vc.eventLocation')}</label><input id="location" name="location" maxlength="160" placeholder="${t('vc.eventLocationPh')}"></div>
        <div class="row"><button type="button" class="btn secondary sm" id="gps">${ico('pin')} ${t('bk.useLocation')}</button><span class="small muted" id="gpsOut"></span></div>
        <div id="evMap" style="margin-top:.6rem"></div></div>
      <div class="wiz-step" data-step="3" hidden><h4 style="margin:0 0 .5rem">${t('bk.step3')}</h4>
        <div class="grid g2"><div class="field"><label for="clientName">${t('vc.yourName')}</label><input id="clientName" name="clientName" value="${user?.profile?.fullName || ''}"></div><div class="field"><label for="clientPhone">${t('vc.yourPhone')}</label><input id="clientPhone" name="clientPhone" type="tel" value="${user?.profile?.phone || ''}"></div></div>
        <div class="field"><label for="note">${t('vc.note')}</label><textarea id="note" name="note" maxlength="500"></textarea></div>
        <div id="review" class="small"></div><p class="small muted">${t('bk.sendInfo')}</p></div>
      <div class="row between"><button type="button" class="btn secondary" id="back" hidden>${t('bk.back')}</button><span></span><button type="button" class="btn" id="next">${t('bk.next')}</button><button class="btn lg" type="submit" hidden>${ico('whatsapp')} ${t('vc.sendRequest')}</button></div></form>`
    : isOwner ? html`<div class="card">${alertBox(t('vc.thisIsYou'), 'info')}<a class="btn secondary block" href="#/vendor/settings">${t('vc.editProfile')}</a></div>`
      : html`<div class="card stack"><h3>${t('vc.bookTitle')}</h3><p class="muted">${t('vc.loginToBook')}</p><div class="row"><a class="btn" href="#/login?next=${encodeURIComponent(nextPath)}">${t('nav.login')}</a><a class="btn secondary" href="#/register">${t('nav.register')}</a></div></div>`;
  const gal = (v.portfolio || []).filter(safeUrl);
  mount(outlet, html`<a href="#${base}" class="small">${ico('chevronL')} ${t('vc.back')}</a>
    ${v.status !== 'VERIFIED' ? alertBox(t('vc.notPublic'), 'warning') : ''}
    <div class="vd-top" style="${bg(thumb(v.coverUrl, 1400))};margin-top:.6rem"><span class="vd-av" style="${bg(thumb(v.photoUrl, 300))}">${safeUrl(v.photoUrl) ? '' : esc((v.name || '?')[0].toUpperCase())}</span></div>
    <div class="vd-detail"><div class="stack">
      <div><div class="row between"><h2 style="margin:0">${v.name}</h2>${v.status === 'VERIFIED' ? html`<span class="badge success">${ico('shield')} ${t('vc.verified')}</span>` : ''}</div>
        <div class="vd-meta" style="margin-top:.3rem"><span>${t('vc.cat.' + v.category)}</span><span>${ico('pin')} ${v.city}</span><span class="vd-dist" id="dist"></span>${v.status === 'VERIFIED' ? presenceChip(pres) : ''}</div></div>
      ${v.bio ? html`<p style="white-space:pre-line;margin:0">${v.bio}</p>` : ''}
      <div class="row"><a class="btn" target="_blank" rel="noopener" href="${waLink(wa, t('vc.waHello', { name: v.name }))}">${ico('whatsapp')} WhatsApp</a><a class="btn secondary" href="tel:${v.phone}">${ico('phone')} ${t('vc.call')}</a>${links}</div>
      ${gal.length ? html`<div><h3>${t('vc.portfolio')}</h3><div class="gal">${gal.slice(0, 8).map(u => html`<a href="${u}" data-lb="${thumb(u, 1600)}" style="background-image:url('${esc(thumb(u, 600))}')" aria-label="${t('vc.portfolio')}"></a>`)}</div></div>` : ''}
      <div><h3>${t('vc.packages')}</h3>${pkgs.length ? html`<div class="stack">${pkgs.map((p, i) => html`<div class="vd-pkg"><div class="row between"><b>${p.name}</b><span class="vd-price">${money(p.price, v.currency)}</span></div>${p.duration ? html`<div class="small muted">${p.duration}</div>` : ''}${p.description ? html`<p class="small" style="margin:.3rem 0">${p.description}</p>` : ''}${systemsOf(p.system).length ? html`<div style="margin:.5rem 0">${breakdownHtml(p, settings, v)}</div>` : html`<p class="small muted" style="margin:.2rem 0">${t('bk.vendorOnly')}</p>`}${canBook ? html`<button type="button" class="btn secondary sm" data-pick="${i}">${t('bk.choose')}</button>` : ''}</div>`)}</div>` : html`<p class="muted">${v.rateFrom ? `${t('vc.from')} ${money(v.rateFrom, v.currency)}` : t('vc.noPackages')}</p>`}</div>
      ${Number.isFinite(v.lat) ? html`<div><h3>${t('vd.baseLocation')}</h3>${mapBox(v.lat, v.lng, store.lang)}</div>` : ''}
      ${v.status === 'VERIFIED' ? html`<div class="card stack"><h3>${t('vc.share')}</h3>${copyLine(vendorUrl(v.id))}<a class="btn secondary" target="_blank" rel="noopener" href="${waShare(t('vc.shareText', { name: v.name, cat: t('vc.cat.' + v.category), url: vendorUrl(v.id) }))}">${ico('whatsapp')} ${t('vc.shareWa')}</a></div>` : ''}
    </div><div id="side" class="stack">${wizard}<div class="card stack"><h4 style="margin:0">${t('bk.howTitle')}</h4><ol class="howto"><li>${t('bk.how1')}</li><li>${t('bk.how2')}</li><li>${t('bk.how3')}</li><li>${t('bk.how4')}</li></ol></div></div></div>`);
  lightbox(outlet);
  if (navigator.geolocation && Number.isFinite(v.lat)) navigator.geolocation.getCurrentPosition(p => { const el = outlet.querySelector('#dist'); if (el) el.textContent = fmtKm(haversineKm({ lat: p.coords.latitude, lng: p.coords.longitude }, v)); }, () => {}, { timeout: 6000, maximumAge: 300000 });
  const f = outlet.querySelector('#bk'); if (!f) return;
  let step = 1, geo = { lat: null, lng: null };
  const sel = () => Number(f.elements.packageIndex?.value ?? -1);
  const showSplit = () => { const p = pkgs[sel()]; mount(f.querySelector('#split'), p ? (systemsOf(p.system).length ? breakdownHtml(p, settings, v) : html`<p class="small muted">${t('bk.vendorOnly')}</p>`) : ''); f.querySelectorAll('.pkg-card').forEach((c, i) => c.classList.toggle('sel', i === sel())); };
  const drawMap = () => mount(f.querySelector('#evMap'), Number.isFinite(geo.lat) ? mapBox(geo.lat, geo.lng, store.lang) : mapBoxQ(f.elements.location.value.trim() + ' ' + (v.city || ''), store.lang));
  const locate = quiet => {
    if (!navigator.geolocation) return quiet || fail(t('vc.noGps'));
    navigator.geolocation.getCurrentPosition(p => {
      geo = { lat: p.coords.latitude, lng: p.coords.longitude };
      f.querySelector('#gpsOut').textContent = t('bk.locationSet');
      if (!f.elements.location.value.trim()) f.elements.location.value = t('bk.myLocation');
      drawMap();
    }, () => quiet || fail(t('vc.gpsDenied')), { enableHighAccuracy: true, timeout: 12000 });
  };
  const go = n => {
    step = n;
    f.querySelectorAll('.wiz-step').forEach(x => { x.hidden = Number(x.dataset.step) !== n; });
    f.querySelector('#stepBar').style.width = `${n * 33.4}%`;
    f.querySelector('#stepLabel').textContent = t('bk.stepOf', { n, total: 3 });
    f.querySelector('#back').hidden = n === 1; f.querySelector('#next').hidden = n === 3; f.querySelector('[type=submit]').hidden = n !== 3;
    if (n === 2) { drawMap(); if (!Number.isFinite(geo.lat)) locate(true); }
    if (n === 3) { const p = pkgs[sel()], d = formData(f); mount(f.querySelector('#review'), html`<div class="card" style="background:var(--surface-2)"><b>${v.name}</b> · ${p ? p.name : ''}<br>${d.date}${d.time ? ' ' + d.time : ''} · ${d.location}${p ? html`<div style="margin-top:.5rem">${breakdownHtml(p, settings, v)}</div>` : ''}</div>`); }
  };
  const valid = n => {
    const d = formData(f), er = {};
    if (n === 2) { if (!d.date) er.date = t('err.required'); if ((d.location || '').length < 2) er.location = t('err.required'); }
    if (n === 3) { if ((d.clientName || '').length < 2) er.clientName = t('err.required'); if (!d.clientPhone) er.clientPhone = t('err.required'); }
    return showErrors(f, er);
  };
  f.querySelector('#next').onclick = () => { if (step === 2 && !valid(2)) return; go(step + 1); };
  f.querySelector('#back').onclick = () => go(step - 1);
  f.querySelector('#gps').onclick = () => locate(false);
  f.elements.location.addEventListener('change', () => { geo = { lat: null, lng: null }; drawMap(); });
  f.addEventListener('change', e => { if (e.target.name === 'packageIndex') showSplit(); });
  outlet.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { const r = f.querySelector(`input[name=packageIndex][value="${b.dataset.pick}"]`); if (r) { r.checked = true; showSplit(); go(1); f.scrollIntoView({ behavior: 'smooth' }); } });
  showSplit(); go(1);
  f.addEventListener('submit', async e => {
    e.preventDefault(); if (step !== 3 || !valid(3)) return;
    const d = { ...formData(f), lat: geo.lat, lng: geo.lng };
    try {
      const b = await busy(f.querySelector('button[type=submit]'), () => sendWithWhatsApp(wa, () => createVendorBooking(v, d), bk => t('vc.waBooking', { vendor: v.name, name: bk.clientName, date: fmtLongDate(bk.date + 'T12:00:00'), time: bk.time || '-', place: bk.location + (Number.isFinite(bk.lat) ? ` https://www.google.com/maps?q=${bk.lat},${bk.lng}` : ''), pkg: bk.packageName || '-', price: money(bk.price, bk.currency), id: bk.id })));
      ok(t('vc.requestSent'));
      const sys = systemsOf(b.liteProduct), q = `vendor=${v.id}&booking=${b.id}`;
      const go1 = sys.includes('invitation') ? html`<a class="btn block lg" href="#/organizer/invitation/new?${q}">${ico('sparkle')} ${t('bk.setupInvitation')}</a>` : '';
      const go2 = sys.includes('ticket') ? html`<a class="btn block lg" href="#/organizer/create?${q}">${ico('sparkle')} ${t('bk.setupTicket')}</a>` : '';
      mount(outlet.querySelector('#side'), html`<div class="card stack">${alertBox(t('bk.sentOk'), 'success')}${sys.length ? html`<p class="small" style="margin:0">${t('bk.nextLite')}</p>${go1}${go2}<p class="small muted" style="margin:0">${t('bk.vendorPaysNote')}</p>` : html`<p class="small muted" style="margin:0">${t('bk.vendorPaysNote')}</p>`}<a class="btn secondary block" href="#/organizer/vendor-bookings">${t('vc.myBookings')}</a><a class="btn ghost block" target="_blank" rel="noopener" href="${waLink(wa, t('vc.waHello', { name: v.name }))}">${ico('whatsapp')} ${t('bk.resend')}</a></div>`);
    } catch (x) { fail(x.message); }
  });
}
