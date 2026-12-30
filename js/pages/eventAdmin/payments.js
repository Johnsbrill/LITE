import { html, mount, empty } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listBookings } from '../../services/data.js';
import { money, fmtDateTime } from '../../utils/format.js';
import { loadEvent, inactiveNotice, openBookingModal } from './common.js';

export async function render({ outlet, rerender }) {
  const ev = await loadEvent(); const pending = (await listBookings(ev.id)).filter(b => b.status === 'PENDING_VERIFICATION').reverse();
  mount(outlet, html`<h2>${t('nav.eventAdmin.payments')}</h2>${inactiveNotice(ev)}<p class="muted">${t('ea.payHelp')}</p>
  ${pending.length ? html`<div class="grid auto" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">${pending.map(b => html`<div class="card stack"><div class="row between"><b>${b.customerName}</b><span class="mono small">${b.id}</span></div><div class="small muted">${b.phone} · ${fmtDateTime(b.smsSubmittedAt)}</div><div>${b.quantity} × ${b.categoryName} = <b>${money(b.total, ev.currency)}</b> ${b.amountMentioned ? html`<span class="badge success">${t('ma.amountFound')}</span>` : html`<span class="badge warning">${t('ma.amountMissing')}</span>`}</div><button class="btn" data-v="${b.id}">${t('ma.review')}</button></div>`)}</div>` : html`<div class="card">${empty(t('ea.noPending'), '')}</div>`}`);
  outlet.querySelectorAll('[data-v]').forEach(b => b.onclick = () => openBookingModal(ev, pending.find(x => x.id === b.dataset.v), rerender));
}
