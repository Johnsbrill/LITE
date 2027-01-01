import { vendorRef } from '../../utils/vendorRef.js';
import { linkBookingToLite } from '../../services/vendors.js';
import { html, mount, ico, busy, alertBox, copyLine, safeUrl, stepper, empty, badge, raw, pwField } from '../../components/ui.js';
import { confirmDialog } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import { store } from '../../store.js';
import { call } from '../../services/api.js';
import { listEventTypes, listMyEvents } from '../../services/data.js';
import { uploadImage } from '../../services/upload.js';
import { DEFAULT_TYPES, typeLabel, checkNewType } from '../../utils/types.js';
import { isEmail, isHttps } from '../../utils/validate.js';
import { fmtDate, money } from '../../utils/format.js';
import { waShare } from '../../utils/whatsapp.js';
import { eventUrl } from '../../utils/share.js';
import { fail, ok } from '../../components/toast.js';
import { eventSiteHtml, wireEventSite } from '../../components/eventSite.js';

const KEY = 'lite.wizard';
const newCat = () => ({ name: '', description: '', price: '', quantity: '', maxPerCustomer: '5', qtyAuto: true, salesStart: '' });
const blank = () => ({ phase: 'type', type: null, sub: 0, v: { currency: 'TZS' }, cats: [newCat()], poster: '', gallery: [] });
let S = (() => { try { return { ...blank(), ...JSON.parse(sessionStorage.getItem(KEY) || '{}') }; } catch { return blank(); } })();
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } };
const reset = () => { S = blank(); try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } };
const SERVICES = [['ticket', 'ticket', true], ['contribution', 'handshake', true], ['invitation', 'mailopen', true], ['memory', 'images', false], ['contribInvite', 'layers', false], ['contribInviteMemory', 'layers', false]];
let ADMIN_PW = '';
const genPw = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; const r = crypto.getRandomValues(new Uint32Array(10)); return [...r].map(n => a[n % a.length]).join('') + '#7'; };
const SUBS = ['details', 'tickets', 'payment', 'admin', 'review'];
const PHASE_IDX = { type: 0, system: 1, workspace: 2, setup: 3, created: 4 };

