import { html, mount, empty, ico, badge } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listMyVendorBookings, setVendorBookingStatus } from '../../services/vendors.js';
import { systemsOf } from '../../utils/vendors.js';
import { money, fmtLongDate } from '../../utils/format.js';
import { confirmDialog } from '../../components/modal.js';
import { fail, ok } from '../../components/toast.js';

export async function render({ outlet, rerender }) {
  const list = await listMyVendorBookings();
  const when = b => `${fmtLongDate(b.date + 'T12:00:00')}${b.time ? ' · ' + b.time : ''}`;
  const card = b => {
    const sys = systemsOf(b.liteProduct), q = `vendor=${b.vendorId}&booking=${b.id}`, open = ['REQUESTED', 'CONFIRMED'].includes(b.status);
    const next = !b.liteRefId && open ? sys.map(s => html`<a class="btn sm" href="#/organizer/${s === 'invitation' ? 'invitation/new' : 'create'}?${q}">${ico('sparkle')} ${t(s === 'invitation' ? 'bk.setupInvitation' : 'bk.setupTicket')}</a>`) : '';
    return html`<div class="card stack"><div class="row between"><div><b>${b.vendorName}</b><div class="small muted">${when(b)} · ${b.location}</div></div>${badge(b.status)}</div>
      <div class="small">${b.packageName ? html`<b>${b.packageName}</b> · ` : ''}<span class="tag v">${t('bk.toVendor')}</span> ${money(b.price, b.currency)}
        ${b.paidAmount != null ? html` · <span class="badge success">${t('vd.paidBy', { amt: money(b.paidAmount, b.currency), how: t('vd.pm.' + b.paymentMethod) })}</span>` : ''}</div>
      ${b.liteRefId ? html`<div class="small"><span class="badge success">${t('vd.liteLinked')}</span></div>` : ''}
      ${b.vendorNote ? html`<p class="small" style="margin:0">${t('vc.vendorNote')}: ${b.vendorNote}</p>` : ''}
      <div class="row">${next}${open ? html`<button class="btn ghost sm" data-st="CANCELLED" data-id="${b.id}">${t('vc.cancel')}</button>` : ''}<a class="btn secondary sm" href="#/vendors/${b.vendorId}">${ico('eye')} ${t('vc.viewPublic')}</a></div></div>`;
  };
  mount(outlet, html`<div class="page-head"><div><h2>${t('vc.myBookings')}</h2><p>${t('vc.bookingsSub')}</p></div><a class="btn secondary" href="#/organizer/vendors">${ico('search')} ${t('vc.findTitle')}</a></div>
    ${list.length ? html`<div class="stack">${list.map(card)}</div>` : empty(t('vc.noBookings'), t('vc.noBookingsMine'), 'file')}`);
  outlet.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
    if (!await confirmDialog({ title: t('vc.cancel'), message: t('vc.confirmChange'), danger: true })) return;
    try { await setVendorBookingStatus(b.dataset.id, b.dataset.st); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
  });
}
