import { html, ico, badge, copyLine, busy, safeUrl, alertBox } from '../../components/ui.js';
import { openModal, confirmDialog } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import { call } from '../../services/api.js';
import { getPrivate, listCategories } from '../../services/data.js';
import { fmtDate, money } from '../../utils/format.js';
import { siteStatus } from '../../utils/site.js';
import { eventUrl } from '../../utils/share.js';
import { typeLabel } from '../../utils/types.js';
import { formData, showErrors, isHttps } from '../../utils/validate.js';
import { waShare } from '../../utils/whatsapp.js';
import { fail, ok } from '../../components/toast.js';

const toLocalInput = v => { const d = v?.toDate ? v.toDate() : v ? new Date(v) : null; if (!d || isNaN(d)) return ''; const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

// One event website as a card. stats = { sold, capacity, revenue } for active events (real counts from ticket categories).
export function eventCardHtml(e, stats) {
  const poster = safeUrl(e.posterUrl), st = siteStatus(e), live = st === 'ACTIVE', ended = st === 'EXPIRED';
  const pct = stats && stats.capacity ? Math.min(100, Math.round(stats.sold / stats.capacity * 100)) : 0;
  return html`<article class="card event-card"><div class="thumb" style="${poster ? `background-image:url('${poster}')` : ''}">${badge(st)}</div><div class="body">
    <div><h3>${e.name}</h3><div class="meta"><span>${ico('calendar')} ${fmtDate(e.startAt)}</span><span>${ico('pin')} ${e.venueName}</span></div><div class="small muted" style="margin-top:.2rem">${typeLabel(e.category)}</div></div>
    ${e.status === 'ACTIVE' && stats ? html`<div><div class="row between small"><span class="muted">${t('dash.sold')}</span><b>${stats.sold} / ${stats.capacity} · ${money(stats.revenue, e.currency)}</b></div><div class="progress" style="margin-top:.4rem"><i style="width:${pct}%"></i></div></div>` : ''}
    ${live ? html`<div><div class="small muted" style="margin-bottom:.3rem">${t('org.publicUrl')}</div>${copyLine(eventUrl(e.slug))}</div>` : ''}
    ${ended ? html`<div class="es-end-note small">${t('site.suspendedNote')}</div>` : ''}${e.status === 'PENDING_VERIFICATION' ? html`<div class="small muted">${t('act.waiting')}</div>` : ''}${e.status === 'SUSPENDED' ? html`<div class="small muted">${t('act.suspended')}</div>` : ''}
    <div class="actions">${live ? html`<a class="btn sm" target="_blank" rel="noopener" href="${eventUrl(e.slug)}">${ico('external')} ${t('org.open')}</a>` : ''}
      ${!live ? html`<a class="btn sm secondary" target="_blank" rel="noopener" href="#/e/${e.slug}?preview=1">${ico('eye')} ${t('es.previewBtn')}</a>` : ''}
      ${['PENDING_ACTIVATION', 'ACTIVATION_REJECTED'].includes(e.status) ? html`<a class="btn sm primary" href="#/organizer/activation/${e.id}">${t('org.activate')}</a>` : ''}
      ${e.status === 'PENDING_VERIFICATION' ? html`<a class="btn sm secondary" href="#/organizer/activation/${e.id}">${t('org.viewStatus')}</a>` : ''}
      ${ended ? html`<button class="btn sm danger" data-del="${e.id}">${ico('trash')} ${t('site.delete')}</button>` : html`<button class="btn sm secondary" data-manage="${e.id}">${ico('settings')} ${t('org.manage')}</button>`}</div></div></article>`;
}

export async function deleteSite(ev, onDone) {
  if (!await confirmDialog({ title: t('site.delete'), message: t('site.deleteConfirm', { name: ev.name }) })) return;
  try { await call('deleteEventWebsite', { eventId: ev.id }); ok(t('site.deleted')); onDone(); } catch (x) { fail(x.message); }
}

export async function openManage(ev, onDone) {
  const cats = await listCategories(ev.id).catch(() => []);
  const [pay, adm] = await Promise.all([getPrivate(ev.id, 'payment').catch(() => null), getPrivate(ev.id, 'admin').catch(() => null)]);
  const p = pay || {};
  const { el, close } = openModal(html`<h3>${t('org.manage')}: ${ev.name}</h3><form id="mf" novalidate>
    <h4>${t('wiz.s.details')}</h4>
    <div class="field"><label for="m-name">${t('f.eventName')}</label><input id="m-name" name="name" value="${ev.name}"></div><div class="field"><label for="m-desc">${t('f.description')}</label><textarea id="m-desc" name="description">${ev.description}</textarea></div>
    <div class="field"><label for="m-poster">${t('f.posterUrl')}</label><input id="m-poster" name="posterUrl" value="${ev.posterUrl || ''}"></div>
    <div class="card soft small" style="margin-bottom:.8rem">${ico('calendar')} <b>${fmtDate(ev.startAt)}</b> · ${ev.startTime}–${ev.endTime}<br><span class="muted">${t('site.scheduleLocked')}</span></div>
    <div class="grid g2"><div class="field"><label>${t('f.venue')}</label><input name="venueName" value="${ev.venueName}"></div><div class="field"><label>${t('f.location')}</label><input name="location" value="${ev.location}"></div></div>
    <p class="small muted" style="margin:0 0 .8rem">${t('f.mapAuto')}</p>
    <h4>${t('site.salesStartTitle')}</h4><p class="small muted" style="margin-top:0">${t('tc.salesAuto')}</p>${cats.map(c => html`<div class="field"><label>${c.name}</label><input type="datetime-local" data-cat="${c.id}" value="${toLocalInput(c.salesStart)}"></div>`)}
    <h4>${t('wiz.s.payment')}</h4><div class="grid g2"><div class="field"><label>${t('pay.method')}</label><input name="payMethod" value="${p.method || ''}"></div><div class="field"><label>${t('pay.number')}</label><input name="payNumber" value="${p.number || ''}"></div></div>
    <div class="field"><label>${t('pay.holder')}</label><input name="payHolder" value="${p.holderName || ''}"></div><div class="field"><label>${t('pay.whatsapp')}</label><input name="payWhatsapp" type="tel" value="${p.whatsapp || ''}"><span class="hint">${t('pay.whatsappHint')}</span></div><div class="field"><label>${t('pay.instructions')}</label><textarea name="payInstructions">${p.instructions || ''}</textarea></div>
    <div class="row between" style="margin-top:.5rem"><button type="button" class="btn secondary" data-close>${t('common.cancel')}</button><button class="btn" type="submit">${t('common.save')}</button></div></form>
    <hr><h4>${t('org.eventAdmin')}</h4>${adm ? html`<div class="row between"><div style="min-width:0"><b>${adm.fullName}</b><div class="small muted" style="overflow-wrap:anywhere">${adm.email}</div></div><button class="btn secondary sm" id="link">${ico('key')} ${t('adm.setupLink')}</button></div>` : html`<p class="muted small">—</p>`}
    ${ev.status === 'ACTIVE' ? html`<hr><div class="row between"><span>${ev.salesPaused ? t('org.salesPaused') : t('org.salesOpen')}</span><button class="btn secondary sm" id="pause">${ico(ev.salesPaused ? 'play' : 'pause')} ${ev.salesPaused ? t('org.resumeSales') : t('org.pauseSales')}</button></div>` : ''}`);
  el.querySelector('#mf').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, d = formData(f); const err = {};
    if (d.name.length < 3) err.name = t('err.nameShort'); if (d.description.length < 10) err.description = t('err.descShort');
    if (d.posterUrl && !isHttps(d.posterUrl)) err.posterUrl = t('err.https');
    if (d.payNumber.length < 5) err.payNumber = t('err.required'); if (d.payMethod.length < 2) err.payMethod = t('err.required'); if (d.payHolder.length < 2) err.payHolder = t('err.required');
    if (!showErrors(f, err)) return;
    try { await busy(f.querySelector('button[type=submit]'), async () => { await call('updateEventDetails', { eventId: ev.id, event: { name: d.name, description: d.description, posterUrl: d.posterUrl, venueName: d.venueName, location: d.location }, payment: { method: d.payMethod, number: d.payNumber, holderName: d.payHolder, instructions: d.payInstructions, whatsapp: d.payWhatsapp } }); await call('updateSalesStart', { eventId: ev.id, items: [...el.querySelectorAll('[data-cat]')].map(x => ({ id: x.dataset.cat, salesStart: x.value ? new Date(x.value).toISOString() : '' })) }); }); ok(t('common.saved')); close(); onDone(); } catch (x) { fail(x.message); }
  });
  el.querySelector('#link')?.addEventListener('click', async b => {
    try { const r = await call('getEventAdminSetupLink', { eventId: ev.id }); const m = openModal(html`<h3>${t('adm.setupLink')}</h3><p class="small muted">${t('adm.linkNote')}</p>${copyLine(r.link)}<a class="btn secondary block" style="margin-top:.6rem" target="_blank" rel="noopener" href="${waShare(r.link)}">${ico('whatsapp')} ${t('ce.shareWa')}</a><div class="right" style="margin-top:1rem"><button class="btn" data-close>${t('common.close')}</button></div>`); } catch (x) { fail(x.message); }
  });
  el.querySelector('#pause')?.addEventListener('click', async () => {
    if (!await confirmDialog({ title: t('org.manage'), message: ev.salesPaused ? t('org.confirmResume') : t('org.confirmPause') })) return;
    try { await call('setSalesPaused', { eventId: ev.id, paused: !ev.salesPaused }); close(); onDone(); } catch (x) { fail(x.message); }
  });
}
