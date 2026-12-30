import { html, alertBox, badge, busy } from '../../components/ui.js';
import { openModal, promptDialog } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import { store } from '../../store.js';
import { getEvent } from '../../services/data.js';
import { call } from '../../services/api.js';
import { money, fmtDateTime } from '../../utils/format.js';
import { fail, ok } from '../../components/toast.js';

export async function loadEvent() {
  const ev = await getEvent(store.user.eventId);
  if (!ev) throw new Error(t('ea.noEvent'));
  return ev;
}
export const inactiveNotice = ev => (ev.status === 'ACTIVE' ? '' : alertBox(t('ea.inactive'), 'warning'));
// Booking detail modal; shows approve/reject only for bookings awaiting verification.
export function openBookingModal(ev, b, onDone) {
  const pending = b.status === 'PENDING_VERIFICATION';
  const { el, close } = openModal(html`<h3>${b.id}</h3><div class="row">${badge(b.status)}<span class="muted small">${fmtDateTime(b.createdAt)}</span></div>
    <div class="grid g2" style="margin-top:1rem"><div><div class="small muted">${t('tix.holder')}</div><b>${b.customerName}</b></div><div><div class="small muted">${t('f.phone')}</div><b>${b.phone}</b></div>
    <div><div class="small muted">${t('f.email')}</div>${b.email || '—'}</div><div><div class="small muted">${t('book.category')}</div><b>${b.categoryName}</b></div>
    <div><div class="small muted">${t('book.quantity')}</div><b>${b.quantity} × ${money(b.unitPrice, ev.currency)}</b></div><div><div class="small muted">${t('book.total')}</div><b>${money(b.total, ev.currency)}</b></div></div>
    ${b.smsText ? html`<div class="field" style="margin-top:1rem"><label>${t('ma.smsText')} ${b.amountMentioned ? html`<span class="badge success">${t('ma.amountFound')}</span>` : html`<span class="badge warning">${t('ma.amountMissing')}</span>`}</label><pre class="card flat mono small" style="white-space:pre-wrap;margin:0">${b.smsText}</pre><span class="hint">${t('ea.smsWarning')}</span></div>` : ''}
    ${b.reviewNote ? html`<p class="small muted">${t('ma.note')}: ${b.reviewNote}</p>` : ''}
    <div class="row" style="justify-content:flex-end;margin-top:1rem"><button class="btn secondary" data-close>${t('common.close')}</button>${pending ? html`<button class="btn danger" id="rej">${t('ma.reject')}</button><button class="btn success" id="app">${t('ma.approve')}</button>` : ''}</div>`);
  const decide = async (decision, btn) => {
    const note = decision === 'REJECT' ? await promptDialog({ title: t('ma.reject'), label: t('ma.rejectReason') }) : '';
    if (note === null) return;
    try { await busy(btn, () => call('reviewBooking', { eventId: ev.id, bookingId: b.id, decision, note })); ok(t('common.saved')); close(); onDone(); } catch (x) { fail(x.message); }
  };
  el.querySelector('#app')?.addEventListener('click', e => decide('APPROVE', e.currentTarget));
  el.querySelector('#rej')?.addEventListener('click', e => decide('REJECT', e.currentTarget));
}
