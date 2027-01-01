import { html, mount, empty, ico, badge, busy } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { setVendorBookingStatus, recordVendorPayment } from '../../services/vendors.js';
import { waLink } from '../../utils/whatsapp.js';
import { money, fmtLongDate } from '../../utils/format.js';
import { openModal, confirmDialog } from '../../components/modal.js';
import { kpi, kpis, mapsLink } from '../../components/dash.js';
import { fail, ok } from '../../components/toast.js';
import { vendorCtx, noVendor } from './common.js';

const TABS = ['ALL', 'REQUESTED', 'CONFIRMED', 'COMPLETED', 'CLOSED'];
const inTab = (b, tab) => tab === 'ALL' || (tab === 'CLOSED' ? ['DECLINED', 'CANCELLED'].includes(b.status) : b.status === tab);

export async function render({ outlet, query, rerender }) {
  const c = await vendorCtx();
  if (!c.vendor) return mount(outlet, html`<div class="page-head"><div><h2>${t('vd.bookings')}</h2></div></div>${noVendor()}`);
  const tab = TABS.includes(query.tab) ? query.tab : 'ALL', all = c.bookings, list = all.filter(b => inTab(b, tab));
  const cur = c.vendor.currency || 'TZS';
  const when = b => `${fmtLongDate(b.date + 'T12:00:00')}${b.time ? ' · ' + b.time : ''}`;
  const payLine = b => {
    if (b.paidAmount != null) return html`<span class="badge success">${t('vd.paidBy', { amt: money(b.paidAmount, b.currency), how: t('vd.pm.' + b.paymentMethod) })}</span>`;
    return b.status === 'CONFIRMED' || b.status === 'COMPLETED' ? html`<span class="badge warning">${t('vd.notPaidYet')}</span>` : '';
  };
  const actions = b => {
    const a = [];
    if (b.status === 'REQUESTED') a.push(html`<button class="btn sm" data-st="CONFIRMED" data-id="${b.id}">${ico('check')} ${t('vc.accept')}</button><button class="btn secondary sm" data-st="DECLINED" data-id="${b.id}">${t('vc.decline')}</button>`);
    if (b.status === 'CONFIRMED') a.push(html`<button class="btn sm" data-st="COMPLETED" data-id="${b.id}">${t('vc.markDone')}</button><button class="btn ghost sm" data-st="CANCELLED" data-id="${b.id}">${t('vc.cancel')}</button>`);
    if (['CONFIRMED', 'COMPLETED'].includes(b.status)) a.push(html`<button class="btn secondary sm" data-pay="${b.id}">${ico('card')} ${t('vd.recordPayment')}</button>`);
    return a;
  };
  const card = b => html`<div class="card stack"><div class="row between"><div><b>${b.clientName}</b><div class="small muted">${when(b)}</div></div>${badge(b.status)}</div>
    <div class="small">${ico('pin')} ${b.location}${Number.isFinite(b.lat) ? html` · <a target="_blank" rel="noopener" href="${mapsLink(b.lat, b.lng)}">${t('vd.openMap')}</a>` : ''}</div>
    <div class="row small" style="gap:.5rem">${b.packageName ? html`<span class="tag l">${b.packageName}</span>` : ''}<b>${money(b.price, b.currency)}</b><span class="tag v">${t('vd.paidToYou')}</span>${b.liteProduct && b.liteProduct !== 'none' ? html`<span class="tag l">${t('vc.sys.' + b.liteProduct)}</span>` : ''}${b.liteRefId ? html`<span class="badge success">${t('vd.liteLinked')}</span>` : b.liteProduct && b.liteProduct !== 'none' ? html`<span class="badge warning">${t('vd.liteWaiting')}</span>` : ''}</div>
    ${b.note ? html`<p class="small" style="margin:0">“${b.note}”</p>` : ''}${payLine(b)}
    <div class="row">${actions(b)}<a class="btn secondary sm" target="_blank" rel="noopener" href="${waLink(b.clientPhone, t('vc.waReply', { name: b.clientName, date: when(b), id: b.id }))}">${ico('whatsapp')} WhatsApp</a><a class="btn ghost sm" href="tel:${b.clientPhone}">${ico('phone')} ${t('vc.call')}</a></div></div>`;
  const sum = a => a.reduce((s, b) => s + Number(b.price || 0), 0);
  mount(outlet, html`<div class="page-head"><div><h2>${t('vd.bookings')}</h2><p>${t('vd.bookingsSub')}</p></div></div>
    ${kpis([kpi(t('vd.bNew'), all.filter(b => b.status === 'REQUESTED').length, '', 'clock', 'warn'), kpi(t('vd.bConfirmed'), all.filter(b => b.status === 'CONFIRMED').length, '', 'calendar'), kpi(t('vd.bDone'), all.filter(b => b.status === 'COMPLETED').length, money(sum(all.filter(b => b.status === 'COMPLETED')), cur), 'check', 'good'), kpi(t('vd.kReceived'), money(all.reduce((s, b) => s + Number(b.paidAmount || 0), 0), cur), '', 'money', 'good')])}
    <div class="tabs">${TABS.map(x => html`<a href="#/vendor/bookings?tab=${x}" class="${tab === x ? 'active' : ''}">${t('vd.tab.' + x)}</a>`)}</div>
    ${list.length ? html`<div class="stack">${list.map(card)}</div>` : empty(t('vd.noBookings'), t('vd.noBookingsText'), 'calendar')}`);
  outlet.querySelectorAll('[data-st]').forEach(btn => btn.onclick = async () => {
    const st = btn.dataset.st;
    if (['DECLINED', 'CANCELLED'].includes(st) && !await confirmDialog({ title: t('vc.cancel'), message: t('vd.confirmClose') })) return;
    try { await busy(btn, () => setVendorBookingStatus(btn.dataset.id, st)); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
  });
  outlet.querySelectorAll('[data-pay]').forEach(btn => btn.onclick = () => {
    const b = all.find(x => x.id === btn.dataset.pay);
    const m = openModal(html`<form id="pf" class="stack" novalidate><h3>${t('vd.recordPayment')}</h3><p class="small muted">${t('vd.recordHelp')}</p>
      <div class="field"><label>${t('vd.amount')} (${b.currency})</label><input name="amount" type="number" min="0" step="1000" value="${b.paidAmount ?? b.price}"></div>
      <div class="field"><label>${t('vd.method')}</label><select name="method"><option value="cash" ${b.paymentMethod === 'cash' ? 'selected' : ''}>${t('vd.pm.cash')}</option><option value="mobile" ${b.paymentMethod === 'mobile' ? 'selected' : ''}>${t('vd.pm.mobile')}</option></select></div>
      <div class="row"><button class="btn" type="submit">${t('common.save')}</button><button class="btn secondary" type="button" data-x>${t('common.cancel')}</button></div></form>`);
    m.el.querySelector('[data-x]').onclick = m.close;
    m.el.querySelector('#pf').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target;
      try { await busy(f.querySelector('[type=submit]'), () => recordVendorPayment(b.id, f.elements.amount.value, f.elements.method.value)); m.close(); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
    });
  });
}
