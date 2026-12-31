import { html, mount, empty, ico, badge } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getMyVendor, listMyVendorBookings, listVendorRequests, setVendorBookingStatus } from '../../services/vendors.js';
import { waLink } from '../../utils/whatsapp.js';
import { money, fmtLongDate } from '../../utils/format.js';
import { confirmDialog } from '../../components/modal.js';
import { fail, ok } from '../../components/toast.js';

export async function render({ outlet, query, rerender }) {
  const vendor = await getMyVendor();
  const tab = query.tab === 'mine' || !vendor ? 'mine' : 'requests';
  const list = tab === 'mine' ? await listMyVendorBookings() : await listVendorRequests();
  const when = b => `${fmtLongDate(b.date + 'T12:00:00')}${b.time ? ' · ' + b.time : ''}`;
  const actions = b => {
    if (tab === 'requests') {
      if (b.status === 'REQUESTED') return html`<button class="btn sm" data-st="CONFIRMED" data-id="${b.id}">${ico('check')} ${t('vc.accept')}</button><button class="btn secondary sm" data-st="DECLINED" data-id="${b.id}">${t('vc.decline')}</button>`;
      if (b.status === 'CONFIRMED') return html`<button class="btn sm" data-st="COMPLETED" data-id="${b.id}">${t('vc.markDone')}</button><button class="btn ghost sm" data-st="CANCELLED" data-id="${b.id}">${t('vc.cancel')}</button>`;
      return '';
    }
    return ['REQUESTED', 'CONFIRMED'].includes(b.status) ? html`<button class="btn ghost sm" data-st="CANCELLED" data-id="${b.id}">${t('vc.cancel')}</button>` : '';
  };
  const card = b => {
    const who = tab === 'mine' ? b.vendorName : b.clientName;
    const wa = tab === 'mine' ? null : waLink(b.clientPhone, t('vc.waReply', { name: b.clientName, date: when(b), id: b.id }));
    return html`<div class="card stack"><div class="row between"><div><b>${who}</b><div class="small muted">${when(b)} · ${b.location}</div></div>${badge(b.status)}</div>
      <div class="small">${b.packageName ? html`<b>${b.packageName}</b> · ` : ''}${money(b.price, b.currency)}${tab === 'requests' && b.commissionPct > 0 ? html` · <span class="muted">${t('vc.commissionLine', { pct: b.commissionPct, amount: money(b.commissionAmount, b.currency) })}</span>` : ''}</div>
      ${b.note ? html`<p class="small" style="margin:0;white-space:pre-line">${b.note}</p>` : ''}
      ${tab === 'requests' ? html`<div class="small muted">${b.clientPhone}</div>` : ''}
      <div class="row">${actions(b)}${wa ? html`<a class="btn secondary sm" target="_blank" rel="noopener" href="${wa}">${ico('whatsapp')} WhatsApp</a>` : ''}</div></div>`;
  };
  mount(outlet, html`<div class="page-head"><div><h2>${t('vc.bookingsTitle')}</h2><p>${t('vc.bookingsSub')}</p></div><a class="btn secondary" href="#/organizer/vendors">${ico('search')} ${t('vc.findTitle')}</a></div>
    <div class="tabs">${vendor ? html`<a href="#/organizer/vendor-bookings?tab=requests" class="${tab === 'requests' ? 'active' : ''}">${t('vc.requests')}</a>` : ''}<a href="#/organizer/vendor-bookings?tab=mine" class="${tab === 'mine' ? 'active' : ''}">${t('vc.myBookings')}</a></div>
    ${list.length ? html`<div class="stack">${list.map(card)}</div>` : empty(t('vc.noBookings'), tab === 'mine' ? t('vc.noBookingsMine') : t('vc.noBookingsReq'), 'file')}`);
  outlet.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
    const st = b.dataset.st;
    if (['DECLINED', 'CANCELLED'].includes(st) && !await confirmDialog({ title: t('vc.cancel'), message: t('vc.confirmChange'), danger: true })) return;
    try { await setVendorBookingStatus(b.dataset.id, st); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
  });
}
