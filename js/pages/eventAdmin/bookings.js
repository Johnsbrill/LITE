import { html, mount, badge, empty, paginate, pagerHtml } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listBookings } from '../../services/data.js';
import { money, fmtDateTime } from '../../utils/format.js';
import { loadEvent, inactiveNotice, openBookingModal } from './common.js';

const TABS = ['ALL', 'PENDING_PAYMENT', 'PENDING_VERIFICATION', 'APPROVED', 'REJECTED', 'EXPIRED'];
export async function render({ outlet, rerender }) {
  const ev = await loadEvent(); const all = await listBookings(ev.id); let tab = 'ALL', q = '', page = 1;
  const draw = () => {
    const rows = all.filter(b => (tab === 'ALL' || b.status === tab) && `${b.id} ${b.customerName} ${b.phone}`.toLowerCase().includes(q)); const pg = paginate(rows, page);
    mount(outlet, html`<h2>${t('nav.eventAdmin.bookings')}</h2>${inactiveNotice(ev)}<div class="row between"><div class="tabs">${TABS.map(s => html`<button type="button" data-tab="${s}" class="${s === tab ? 'active' : ''}">${s === 'ALL' ? t('common.all') : t('status.' + s)}</button>`)}</div><input id="q" type="search" placeholder="${t('common.search')}" value="${q}" style="max-width:240px"></div>
    ${rows.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('book.reference')}</th><th>${t('tix.holder')}</th><th>${t('book.category')}</th><th>${t('book.quantity')}</th><th>${t('book.total')}</th><th>${t('f.status')}</th><th>${t('f.date')}</th><th></th></tr></thead><tbody>${pg.rows.map(b => html`<tr><td class="mono">${b.id}</td><td>${b.customerName}<div class="small muted">${b.phone}</div></td><td>${b.categoryName}</td><td>${b.quantity}</td><td>${money(b.total, ev.currency)}</td><td>${badge(b.status)}</td><td class="small">${fmtDateTime(b.createdAt)}</td><td class="right"><button class="btn secondary sm" data-v="${b.id}">${t('common.view')}</button></td></tr>`)}</tbody></table></div>${pagerHtml(pg)}` : empty(t('ea.noBookings'), '')}`);
    outlet.querySelectorAll('[data-tab]').forEach(a => a.onclick = () => { tab = a.dataset.tab; page = 1; draw(); });
    const qi = outlet.querySelector('#q'); qi.oninput = () => { q = qi.value.toLowerCase(); page = 1; draw(); const n = outlet.querySelector('#q'); n.focus(); n.setSelectionRange(q.length, q.length); };
    outlet.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { page = +b.dataset.pg; draw(); });
    outlet.querySelectorAll('[data-v]').forEach(b => b.onclick = () => openBookingModal(ev, all.find(x => x.id === b.dataset.v), rerender));
  };
  draw();
}