export async function render({ outlet, navigate, cleanup, query }) {
  const vref = await vendorRef(query);
  let custom = []; let myEvents = []; let created = null; let otherOpen = false;
  try { custom = await listEventTypes(); } catch { /* defaults only if the list cannot be read */ }
  try { myEvents = await listMyEvents(store.user.uid); } catch { /* workspace list is optional */ }
  const head = () => html`${stepper([t('wiz.type'), t('wiz.system'), t('wiz.workspace'), t('wiz.setup'), t('wiz.activation'), t('wiz.approval')], PHASE_IDX[created ? 'created' : S.phase])}`;
  const go = phase => { S.phase = phase; save(); draw(); window.scrollTo(0, 0); };
  const startOver = async () => { if (await confirmDialog({ title: t('wiz.startOver'), message: t('wiz.startOverText'), danger: true })) { reset(); draw(); } };

  // ---------- Step 1: event type ----------
  function typeStep() {
    const names = custom.map(c => c.name);
    mount(outlet, html`${head()}<div class="page-head"><div><h2>${t('wiz.typeTitle')}</h2><p>${t('wiz.typeSub')}</p></div></div>
      <div class="grid auto">${DEFAULT_TYPES.map(([k, name, ic]) => html`<button type="button" class="choice ${S.type?.name === name ? 'sel' : ''}" data-type="${name}"><span class="ci">${ico(ic)}</span><span class="ct">${t('type.' + k)}</span></button>`)}
        ${custom.map(c => html`<button type="button" class="choice ${S.type?.name === c.name ? 'sel' : ''}" data-type="${c.name}"><span class="ci">${ico('pen')}</span><span class="ct">${c.name}</span></button>`)}
        <button type="button" class="choice ${otherOpen ? 'sel' : ''}" id="other"><span class="ci">${ico('plus')}</span><span class="ct">${t('type.other')}<small>${t('wiz.otherSmall')}</small></span></button></div>
      ${otherOpen ? html`<form id="of" class="card" style="margin-top:1rem;max-width:520px" novalidate><div class="field"><label for="tname">${t('wiz.otherName')}</label><input id="tname" name="tname" maxlength="40" placeholder="${t('wiz.otherPlaceholder')}" autocomplete="off"><span class="hint">${t('wiz.otherHint')}</span></div><button class="btn" type="submit">${t('wiz.otherSave')}</button></form>` : ''}`);
    outlet.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { S.type = { name: b.dataset.type }; go('system'); });
    outlet.querySelector('#other').onclick = () => { otherOpen = !otherOpen; typeStep(); outlet.querySelector('#tname')?.focus(); };
    const of = outlet.querySelector('#of');
    of?.addEventListener('submit', async e => {
      e.preventDefault(); const raw = of.elements.tname.value; const field = of.elements.tname.closest('.field'); field.classList.remove('invalid'); field.querySelector('.err')?.remove();
      const bad = checkNewType(raw, names);
      if (bad) { field.classList.add('invalid'); field.insertAdjacentHTML('beforeend', `<span class="err"></span>`); field.querySelector('.err').textContent = t(bad); of.elements.tname.focus(); return; }
      try { const r = await busy(of.querySelector('button'), () => call('createEventType', { name: raw })); custom = [...custom, { id: r.id, name: r.name }].sort((a, b) => a.name.localeCompare(b.name)); S.type = { name: r.name }; otherOpen = false; ok(t('wiz.typeSaved')); go('system'); }
      catch (x) { field.classList.add('invalid'); field.insertAdjacentHTML('beforeend', `<span class="err"></span>`); field.querySelector('.err').textContent = x.message; }
    });
  }
  // ---------- Step 2: system ----------
  function systemStep() {
    mount(outlet, html`${head()}<button class="btn ghost sm" id="back">${ico('chevronL')} ${t('common.back')}</button>
      <div class="page-head" style="margin-top:.75rem"><div><h2>${t('wiz.sysTitle')}</h2><p>${t('wiz.sysSub', { type: typeLabel(S.type.name) })}</p></div></div>
      <div class="grid auto" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))">${SERVICES.map(([k, ic, on]) => html`<button type="button" class="choice" ${on ? '' : 'disabled aria-disabled="true"'} data-svc="${k}"><span class="ci">${ico(ic)}</span><span class="ct">${t('svc.' + k)}<small>${t('svc.' + k + '.d')}</small></span>${on ? html`<span class="badge success plain">${t('common.available')}</span>` : html`<span class="badge info plain">${t('common.comingSoon')}</span>`}</button>`)}</div>`);
    outlet.querySelector('#back').onclick = () => go('type');
    outlet.querySelector('[data-svc="ticket"]').onclick = () => go('workspace');
    outlet.querySelector('[data-svc="contribution"]').onclick = () => navigate('/organizer/contribution/new');
    outlet.querySelector('[data-svc="invitation"]').onclick = () => navigate('/organizer/invitation/new?type=' + encodeURIComponent(S.type.name));
  }
  // ---------- Step 3: Ticket System workspace ----------
  function workspaceStep() {
    mount(outlet, html`${head()}<button class="btn ghost sm" id="back">${ico('chevronL')} ${t('common.back')}</button>
      <div class="page-head" style="margin-top:.75rem"><div><h2>${t('svc.ticket')}</h2><p>${t('wiz.wsSub')}</p></div><span class="badge info plain">${typeLabel(S.type.name)}</span></div>
      <div class="grid g2" style="align-items:start"><div class="card accent stack"><h3>${t('wiz.wsHow')}</h3><ul class="timeline">${[1, 2, 3].map(n => html`<li><span class="dot">${n}</span><div><b>${t('wiz.ws' + n + 't')}</b><div class="small muted">${t('wiz.ws' + n + 'd')}</div></div></li>`)}</ul>
        <button class="btn primary lg block wrap" id="gen">${t('wiz.generate')} ${ico('arrowR')}</button></div>
      <div class="card"><h3>${t('wiz.wsYours')}</h3>${myEvents.length ? html`<div class="stack">${myEvents.slice(0, 5).map(e => html`<div class="row between"><div style="min-width:0"><b>${e.name}</b><div class="small muted">${fmtDate(e.startAt)}</div></div>${badge(e.status)}</div>`)}</div>${myEvents.length > 5 ? html`<p class="small muted" style="margin-top:.75rem">${t('wiz.wsMore', { n: myEvents.length - 5 })} <a href="#/organizer">${t('nav.organizer.dashboard')}</a></p>` : ''}` : empty(t('wiz.wsNone'), '', 'ticket')}</div></div>`);
    outlet.querySelector('#back').onclick = () => go('system');
    outlet.querySelector('#gen').onclick = () => { S.sub = 0; go('setup'); };
  }
  // ---------- Step 4: setup (5 sub-steps) ----------
  const v = k => S.v[k] ?? '';
  const inp = (name, label, o = {}) => html`<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" type="${o.type || 'text'}" value="${v(name)}" ${o.ph ? raw(`placeholder="${o.ph}"`) : ''} ${o.inputmode ? raw(`inputmode="${o.inputmode}"`) : ''}>${o.hint ? html`<span class="hint">${o.hint}</span>` : ''}</div>`;
  const subForm = () => {
    if (S.sub === 0) return html`<div class="stack">
      <div class="card"><h3>${t('wiz.s.details')}</h3>${inp('name', t('f.eventName'))}
        <div class="field"><label for="description">${t('f.description')}</label><textarea id="description" name="description">${v('description')}</textarea></div>
        <div class="grid g3">${inp('date', t('f.date'), { type: 'date' })}${inp('startTime', t('f.startTime'), { type: 'time' })}${inp('endTime', t('f.endTime'), { type: 'time' })}</div>
        <div class="grid g2">${inp('venueName', t('f.venue'))}${inp('location', t('f.location'))}</div><div class="field"><label for="accentColor">${t('event.designColor')}</label><select id="accentColor" name="accentColor">${[['#2563EB','Electric Blue'],['#7C3AED','Purple'],['#059669','Emerald Green'],['#DC2626','Red'],['#D97706','Amber'],['#DB2777','Pink'],['#0891B2','Cyan'],['#111827','Midnight']].map(([c,n])=>html`<option value="${c}" ${v('accentColor')===c?'selected':''}>${n}</option>`)}</select><span class="hint">${t('event.designColorHint')}</span></div><span class="hint">${t('f.mapAuto')}</span></div>
      <div class="card"><h3>${t('wiz.images')}</h3><div class="grid g2"><div class="field"><label for="poster">${t('f.poster')}</label><input type="file" id="poster" accept="image/*"><input name="posterUrl" value="${S.poster || v('posterUrl')}" placeholder="${t('f.posterUrl')}"><div id="posterPrev"></div></div>
        <div class="field"><label for="gal">${t('f.gallery')}</label><input type="file" id="gal" accept="image/*" multiple><div id="galPrev" class="gallery"></div></div></div></div></div>`;
    if (S.sub === 1) return html`<div class="card"><h3>${t('wiz.s.tickets')}</h3><div class="field"><label for="currency">${t('f.currency')}</label><select id="currency" name="currency">${["TZS", "USD", "KES", "UGX", "RWF", "BIF", "ZAR", "EUR", "GBP", "AED", "NGN", "GHS", "INR", "CAD", "AUD", "CHF", "JPY", "CNY", "SAR", "QAR", "OMR", "XOF", "XAF", "EGP", "MAD", "MWK", "ZMW", "ETB", "SDG", "SOS", "SSP", "BRL", "MXN", "SGD", "NZD", "HKD", "NOK", "SEK", "DKK", "TRY"].map(c => html`<option value="${c}" ${v('currency') === c ? 'selected' : ''}>${c}</option>`)}</select><span class="hint">${t('f.currencyHint')}</span></div><p class="muted small">${t('ce.salesHint')}</p><div id="tcs">${S.cats.map((c, i) => catRow(c, i))}</div><button type="button" class="btn secondary" id="addTc">${ico('plus')} ${t('ce.addTicket')}</button></div><div id="terrs"></div>`;
    if (S.sub === 2) return html`<div class="card"><h3>${t('wiz.s.payment')}</h3><p class="muted small">${t('ce.payHint')}</p><div class="grid g2">${inp('payMethod', t('pay.method'), { ph: 'M-Pesa' })}${inp('payNumber', t('pay.number'), { type: 'tel', inputmode: 'tel' })}</div>${inp('payHolder', t('pay.holder'))}${inp('payWhatsapp', t('pay.whatsapp'), { type: 'tel', inputmode: 'tel' })}<p class="muted small" style="margin-top:-.4rem">${t('pay.whatsappHint')}</p><div class="field"><label for="payInstructions">${t('pay.instructions')}</label><textarea id="payInstructions" name="payInstructions">${v('payInstructions')}</textarea></div></div>`;
    if (S.sub === 3) return html`<div class="card"><h3>${t('wiz.s.admin')}</h3><p class="muted small">${t('ce.adminHint')}</p><div class="grid g2">${inp('adminName', t('f.fullName'))}${inp('adminEmail', t('f.email'), { type: 'email', inputmode: 'email' })}</div>
      <div class="field"><label for="adminPassword">${t('ce.adminPw')}</label><div class="input-wrap"><input id="adminPassword" name="adminPassword" type="password" autocomplete="new-password" value="${ADMIN_PW}"><button type="button" class="toggle" data-toggle-pw="adminPassword" aria-label="${t('common.showPassword')}">${ico('eye')}</button></div><span class="hint">${t('ce.adminPwHint')}</span></div>
      <button type="button" class="btn secondary sm" id="genPw">${ico('key')} ${t('ce.genPw')}</button></div>`;
    return review();
  };
  const catRow = (c, i) => html`<div class="sub-card tc" data-i="${i}"><div class="row between"><b>${t('tc.ticket')} ${i + 1}</b>${S.cats.length > 1 ? html`<button type="button" class="btn ghost sm" data-rm="${i}">${ico('trash')} ${t('common.remove')}</button>` : ''}</div>
    <div class="grid g2"><div class="field"><label>${t('tc.name')}</label><input data-k="name" value="${c.name}" placeholder="VIP"></div><div class="field"><label>${t('tc.price')}</label><input data-k="price" type="number" min="1" step="1" inputmode="numeric" value="${c.price}"></div>
    <div class="field"><label>${t('tc.quantity')}</label><input data-k="quantity" type="number" min="1" inputmode="numeric" value="${c.quantity}"><span class="hint">${t('tc.qtyAuto')}</span></div><div class="field"><label>${t('tc.max')}</label><input data-k="maxPerCustomer" type="number" min="1" max="20" inputmode="numeric" value="${c.maxPerCustomer}"></div>
    <div class="field"><label>${t('tc.salesStart')}</label><input data-k="salesStart" type="datetime-local" value="${c.salesStart}"></div><p class="hint" style="grid-column:1/-1;margin:0">${t('tc.salesAuto')}</p></div>
    <div class="field" style="margin:0"><label>${t('tc.desc')}</label><input data-k="description" maxlength="200" value="${c.description}"></div></div>`;
  const review = () => html`<div class="stack"><div class="card"><div class="row between"><h3 style="margin:0">${v('name')}</h3><span class="badge info plain">${typeLabel(S.type.name)}</span></div><p class="muted small" style="margin:.4rem 0 0">${v('date')} · ${v('startTime')}–${v('endTime')} · ${v('venueName')}, ${v('location')}</p></div>
    <div class="card"><h4>${t('wiz.s.tickets')}</h4>${S.cats.map(c => html`<div class="row between small" style="padding:.3rem 0"><span><b>${c.name}</b> × ${c.quantity}</span><span>${money(Number(c.price), v('currency'))}</span></div>`)}</div>
    <div class="grid g2"><div class="card"><h4>${t('wiz.s.payment')}</h4><div class="small">${v('payMethod')} · ${v('payNumber')}<br><span class="muted">${v('payHolder')}</span></div></div><div class="card"><h4>${t('wiz.s.admin')}</h4><div class="small">${v('adminName')}<br><span class="muted">${v('adminEmail')}</span><br><span class="muted">${t('ce.adminPw')}: ••••••••</span></div></div></div>${alertBox(t('wiz.reviewNote'), 'info')}</div>`;

  const collect = f => { f.querySelectorAll('input[name],textarea[name],select[name]').forEach(el => { if (el.name === 'adminPassword') ADMIN_PW = el.value; else S.v[el.name] = el.value.trim(); }); };
  const eventStart = () => new Date(`${v('date')}T${v('startTime')}:00+03:00`);
  const eventEnd = () => { const a = new Date(`${v('date')}T${v('startTime')}:00+03:00`); let b = new Date(`${v('date')}T${v('endTime')}:00+03:00`); if (b <= a) b = new Date(b.getTime() + 86400000); return b; };
  function validate() {
    const e = {}; const need = (k, min, msg = 'err.required') => { if ((v(k) || '').length < min) e[k] = t(msg); };
    if (S.sub === 0) {
      need('name', 3, 'err.nameShort'); need('description', 10, 'err.descShort'); need('startTime', 1); need('endTime', 1); need('venueName', 2); need('location', 2);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v('date'))) e.date = t('err.required'); else if (new Date(`${v('date')}T23:59:00+03:00`) < new Date()) e.date = t('err.datePast');
      if (v('mapsUrl') && !isHttps(v('mapsUrl'))) e.mapsUrl = t('err.https');
      if (v('posterUrl') && !isHttps(v('posterUrl'))) e.posterUrl = t('err.https');
    }
    if (S.sub === 2) { need('payMethod', 2); need('payNumber', 5); need('payHolder', 2); }
    if (S.sub === 3) { need('adminName', 2); if (!isEmail(v('adminEmail'))) e.adminEmail = t('err.email'); if (ADMIN_PW.length < 8) e.adminPassword = t('ce.pwShort'); }
    return e;
  }
  const validateCats = () => {
    const msgs = []; const seen = new Set(); const end = v('date') && v('startTime') ? eventStart() : null;
    S.cats.forEach((c, i) => { const n = i + 1; const price = Number(c.price), qty = Number(c.quantity), max = Number(c.maxPerCustomer);
      if (!c.name.trim()) msgs.push(t('err.tName', { n })); else if (seen.has(c.name.trim().toLowerCase())) msgs.push(t('err.tDup', { n })); seen.add(c.name.trim().toLowerCase());
      if (!Number.isInteger(price) || price < 1) msgs.push(t('err.tPrice', { n })); if (!Number.isInteger(qty) || qty < 1) msgs.push(t('err.tQty', { n }));
      if (!Number.isInteger(max) || max < 1 || max > Math.min(20, qty || 20)) msgs.push(t('err.tMax', { n }));
      if (end && c.salesStart && new Date(c.salesStart) >= end) msgs.push(t('err.tAfterEvent', { n })); });
    return msgs;
  };
  const showFieldErrors = (f, errs) => { f.querySelectorAll('.field').forEach(x => { x.classList.remove('invalid'); x.querySelector('.err')?.remove(); }); let first; for (const [k, m] of Object.entries(errs)) { const el = f.querySelector(`[name="${k}"]`); const fld = el?.closest('.field'); if (!fld) continue; fld.classList.add('invalid'); const s = document.createElement('span'); s.className = 'err'; s.textContent = m; fld.appendChild(s); first ||= el; } first?.focus(); };

  const previewEvent = () => {
    const d = v('date'), st = v('startTime') || '00:00'; const at = d ? new Date(`${d}T${st}:00+03:00`) : null;
    return { name: v('name'), category: typeLabel(S.type.name), description: v('description'), startAt: at && !isNaN(at) ? at.toISOString() : null, startTime: v('startTime'), endTime: v('endTime'), venueName: v('venueName'), location: v('location'), mapsUrl: v('mapsUrl'), posterUrl: S.poster || v('posterUrl'), gallery: S.gallery, accentColor: v('accentColor') || '#2563EB', currency: v('currency') || 'TZS', slug: 'your-event' };
  };
  const previewCats = () => S.cats.map((c, i) => ({ id: 'p' + i, name: c.name, description: c.description, price: Number(c.price) || 0, quantity: Number(c.quantity) || 0, sold: 0, reserved: 0, salesStart: c.salesStart || null })).filter(c => c.name || c.price);
  function setupStep() {
    mount(outlet, html`${head()}<div class="page-head"><div><h2>${t('wiz.setupTitle')}</h2><p>${t('wiz.step', { n: S.sub + 1, total: SUBS.length })} · ${t('wiz.s.' + SUBS[S.sub])}</p></div><button class="btn ghost sm" id="over">${t('wiz.startOver')}</button></div>
      <div class="progress" style="margin-bottom:1.25rem"><i style="width:${(S.sub + 1) / SUBS.length * 100}%"></i></div>
      <div class="wiz-split"><form id="f" novalidate>${subForm()}<div class="wiz-actions"><button type="button" class="btn secondary" id="prev">${ico('chevronL')} ${t('common.back')}</button>
        <button class="btn ${S.sub === 4 ? 'primary' : ''}" type="submit">${S.sub === 4 ? t('wiz.save') : t('wiz.next')} ${ico(S.sub === 4 ? 'check' : 'arrowR')}</button></div></form>
      <aside class="es-live-wrap"><div class="es-frame" id="frame"><div class="es-frame-bar"><span class="dots"><i></i><i></i><i></i></span><b>${t('es.livePreview')}</b><span class="es-dev"><button type="button" data-dev="desk" class="on">${t('es.desktop')}</button><button type="button" data-dev="phone">${t('es.phone')}</button></span></div><div class="es-frame-body" id="pv"></div></div></aside></div>`);
    const f = outlet.querySelector('#f');
    outlet.querySelector('#over').onclick = startOver;
    outlet.querySelector('#prev').onclick = () => { if (S.sub === 0) return go('workspace'); if (S.sub < 4) collect(f); S.sub -= 1; save(); setupStep(); window.scrollTo(0, 0); };
    const pv = outlet.querySelector('#pv'), frame = outlet.querySelector('#frame'); let stopPv = () => {};
    const paint = () => {
      const ev = previewEvent(); stopPv(); mount(pv, eventSiteHtml(ev, previewCats(), { live: true }));
      stopPv = wireEventSite(pv.querySelector('.es'), ev);
    };
    f.addEventListener('input', () => { if (S.sub === 1) setTimeout(paint, 0); else { collect(f); paint(); } });
    f.addEventListener('change', () => { if (S.sub === 1) setTimeout(paint, 0); else { collect(f); paint(); } });
    outlet.querySelectorAll('[data-dev]').forEach(b => b.onclick = () => { frame.classList.toggle('phone', b.dataset.dev === 'phone'); outlet.querySelectorAll('[data-dev]').forEach(x => x.classList.toggle('on', x === b)); });
    outlet.querySelector('#genPw')?.addEventListener('click', () => { const i = f.elements.adminPassword; ADMIN_PW = i.value = genPw(); i.type = 'text'; });
    cleanup(() => stopPv());
    paint();
    if (S.sub === 0) wireImages(f, paint);
    if (S.sub === 1) wireCats(f);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (S.sub === 4) return submit(f.querySelector('button[type=submit]'));
      if (S.sub !== 1) { collect(f); const errs = validate(); if (Object.keys(errs).length) return showFieldErrors(f, errs); }
      else { const msgs = validateCats(); const box = f.querySelector('#terrs'); if (msgs.length) { mount(box, alertBox(html`<ul style="margin:0;padding-left:1.1rem">${msgs.map(m => html`<li>${m}</li>`)}</ul>`, 'danger')); return; } }
      S.sub += 1; save(); setupStep(); window.scrollTo(0, 0);
    });
  }
  function wireImages(f, paint) {
    const prev = () => { f.querySelector('#posterPrev').innerHTML = safeUrl(S.poster) ? `<img src="${safeUrl(S.poster)}" alt="" style="max-height:110px;border-radius:10px;margin-top:.4rem">` : ''; f.querySelector('#galPrev').innerHTML = S.gallery.map((u, i) => `<div style="position:relative"><img src="${safeUrl(u)}" alt=""><button type="button" class="btn danger sm" data-gdel="${i}" aria-label="${t('common.remove')}" style="position:absolute;top:4px;right:4px;min-width:32px;padding:0">×</button></div>`).join(''); };
    f.querySelector('#poster').onchange = async e => { try { S.poster = await uploadImage(e.target.files[0]); f.elements.posterUrl.value = S.poster; S.v.posterUrl = S.poster; save(); prev(); paint(); ok(t('ce.uploaded')); } catch (x) { fail(x.message); } };
    f.querySelector('#gal').onchange = async e => { try { for (const file of [...e.target.files].slice(0, 8 - S.gallery.length)) S.gallery.push(await uploadImage(file)); save(); prev(); paint(); } catch (x) { fail(x.message); } };
    f.addEventListener('click', e => { const d = e.target.closest('[data-gdel]'); if (d) { S.gallery.splice(+d.dataset.gdel, 1); save(); prev(); paint(); } });
    prev();
  }
  function wireCats(f) {
    const sync = () => { const currency = f.querySelector('#currency')?.value; if (currency) S.v.currency = currency; f.querySelectorAll('.tc').forEach(row => { const c = S.cats[+row.dataset.i]; row.querySelectorAll('[data-k]').forEach(el => { c[el.dataset.k] = el.value; }); }); save(); };
    f.addEventListener('input', e => {
      const k = e.target.dataset?.k, row = e.target.closest('.tc');
      if (row && k === 'maxPerCustomer') { const q = row.querySelector('[data-k="quantity"]'), m = Number(e.target.value); if (m > 0 && (S.cats[+row.dataset.i].qtyAuto !== false || Number(q.value) < m)) q.value = m; }
      if (row && k === 'quantity') S.cats[+row.dataset.i].qtyAuto = false;
      sync();
    });
    f.querySelector('#currency')?.addEventListener('change', sync);
    f.querySelector('#addTc').onclick = () => { sync(); if (S.cats.length < 10) { S.cats.push(newCat()); save(); setupStep(); } };
    f.addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (r) { sync(); S.cats.splice(+r.dataset.rm, 1); save(); setupStep(); } });
  }
  async function submit(btn) {
    const iso = x => (x ? new Date(x).toISOString() : '');
    const payload = { vendorId: vref.vendorId, vendorBookingId: vref.vendorBookingId, event: { name: v('name'), category: S.type.name, currency: v('currency') || 'TZS', description: v('description'), posterUrl: v('posterUrl') || S.poster, gallery: S.gallery, date: v('date'), startTime: v('startTime'), endTime: v('endTime'), venueName: v('venueName'), location: v('location'), mapsUrl: v('mapsUrl'), accentColor: v('accentColor') || '#2563EB' },
      categories: S.cats.map(c => ({ name: c.name.trim(), description: c.description.trim(), price: Number(c.price), quantity: Number(c.quantity), maxPerCustomer: Number(c.maxPerCustomer), salesStart: iso(c.salesStart) })),
      payment: { method: v('payMethod'), number: v('payNumber'), holderName: v('payHolder'), instructions: v('payInstructions'), whatsapp: v('payWhatsapp') }, eventAdmin: { fullName: v('adminName'), email: v('adminEmail'), password: ADMIN_PW } };
    try { const r = await busy(btn, () => call('createTicketEvent', payload)); if (vref.vendorBookingId) { try { await linkBookingToLite(vref.vendorBookingId, r.eventId); } catch { /* optional link */ } } created = { ...r, name: v('name'), adminName: v('adminName'), adminEmail: v('adminEmail'), adminPassword: ADMIN_PW }; ADMIN_PW = ''; reset(); draw(); window.scrollTo(0, 0); }
    catch (x) { fail(x.message); }
  }
  function createdStep() {
    const c = created, loginUrl = c.loginUrl || `${location.origin}${location.pathname}#/event-admin/login`;
    const siteUrl = eventUrl(c.slug);
    const creds = t('ce.credText', { name: c.adminName, event: c.name, site: siteUrl, url: loginUrl, email: c.adminEmail, pw: c.adminPassword });
    mount(outlet, html`${head()}<div class="auth-wrap card" style="max-width:680px;margin:0 auto"><div class="status-icon">${ico('check')}</div><h2 class="center">${t('ce.doneTitle')}</h2><p class="muted center">${t('ce.doneText')}</p>
      <a class="btn secondary block" style="margin-top:1rem" target="_blank" rel="noopener" href="#/e/${c.slug}?preview=1">${ico('eye')} ${t('es.previewBtn')}</a>
      <h4 style="margin-top:1.5rem">${t('ce.adminCreated')}</h4>
      ${c.provisioned ? html`<div class="cred"><div><div class="k">${t('ce.credUrl')}</div>${copyLine(loginUrl)}</div><div><div class="k">${t('f.email')}</div>${copyLine(c.adminEmail)}</div><div><div class="k">${t('ce.adminPw')}</div>${copyLine(c.adminPassword)}</div>
        <div class="row"><button type="button" class="btn secondary" data-copy="${creds}">${ico('copy')} ${t('ce.copyAll')}</button><a class="btn secondary" target="_blank" rel="noopener" href="${waShare(creds)}">${ico('whatsapp')} ${t('ce.shareWa')}</a></div></div>${alertBox(t('ce.pwOnce'), 'warning')}`
      : html`<p class="small muted">${t('ce.adminLinkHelp', { email: c.adminEmail })}</p>${c.setupLink ? html`${copyLine(c.setupLink)}<a class="btn secondary block" style="margin-top:.6rem" target="_blank" rel="noopener" href="${waShare(t('ce.adminWaMessage', { name: c.adminName, event: c.name, link: c.setupLink }))}">${ico('whatsapp')} ${t('ce.shareWa')}</a>` : alertBox(t('ce.noLink'), 'warning')}`}
      <a class="btn primary lg block" style="margin-top:1.25rem" href="#/organizer/activation/${c.eventId}">${t('ce.payActivation')} ${ico('arrowR')}</a></div>`);
  }
  function draw() { if (created) return createdStep(); if (!S.type) S.phase = 'type'; ({ type: typeStep, system: systemStep, workspace: workspaceStep, setup: setupStep }[S.phase] || typeStep)(); }
  draw();
}

